/**
 * XPMO AI — P6 EPPM Live Bridge v2
 * Connects to Oracle Primavera P6 EPPM on SQL Server (EPPM2826, dbo schema)
 *
 * Start: node bridge.js
 * Tunnel: cloudflared tunnel run xpmo-bridge
 */

const express = require('express')
const sql     = require('mssql')
const cors    = require('cors')
const { parseCalendar, fallbackCalendar, spreadActivityCost, costThroughDate } = require('./scurveSpread')
const { getP6DatabaseConfig } = require('./dbConfig')

const PORT       = 3100
const AUTH_TOKEN = process.env.AUTH_TOKEN

// Fail loudly if the auth token is missing — an unset AUTH_TOKEN means every
// request gets 401 with no clue why. Never let the bridge start half-configured.
if (!AUTH_TOKEN) {
  console.error('FATAL: AUTH_TOKEN environment variable is not set.')
  console.error('Start the bridge with start-bridge.ps1, or set it first:')
  console.error('  $env:AUTH_TOKEN = "<your token>"; node bridge.js')
  process.exit(1)
}

let DB
let S
try {
  const database = getP6DatabaseConfig()
  DB = database.config
  S = database.schema
} catch (error) {
  console.error(`FATAL: ${error.message}`)
  console.error('Configure P6_DB_SERVER, P6_DB_DATABASE, P6_DB_USER, and P6_DB_PASSWORD in .env.local.')
  process.exit(1)
}

const app = express()
app.use(cors())
app.use(express.json())

// Auth middleware
function auth(req, res, next) {
  const token = req.headers['x-auth-token'] ||
                (req.headers['authorization'] || '').replace('Bearer ', '')
  if (token !== AUTH_TOKEN) return res.status(401).json({ error: 'Unauthorized' })
  next()
}
app.use(auth)

// ── Response cache + in-flight de-duplication (read endpoints) ──────────────
// P6 data changes infrequently. Cache successful GET responses briefly so the
// dashboard's concurrent live calls don't overwhelm the single bridge process
// or the SQLEXPRESS pool (which previously caused 503/timeout on /resources).
const CACHE_TTL_MS = 5 * 60 * 1000   // 5 minutes
const _cache   = new Map()           // url -> { body, exp }
const _waiters = new Map()           // url -> [res, ...]

function cacheMiddleware(req, res, next) {
  if (req.method !== 'GET' || req.path === '/health') return next()
  const key = req.originalUrl

  // ?nocache=1 → skip the cache read (fresh DB hit; result still stored).
  // Lets the UI surface a newly created EPS node without waiting out the TTL.
  const hit = req.query.nocache ? null : _cache.get(key)
  if (hit && hit.exp > Date.now()) {
    res.set('X-Cache', 'HIT')
    return res.json(hit.body)
  }

  // A request for this exact URL is already running — queue and share its result
  if (_waiters.has(key)) {
    _waiters.get(key).push(res)
    return
  }
  _waiters.set(key, [])

  // Safety: if the leader connection closes without sending JSON, release waiters
  res.on('close', () => {
    if (_waiters.has(key)) {
      const q = _waiters.get(key); _waiters.delete(key)
      for (const r of q) { try { r.status(503).json({ error: 'bridge busy' }) } catch (_) {} }
    }
  })

  const sendJson = res.json.bind(res)
  res.json = (body) => {
    const ok = res.statusCode >= 200 && res.statusCode < 300
    if (ok) _cache.set(key, { body, exp: Date.now() + CACHE_TTL_MS })
    const queued = _waiters.get(key) || []
    _waiters.delete(key)
    res.set('X-Cache', 'MISS')
    const out = sendJson(body)
    for (const r of queued) {
      try { r.status(res.statusCode).set('X-Cache', 'WAIT').json(body) } catch (_) {}
    }
    return out
  }

  next()
}
app.use(cacheMiddleware)

// DB pool
let pool = null
async function getPool() {
  if (!pool) {
    try {
      pool = await sql.connect(DB)
      console.log('✓ Connected to P6 EPPM:', DB.database)
    } catch (err) {
      console.error('✗ DB connection failed:', err.message)
      pool = null
      throw err
    }
  }
  return pool
}

setTimeout(async () => {
  try { await getPool() } catch (e) { /* already logged */ }
}, 1000)

function safe(v, d = 0) { const n = parseFloat(v); return isNaN(n) ? d : n }

// ── EPS subtree CTE ──────────────────────────────────────────────────────────
// Recursive walk down parent_wbs_id starting at one EPS node (unbounded depth).
// Classification rule: a node is a true Project ONLY if a matching row exists
// in PROJECT with project_flag='Y' (EPS pseudo-project rows have flag 'N').
// Never use a "has children" heuristic — empty EPS folders are legitimate.
// Recursion stops at true Project nodes, so project-internal WBS is never walked.
// Result: EPS_Sub(wbs_id, proj_id, is_project) = the EPS nodes + project root
// nodes at or below the given root.
function epsSubtreeCte(rootWbsId) {
  // SQL Server forbids OUTER JOIN inside the recursive member of a CTE, so the
  // PROJECT classification lives in the non-recursive CTE "N"; the recursion
  // itself uses only an INNER JOIN over N.
  const root = parseInt(rootWbsId)
  return `
    WITH N AS (
      SELECT w.wbs_id, w.parent_wbs_id, w.proj_id,
             CASE WHEN pr.proj_id IS NOT NULL THEN 1 ELSE 0 END AS is_project
      FROM ${S}.PROJWBS w
      LEFT JOIN ${S}.PROJECT pr ON pr.proj_id = w.proj_id AND pr.project_flag = 'Y'
    ),
    EPS_Sub AS (
      SELECT n.wbs_id, n.parent_wbs_id, n.proj_id, n.is_project
      FROM N n
      WHERE n.wbs_id = ${root}
      UNION ALL
      SELECT n.wbs_id, n.parent_wbs_id, n.proj_id, n.is_project
      FROM N n
      INNER JOIN EPS_Sub s ON n.parent_wbs_id = s.wbs_id AND s.is_project = 0
    )`
}

// --- S-Curve working-day spread helpers ---
// Load + parse every P6 calendar once. Unparseable calendars fall back to a
// 5-day Sun-Thu week so spreading never collapses onto a single month.
async function loadCalendars(db) {
  const cache = new Map()
  const calRows = await db.request().query(`SELECT clndr_id, clndr_data FROM ${S}.CALENDAR`)
  for (const c of calRows.recordset) {
    const cp = parseCalendar(c.clndr_data)
    const hasWork = cp.ok && cp.work.some(Boolean)
    cache.set(c.clndr_id, hasWork ? cp : fallbackCalendar())
  }
  cache.fallback = fallbackCalendar()
  return cache
}

// Spread each resource-assignment row across months by working days, then
// accumulate the cumulative BCWS / BCWP / AC curve (values in thousands).
//   Planned (BCWS) -> budget over the planned window
//   Earned  (BCWP) -> budget*%complete over the actual window (-> data date)
//   Actual  (AC)   -> actual cost over the actual window (-> data date)
function spreadRows(records, calCache, dataDate, divisor = 1000) {
  const plannedAcc = new Map(), earnedAcc = new Map(), actualAcc = new Map()
  const dateValue = (value) => value ? new Date(value).getTime() : NaN
  const latestRecordDate = records.reduce((latest, row) => {
    const value = row.proj_dd || row.data_date
    const time = dateValue(value)
    return Number.isFinite(time) && (!latest || time > dateValue(latest)) ? value : latest
  }, null)
  const dd = dataDate || latestRecordDate || null
  const cutoffMonth = dd && Number.isFinite(dateValue(dd))
    ? new Date(dd).toISOString().slice(0, 7)
    : null
  for (const r of records) {
    const cal = calCache.get(r.clndr_id) || calCache.fallback
    const pct = safe(r.pct) / 100
    const tc  = safe(r.target_cost)
    const ac  = safe(r.actual_cost)
    if (tc) spreadActivityCost(tc, r.plan_start, r.plan_finish || r.plan_start, cal, plannedAcc)
    const eStart = r.act_start || r.plan_start
    const rowCutoff = r.proj_dd || r.data_date || dd
    const finishCandidate = r.act_finish || rowCutoff || r.plan_finish || r.plan_start || r.act_start
    const finishTime = dateValue(finishCandidate)
    const cutoffTime = dateValue(rowCutoff)
    const eFinish = Number.isFinite(cutoffTime) && Number.isFinite(finishTime) && finishTime > cutoffTime
      ? rowCutoff
      : finishCandidate
    const startsByCutoff = !Number.isFinite(cutoffTime) || !Number.isFinite(dateValue(eStart)) || dateValue(eStart) <= cutoffTime
    if (startsByCutoff && tc && pct) spreadActivityCost(tc * pct, eStart, eFinish, cal, earnedAcc)
    if (startsByCutoff && ac)        spreadActivityCost(ac,        eStart, eFinish, cal, actualAcc)
  }
  const keys = new Set([...plannedAcc.keys(), ...earnedAcc.keys(), ...actualAcc.keys()])
  const months = [...keys].sort()
  let pCum = 0, eCum = 0, aCum = 0
  return months.map(k => {
    pCum += plannedAcc.get(k) || 0
    eCum += earnedAcc.get(k) || 0
    aCum += actualAcc.get(k) || 0
    const [y, mo] = k.split('-').map(Number)
    const d = new Date(Date.UTC(y, mo - 1, 1))
    return {
      period:     k + '-01',
      month:      d.toLocaleString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      plannedCum: Math.round(pCum / divisor),
      earnedCum:  cutoffMonth && k > cutoffMonth ? null : Math.round(eCum / divisor),
      actualCum:  cutoffMonth && k > cutoffMonth ? null : Math.round(aCum / divisor),
    }
  })
}

// ─── Health ──────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  res.json({ status: 'ok', bridge: 'XPMO AI', db: DB.database, ts: new Date().toISOString() })
})

// ─── Schema discovery (run once to verify column names) ──────────────────────

app.get('/api/discover', async (req, res) => {
  try {
    const db = await getPool()

    const [tables, projCols, taskCols, taskrsrcCols, realProjects, testTask] = await Promise.all([
      db.request().query(`SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA='${S}' ORDER BY TABLE_NAME`),
      db.request().query(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='${S}' AND TABLE_NAME='PROJECT' ORDER BY ORDINAL_POSITION`),
      db.request().query(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='${S}' AND TABLE_NAME='TASK' ORDER BY ORDINAL_POSITION`),
      db.request().query(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='${S}' AND TABLE_NAME='TASKRSRC' ORDER BY ORDINAL_POSITION`),
      db.request().query(`SELECT TOP 5 proj_id, proj_short_name, project_flag FROM ${S}.PROJECT WHERE project_flag='Y'`),
      db.request().query(`SELECT TOP 3 proj_id, task_id, task_code, task_name, status_code, phys_complete_pct FROM ${S}.TASK`),
    ])

    res.json({
      tables:        tables.recordset.map(t => t.TABLE_NAME),
      projectCols:   projCols.recordset.map((c) => c.COLUMN_NAME),
      taskCols:      taskCols.recordset.map((c) => c.COLUMN_NAME),
      taskrsrcCols:  taskrsrcCols.recordset.map((c) => c.COLUMN_NAME),
      realProjects:  realProjects.recordset,
      testTask:      testTask.recordset,
    })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// ─── Portfolio (all projects aggregated) ─────────────────────────────────────

app.get('/api/portfolio', async (req, res) => {
  try {
    const db = await getPool()

    // Step 1: get real projects only (project_flag='Y' excludes EPS nodes)
    const projs = await db.request().query(`
      SELECT proj_id, proj_short_name, last_recalc_date
      FROM ${S}.PROJECT
      WHERE project_flag = 'Y'
    `)

    if (!projs.recordset.length) return res.json({ projectCount: 0, bac: 0, bcwp: 0, ac: 0 })

    // proj_id is INT — no quotes needed
    const projIds = projs.recordset.map((p) => p.proj_id).join(',')

    // Step 2: aggregate task counts from TASK table
    const taskAgg = await db.request().query(`
      SELECT
        proj_id,
        SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') THEN 1 ELSE 0 END) AS total,
        SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND status_code = 'TK_Complete' THEN 1 ELSE 0 END) AS complete,
        SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND status_code = 'TK_Active'   THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND status_code = 'TK_NotStart' THEN 1 ELSE 0 END) AS not_started,
        SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND total_float_hr_cnt = 0      THEN 1 ELSE 0 END) AS critical
      FROM ${S}.TASK
      WHERE proj_id IN (${projIds})
      GROUP BY proj_id
    `)

    // Step 3: cost rollup from TASKRSRC
    const costAgg = await db.request().query(`
      SELECT
        t.proj_id,
        SUM(ISNULL(tr.target_cost,0)) AS bac,
        SUM(ISNULL(tr.target_cost,0) * t.phys_complete_pct / 100.0) AS bcwp,
        SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS ac,
        SUM(ISNULL(tr.remain_cost,0)) AS rc
      FROM ${S}.TASK t
      LEFT JOIN ${S}.TASKRSRC tr ON tr.task_id = t.task_id
      WHERE t.proj_id IN (${projIds})
        AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
      GROUP BY t.proj_id
    `)

    // Build lookup maps
    const taskMap = {}
    taskAgg.recordset.forEach(r => { taskMap[r.proj_id] = r })
    const costMap = {}
    costAgg.recordset.forEach(r => { costMap[r.proj_id] = r })

    // Aggregate portfolio totals
    let totalActs = 0, totalComp = 0, totalActive = 0, totalNotStart = 0
    let totalCrit = 0, totalBAC = 0, totalBCWP = 0, totalAC = 0

    projs.recordset.forEach(p => {
      const t = taskMap[p.proj_id] || {}
      const c = costMap[p.proj_id] || {}
      totalActs     += safe(t.total)
      totalComp     += safe(t.complete)
      totalActive   += safe(t.active)
      totalNotStart += safe(t.not_started)
      totalCrit     += safe(t.critical)
      totalBAC      += safe(c.bac)
      totalBCWP     += safe(c.bcwp)
      totalAC       += safe(c.ac)
    })

    const latestDate = projs.recordset
      .map(p => p.last_recalc_date)
      .filter(Boolean).sort().reverse()[0] || null

    const spi = totalBCWP > 0 ? 1.0 : 0   // BCWS approximation = BCWP until phased data wired
    const cpi = totalAC   > 0 ? totalBCWP / totalAC : 0
    const eac = cpi > 0 ? totalBAC / cpi : totalBAC
    const vac = totalBAC - eac
    const health = Math.round(Math.min(cpi * 100, 100))

    res.json({
      projectCount:    projs.recordset.length,
      activityCount:   totalActs,
      completeCount:   totalComp,
      activeCount:     totalActive,
      notStartedCount: totalNotStart,
      criticalCount:   totalCrit,
      dataDate: latestDate ? new Date(latestDate).toISOString().slice(0, 10) : null,
      bac:  totalBAC,  bcwp: totalBCWP, bcws: totalBCWP,
      ac:   totalAC,   eac,  vac,
      spi,  cpi,
      sv:   0,  cv: totalBCWP - totalAC,
      pctComplete: totalBAC > 0 ? (totalBCWP / totalBAC) * 100 : 0,
      healthScore: health,
      currency: 'SAR',
    })

  } catch (err) {
    console.error('/api/portfolio:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── EPS Groups (grouped by eps_id on PROJECT table) ─────────────────────────

app.get('/api/eps', async (req, res) => {
  try {
    const db = await getPool()

    const projs = await db.request().query(`
      SELECT p.proj_id, p.proj_short_name, p.last_recalc_date,
             root.parent_wbs_id,
             eps.wbs_short_name AS eps_short_name,
             eps.wbs_name AS eps_name
      FROM ${S}.PROJECT p
      LEFT JOIN ${S}.PROJWBS root
        ON root.proj_id = p.proj_id AND root.proj_node_flag = 'Y'
      LEFT JOIN ${S}.PROJWBS eps
        ON eps.wbs_id = root.parent_wbs_id
      WHERE p.project_flag = 'Y'
    `)

    if (!projs.recordset.length) return res.json({ eps: [] })

    const projIds = projs.recordset.map((p) => p.proj_id).join(',')

    const costAgg = await db.request().query(`
      SELECT t.proj_id,
        SUM(ISNULL(tr.target_cost,0)) AS bac,
        SUM(ISNULL(tr.target_cost,0) * t.phys_complete_pct / 100.0) AS bcwp,
        SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS ac,
        SUM(ISNULL(tr.remain_cost,0)) AS rc,
        COUNT(DISTINCT t.task_id) AS activity_count
      FROM ${S}.TASK t
      LEFT JOIN ${S}.TASKRSRC tr ON tr.task_id = t.task_id
      WHERE t.proj_id IN (${projIds})
        AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
      GROUP BY t.proj_id
    `)

    const costMap = {}
    costAgg.recordset.forEach(r => { costMap[r.proj_id] = r })

    // Group projects by the parent of their project-root WBS node. PROJECT does
    // not expose parent_wbs_id directly; it must be resolved through PROJWBS.
    const epsMap = {}
    projs.recordset.forEach(p => {
      const eid = p.parent_wbs_id || 'UNKNOWN'
      const name = p.eps_short_name || p.eps_name || String(eid)
      if (!epsMap[eid]) epsMap[eid] = { epsId: eid, epsName: name, projects: [], bac: 0, bcwp: 0, ac: 0, activityCount: 0 }
      const c = costMap[p.proj_id] || {}
      epsMap[eid].projects.push(p.proj_id)
      epsMap[eid].bac           += safe(c.bac)
      epsMap[eid].bcwp          += safe(c.bcwp)
      epsMap[eid].ac            += safe(c.ac)
      epsMap[eid].activityCount += safe(c.activity_count)
    })

    const eps = Object.values(epsMap).map((e) => {
      const cpi = e.ac > 0 ? e.bcwp / e.ac : 0
      const rag = cpi >= 0.95 ? 'green' : cpi >= 0.80 ? 'amber' : 'red'
      return {
        epsId:         e.epsId,
        epsName:       e.epsName,
        projectCount:  e.projects.length,
        activityCount: e.activityCount,
        bac:  e.bac,  bcwp: e.bcwp, ac: e.ac,
        cpi,  spi: 1.0,
        pctComplete: e.bac > 0 ? (e.bcwp / e.bac) * 100 : 0,
        rag,
        currency: 'SAR',
      }
    }).sort((a, b) => b.bac - a.bac)

    res.json({ eps })

  } catch (err) {
    console.error('/api/eps:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── All Projects ─────────────────────────────────────────────────────────────

app.get('/api/projects', async (req, res) => {
  try {
    const db    = await getPool()
    const epsId = req.query.parent_wbs_id

    // Optional filters: prefix (e.g. ZAP), parent_wbs_id (direct children),
    // under_wbs_id (ALL projects anywhere below an EPS node — recursive)
    const prefix = req.query.prefix || ''
    const under  = req.query.under_wbs_id ? parseInt(req.query.under_wbs_id) : null
    const epsFilter = under !== null
      ? `AND w.parent_wbs_id IN (SELECT wbs_id FROM EPS_Sub WHERE is_project = 0)`
      : (req.query.parent_wbs_id ? `AND w.parent_wbs_id = ${parseInt(req.query.parent_wbs_id)}` : '')
    const prefixFilter = prefix ? `AND p.proj_short_name LIKE '${prefix}%'` : ''

    const projs = await db.request().query(`
      ${under !== null ? epsSubtreeCte(under) : ''}
      SELECT p.proj_id, p.proj_short_name,
             p.plan_start_date, p.scd_end_date, p.last_recalc_date,
             w.parent_wbs_id,
             w.wbs_name  AS project_title,
             uc.udf_text AS contractor,
             um.udf_text AS project_manager
      FROM ${S}.PROJECT p
      LEFT JOIN (
        SELECT proj_id, wbs_name, parent_wbs_id
        FROM ${S}.PROJWBS
        WHERE proj_node_flag = 'Y'
      ) w ON w.proj_id = p.proj_id
      LEFT JOIN ${S}.UDFVALUE uc ON uc.fk_id = p.proj_id AND uc.udf_type_id = 1044
      LEFT JOIN ${S}.UDFVALUE um ON um.fk_id = p.proj_id AND um.udf_type_id = 871
      WHERE p.project_flag = 'Y' ${epsFilter} ${prefixFilter}
      ${under !== null ? 'OPTION (MAXRECURSION 0)' : ''}
    `)

    if (!projs.recordset.length) return res.json({ projects: [], total: 0 })

    // Selectors and access checks only need project identity and hierarchy.
    // Avoid the expensive TASK/TASKRSRC portfolio aggregation for this path;
    // large EPS groups otherwise exceed SQL Server's default request timeout.
    if (String(req.query.compact || '') === '1') {
      const projects = projs.recordset.map(p => ({
        projectId: p.proj_id,
        projectName: p.proj_short_name,
        projectTitle: p.project_title || p.proj_short_name,
        contractor: p.contractor || '',
        projectManager: p.project_manager || '',
        epsId: p.parent_wbs_id,
        dataDate: p.last_recalc_date ? new Date(p.last_recalc_date).toISOString().slice(0, 10) : null,
        plannedStart: p.plan_start_date ? new Date(p.plan_start_date).toISOString().slice(0, 10) : null,
        scheduledFinish: p.scd_end_date ? new Date(p.scd_end_date).toISOString().slice(0, 10) : null,
      }))
      return res.json({ projects, total: projects.length, compact: true })
    }

    const projIds = projs.recordset.map((p) => p.proj_id).join(',')

    const [costAgg, taskAgg] = await Promise.all([
      db.request().query(`
        SELECT t.proj_id,
          SUM(ISNULL(tr.target_cost,0)) AS bac,
          SUM(ISNULL(tr.target_cost,0) * t.phys_complete_pct / 100.0) AS bcwp,
          SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS ac,
          SUM(ISNULL(tr.remain_cost,0)) AS rc,
          SUM(CASE
            WHEN t.target_end_date   <= p2.last_recalc_date THEN ISNULL(tr.target_cost,0)
            WHEN t.target_start_date >= p2.last_recalc_date THEN 0
            ELSE ISNULL(tr.target_cost,0)
                 * CAST(DATEDIFF(hour, t.target_start_date, p2.last_recalc_date) AS float)
                 / NULLIF(CAST(DATEDIFF(hour, t.target_start_date, t.target_end_date) AS float), 0)
          END) AS bcws
        FROM ${S}.TASK t
        LEFT JOIN ${S}.TASKRSRC tr ON tr.task_id = t.task_id
        JOIN ${S}.PROJECT p2 ON p2.proj_id = t.proj_id
        WHERE t.proj_id IN (${projIds})
          AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        GROUP BY t.proj_id
      `),
      db.request().query(`
        SELECT proj_id,
          SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') THEN 1 ELSE 0 END) AS total,
          SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND status_code = 'TK_Complete' THEN 1 ELSE 0 END) AS complete,
          SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND status_code = 'TK_Active'   THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') AND total_float_hr_cnt = 0      THEN 1 ELSE 0 END) AS critical
        FROM ${S}.TASK
        WHERE proj_id IN (${projIds})
        GROUP BY proj_id
      `),
    ])

    const costMap = {}
    costAgg.recordset.forEach(r => { costMap[r.proj_id] = r })
    const taskMap = {}
    taskAgg.recordset.forEach(r => { taskMap[r.proj_id] = r })

    const projects = projs.recordset.map(p => {
      const c    = costMap[p.proj_id] || {}
      const t    = taskMap[p.proj_id] || {}
      const bac  = safe(c.bac)
      const bcwp = safe(c.bcwp)
      const bcws = safe(c.bcws)
      const ac   = safe(c.ac)
      const rc   = safe(c.rc)
      const cpi  = (ac > 0 && ac >= bcwp * 0.5) ? bcwp / ac : 0
      const eac  = cpi > 0 && cpi < 1
        ? ac + (rc / cpi)
        : ac + rc
      const cpiFlag = (cpi > 1.2 && ac > 0) ? 'review' : null
      const delay = p.scd_end_date && p.last_recalc_date
        ? Math.max(0, Math.round((new Date(p.last_recalc_date).getTime() - new Date(p.scd_end_date).getTime()) / 86400000))
        : 0
      const delayStatus = delay > 30 ? 'delayed' : delay > 0 ? 'at-risk' : 'on-time'
      const rag = cpiFlag === 'review' ? 'review' : (cpi >= 0.95 && cpi <= 1.2 && delay <= 0) ? 'green' : (cpi >= 0.80 || delay <= 30) ? 'amber' : 'red'
      const notStarted = safe(t.not_started || (safe(t.total) - safe(t.complete) - safe(t.active)))
      return {
        projectId:       p.proj_id,
        projectName:     p.proj_short_name,
        projectTitle:    p.project_title || p.proj_short_name,
        contractor:      p.contractor || '',
        projectManager:  p.project_manager || '',
        epsId:           p.parent_wbs_id,
        dataDate:        p.last_recalc_date ? new Date(p.last_recalc_date).toISOString().slice(0, 10) : null,
        plannedStart:    p.plan_start_date ? new Date(p.plan_start_date).toISOString().slice(0, 10) : null,
        scheduledFinish: p.scd_end_date ? new Date(p.scd_end_date).toISOString().slice(0, 10) : null,
        activityCount:   safe(t.total),
        completeCount:   safe(t.complete),
        activeCount:     safe(t.active),
        notStartedCount: notStarted,
        criticalCount:   safe(t.critical),
        bac, bcwp, bcws, ac, rc, eac, vac: bac - eac, cpiFlag,
        spi: bcws > 0 ? bcwp / bcws : 1.0, cpi,
        pctComplete: bac > 0 ? (bcwp / bac) * 100 : 0,
        delayDays: delay, delayStatus, rag,
        currency: 'SAR',
      }
    })

    res.json({ projects, total: projects.length })

  } catch (err) {
    console.error('/api/projects:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Single Project ────────────────────────────────────────────────────────────

app.get('/api/project/:projId', async (req, res) => {
  try {
    const db     = await getPool()
    const projId = req.params.projId

    const [projRes, wbsRes, actRes, populationRes] = await Promise.all([
      db.request().input('pid', sql.NVarChar, projId).query(`
        SELECT p.proj_id, p.proj_short_name, w.parent_wbs_id,
               p.plan_start_date, p.scd_end_date, p.last_recalc_date
        FROM ${S}.PROJECT p
        LEFT JOIN ${S}.PROJWBS w ON w.proj_id = p.proj_id AND w.proj_node_flag = 'Y'
        WHERE p.proj_id = @pid
      `),
      db.request().input('pid', sql.NVarChar, projId).query(`
        SELECT w.wbs_id, w.wbs_short_name AS wbs_name,
          COUNT(t.task_id)                                           AS activity_count,
          SUM(ISNULL(tr.target_cost, 0))                             AS bac,
          SUM(ISNULL(tr.target_cost * t.phys_complete_pct/100.0,0)) AS bcwp,
          SUM(ISNULL(tr.act_reg_cost + tr.act_ot_cost, 0))          AS ac
        FROM ${S}.PROJWBS w
        LEFT JOIN ${S}.TASK t ON t.wbs_id = w.wbs_id
          AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        LEFT JOIN ${S}.TASKRSRC tr ON tr.task_id = t.task_id
        WHERE w.proj_id = @pid AND w.proj_id <> w.wbs_id
        GROUP BY w.wbs_id, w.wbs_short_name
        HAVING COUNT(t.task_id) > 0
        ORDER BY bac DESC
      `),
      db.request().input('pid', sql.NVarChar, projId).query(`
        SELECT TOP 500
          t.task_id, t.task_code, t.task_name, t.status_code,
          t.task_type, t.phys_complete_pct,
          t.total_float_hr_cnt, t.target_start_date, t.target_end_date,
          t.act_start_date, t.act_end_date, t.early_end_date,
          t.target_drtn_hr_cnt, t.remain_drtn_hr_cnt,
          t.cstr_type AS constraint_type,
          ISNULL(tr_sum.bac, 0) AS bac,
          ISNULL(tr_sum.ac,  0) AS ac,
          ISNULL(tr_sum.bcwp,0) AS bcwp,
          ISNULL(pred_cnt.pred_count, 0) AS pred_count,
          ISNULL(succ_cnt.succ_count, 0) AS succ_count
        FROM ${S}.TASK t
        OUTER APPLY (
          SELECT SUM(ISNULL(tr.target_cost,0)) AS bac,
                 SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS ac,
                 SUM(ISNULL(tr.target_cost,0) * t2.phys_complete_pct/100.0) AS bcwp,
                 SUM(ISNULL(tr.remain_cost,0)) AS rc
          FROM ${S}.TASKRSRC tr
          JOIN ${S}.TASK t2 ON tr.task_id = t2.task_id
          WHERE tr.task_id = t.task_id
        ) tr_sum
        OUTER APPLY (
          SELECT COUNT(*) AS pred_count FROM ${S}.TASKPRED tp
          WHERE tp.task_id = t.task_id
        ) pred_cnt
        OUTER APPLY (
          SELECT COUNT(*) AS succ_count FROM ${S}.TASKPRED tp2
          WHERE tp2.pred_task_id = t.task_id
        ) succ_cnt
        WHERE t.proj_id = @pid
          AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        ORDER BY
          CASE t.status_code WHEN 'TK_Active' THEN 0 WHEN 'TK_NotStart' THEN 1 ELSE 2 END,
          t.total_float_hr_cnt ASC
      `),
      db.request().input('pid', sql.NVarChar, projId).query(`
        SELECT
          COUNT(*) AS activity_count,
          SUM(CASE WHEN status_code = 'TK_Complete' THEN 1 ELSE 0 END) AS complete_count,
          SUM(CASE WHEN status_code = 'TK_Active' THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN status_code = 'TK_NotStart' THEN 1 ELSE 0 END) AS not_started_count,
          SUM(CASE WHEN task_type IN ('TT_Mile','TT_FinMile') THEN 1 ELSE 0 END) AS milestone_count,
          SUM(CASE WHEN ISNULL(total_float_hr_cnt,0) = 0 AND status_code <> 'TK_Complete' THEN 1 ELSE 0 END) AS critical_count
        FROM ${S}.TASK
        WHERE proj_id = @pid
          AND task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
      `),
    ])

    if (!projRes.recordset.length) return res.status(404).json({ error: 'Project not found' })
    const proj = projRes.recordset[0]
    const population = populationRes.recordset[0] || {}

    const bac  = wbsRes.recordset.reduce((s, w) => s + safe(w.bac),  0)
    const bcwp = wbsRes.recordset.reduce((s, w) => s + safe(w.bcwp), 0)
    const ac   = wbsRes.recordset.reduce((s, w) => s + safe(w.ac),   0)
    const cpi  = ac > 0 ? bcwp / ac : 0
    const eac  = cpi > 0 ? bac / cpi : bac

    const activities = actRes.recordset.map(t => ({
      taskCode:      t.task_code,
      taskName:      t.task_name,
      status:        t.status_code,
      type:          t.task_type,
      physPct:       safe(t.phys_complete_pct),
      totalFloatHrs: safe(t.total_float_hr_cnt),
      totalFloatDays: Math.round(safe(t.total_float_hr_cnt) / 8),
      plannedDuration: safe(t.target_drtn_hr_cnt),
      constraintType: t.constraint_type || '',
      hasPredecessor: safe(t.pred_count) > 0 ? 1 : 0,
      hasSuccessor:   safe(t.succ_count) > 0 ? 1 : 0,
      plannedStart:  t.target_start_date ? new Date(t.target_start_date).toISOString().slice(0,10) : null,
      plannedFinish: t.target_end_date   ? new Date(t.target_end_date  ).toISOString().slice(0,10) : null,
      actualStart:   t.act_start_date    ? new Date(t.act_start_date   ).toISOString().slice(0,10) : null,
      actualFinish:  t.act_end_date      ? new Date(t.act_end_date     ).toISOString().slice(0,10) : null,
      bac: safe(t.bac), ac: safe(t.ac), bcwp: safe(t.bcwp),
    }))

    res.json({
      project: {
        projectId:       proj.proj_id,
        projectName:     proj.proj_short_name,
        epsId:           proj.parent_wbs_id,
        dataDate:        proj.last_recalc_date ? new Date(proj.last_recalc_date).toISOString().slice(0,10) : null,
        plannedStart:    proj.plan_start_date  ? new Date(proj.plan_start_date ).toISOString().slice(0,10) : null,
        scheduledFinish: proj.scd_end_date     ? new Date(proj.scd_end_date    ).toISOString().slice(0,10) : null,
      },
      kpis: {
        bac, bcwp, ac, eac, vac: bac - eac,
        spi: 1.0, cpi, cv: bcwp - ac,
        pctComplete:    bac > 0 ? (bcwp / bac) * 100 : 0,
        activityCount:  safe(population.activity_count),
        completeCount:  safe(population.complete_count),
        activeCount:    safe(population.active_count),
        notStartedCount:safe(population.not_started_count),
        milestoneCount: safe(population.milestone_count),
        criticalCount:  safe(population.critical_count),
        currency: 'SAR',
      },
      wbsBreakdown: wbsRes.recordset.map(w => ({
        wbsName:       w.wbs_name,
        activityCount: safe(w.activity_count),
        bac:  safe(w.bac), bcwp: safe(w.bcwp), ac: safe(w.ac),
        cpi:  safe(w.ac) > 0 ? safe(w.bcwp) / safe(w.ac) : 0,
        pctComplete: safe(w.bac) > 0 ? (safe(w.bcwp) / safe(w.bac)) * 100 : 0,
      })),
      activities,
    })

  } catch (err) {
    console.error('/api/project:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── S-Curve ──────────────────────────────────────────────────────────────────

app.get('/api/scurve/:projId', async (req, res) => {
  try {
    const db     = await getPool()
    const projId = req.params.projId
    const discipline = String(req.query.discipline || '').trim()
    const phase = String(req.query.phase || '').trim()
    const year = /^\d{4}$/.test(String(req.query.year || '')) ? Number(req.query.year) : null

    // 1) Calendars (parse once, cache by clndr_id)
    const calCache = await loadCalendars(db)

    // 2) Project data date - finish bound for in-progress actuals/earned
    const ddRes = await db.request().input('pid', sql.NVarChar, projId).query(`
      SELECT CONVERT(date, MAX(COALESCE(last_recalc_date, GETDATE()))) AS dd
      FROM ${S}.PROJECT WHERE proj_id = @pid
    `)
    const dataDate = ddRes.recordset[0] && ddRes.recordset[0].dd

    // 3) Per resource-assignment rows (assignment-level dates preferred)
    const curveRequest = db.request().input('pid', sql.NVarChar, projId)
    if (discipline) curveRequest.input('discipline', sql.NVarChar, discipline)
    if (phase) curveRequest.input('phase',sql.NVarChar,phase)
    if (year) curveRequest.input('yearStart',sql.Date,new Date(Date.UTC(year,0,1))).input('yearEnd',sql.Date,new Date(Date.UTC(year+1,0,1)))
    const rows = await curveRequest.query(`
      SELECT
        t.clndr_id                                                AS clndr_id,
        t.phys_complete_pct                                       AS pct,
        ISNULL(tr.target_cost,0)                                  AS target_cost,
        ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)      AS actual_cost,
        COALESCE(tr.target_start_date, t.target_start_date, t.early_start_date) AS plan_start,
        COALESCE(tr.target_end_date,   t.target_end_date,   t.early_end_date)   AS plan_finish,
        COALESCE(tr.act_start_date, t.act_start_date)            AS act_start,
        COALESCE(tr.act_end_date,   t.act_end_date)              AS act_finish
      FROM ${S}.TASKRSRC tr
      JOIN ${S}.TASK t ON tr.task_id = t.task_id
      WHERE t.proj_id = @pid
        AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        ${discipline ? `AND EXISTS (
          SELECT 1 FROM ${S}.TASKACTV ta
          JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
          JOIN ${S}.ACTVCODE acd ON acd.actv_code_id=ta.actv_code_id
          WHERE ta.task_id=t.task_id AND at2.actv_code_type='0zXPMO_DISC'
            AND (acd.short_name=@discipline OR acd.actv_code_name=@discipline)
        )` : ''}
        ${phase ? `AND EXISTS (
          SELECT 1 FROM ${S}.TASKACTV tap JOIN ${S}.ACTVTYPE atp ON atp.actv_code_type_id=tap.actv_code_type_id
          JOIN ${S}.ACTVCODE acp ON acp.actv_code_id=tap.actv_code_id
          WHERE tap.task_id=t.task_id AND atp.actv_code_type='0zXPMO_PHASE'
            AND (acp.short_name=@phase OR acp.actv_code_name=@phase)
        )` : ''}
        ${year ? `AND COALESCE(tr.act_start_date,tr.target_start_date,t.act_start_date,t.target_start_date,t.early_start_date) < @yearEnd
          AND COALESCE(tr.act_end_date,tr.target_end_date,t.act_end_date,t.early_end_date,t.target_end_date) >= @yearStart` : ''}
    `)

    const scurve = spreadRows(rows.recordset, calCache, dataDate)
    res.json({ projectId: projId, discipline: discipline || null, phase:phase||null, year:year||null, scurve })
  } catch (err) {
    console.error('/api/scurve:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── EPS / Portfolio S-Curve ─────────────────────────────────────────────────
// GET /api/scurve-eps?parent_wbs_id=N   (omit param = whole database)
// Monthly PV / EV / AC across all projects in the EPS group, computed live.

app.get('/api/scurve-eps', async (req, res) => {
  try {
    const db    = await getPool()
    const eps   = req.query.parent_wbs_id ? parseInt(req.query.parent_wbs_id) : null
    const under = req.query.under_wbs_id  ? parseInt(req.query.under_wbs_id)  : null
    const epsFilter = under !== null
      ? `AND w.parent_wbs_id IN (SELECT wbs_id FROM EPS_Sub WHERE is_project = 0)`
      : (eps !== null ? `AND w.parent_wbs_id = ${eps}` : '')

    const calCache = await loadCalendars(db)

    const result = await db.request().query(`
      ${under !== null ? epsSubtreeCte(under) : ''}
      SELECT
        t.clndr_id                                                AS clndr_id,
        t.phys_complete_pct                                       AS pct,
        ISNULL(tr.target_cost,0)                                  AS target_cost,
        ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)      AS actual_cost,
        COALESCE(tr.target_start_date, t.target_start_date, t.early_start_date) AS plan_start,
        COALESCE(tr.target_end_date,   t.target_end_date,   t.early_end_date)   AS plan_finish,
        COALESCE(tr.act_start_date, t.act_start_date)            AS act_start,
        COALESCE(tr.act_end_date,   t.act_end_date)              AS act_finish,
        CONVERT(date, p.last_recalc_date)                        AS proj_dd
      FROM ${S}.TASKRSRC tr
      JOIN ${S}.TASK t    ON tr.task_id = t.task_id
      JOIN ${S}.PROJECT p ON p.proj_id  = t.proj_id AND p.project_flag = 'Y'
      LEFT JOIN (
        SELECT proj_id, parent_wbs_id
        FROM ${S}.PROJWBS
        WHERE proj_node_flag = 'Y'
      ) w ON w.proj_id = p.proj_id
      WHERE t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        ${epsFilter}
      ${under !== null ? 'OPTION (MAXRECURSION 0)' : ''}
    `)

    const scurve = spreadRows(result.recordset, calCache, null)
    res.json({ epsId: under !== null ? under : eps, scurve })
  } catch (err) {
    console.error('/api/scurve-eps:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── UDF Types discovery ──────────────────────────────────────────────────────

app.get('/api/udf-types', async (req, res) => {
  try {
    const db = await getPool()
    // Get columns first to find right names
    const cols = await db.request().query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA='${S}' AND TABLE_NAME='UDFTYPE'
      ORDER BY ORDINAL_POSITION
    `)
    const colNames = cols.recordset.map((c) => c.COLUMN_NAME).join(', ')

    const result = await db.request().query(`
      SELECT udf_type_id, udf_type_label, table_name
      FROM ${S}.UDFTYPE
      WHERE table_name IN ('PROJECT','TASK','PROJWBS')
      ORDER BY table_name, udf_type_label
    `)
    res.json({ availableColumns: colNames, udfTypes: result.recordset })
      } catch (err) {
    console.error('/api/udf-types:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── UDF Values for projects ──────────────────────────────────────────────────

app.get('/api/udf-values', async (req, res) => {
  try {
    const db = await getPool()
    const typeId = req.query.type_id
    if (!typeId) return res.status(400).json({ error: 'type_id required' })

    const result = await db.request()
      .input('tid', sql.Int, parseInt(typeId))
      .query(`
        SELECT fk_id AS proj_id, udf_text, udf_code_id, udf_number, udf_date
        FROM ${S}.UDFVALUE
        WHERE udf_type_id = @tid
        ORDER BY fk_id
      `)
    res.json({ values: result.recordset })
  } catch (err) {
    console.error('/api/udf-values:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── EPS summary (helps identify which eps_id = which portfolio) ─────────────

app.get('/api/eps-summary', async (req, res) => {
  try {
    const db = await getPool()
    const result = await db.request().query(`
      SELECT p.parent_wbs_id,
             COUNT(*) AS project_count,
             SUM(ISNULL(cost.bac, 0)) AS total_bac,
             MIN(p.proj_short_name) AS sample_proj
      FROM ${S}.PROJECT p
      OUTER APPLY (
        SELECT SUM(tr.target_cost) AS bac
        FROM ${S}.TASKRSRC tr
        JOIN ${S}.TASK t ON tr.task_id = t.task_id
        WHERE t.proj_id = p.proj_id
      ) cost
      WHERE p.project_flag = 'Y'
      GROUP BY p.parent_wbs_id
      ORDER BY total_bac DESC
    `)
    res.json({ epsSummary: result.recordset })
  } catch (err) {
    console.error('/api/eps-summary:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── EPS tree (full recursive hierarchy) ─────────────────────────────────────
// Unbounded recursive CTE from the EPS root(s) down parent_wbs_id — no fixed
// depth, no hardcoded node list. Classification via LEFT JOIN to PROJECT:
// a node is a true Project only if a PROJECT row with project_flag='Y' exists;
// otherwise it is EPS (populated OR empty — empty EPS folders are legitimate,
// e.g. EPS6, SECArch1). Recursion stops at Project nodes so project-internal
// WBS elements are never enumerated.
//
// Returns { nodes: [...] } sorted by breadcrumb path. Each node:
//   wbsId, parentWbsId, projId, name (wbs_short_name, fallback wbs_name),
//   longName, type ('eps'|'project'), depth, path, idPath (ancestor wbs_ids
//   root→self), projectCount (descendant true-project count, EPS nodes)

app.get('/api/eps-tree', async (req, res) => {
  try {
    const db = await getPool()
    const result = await db.request().query(`
      WITH N AS (
        -- Classification in a NON-recursive CTE (SQL Server forbids OUTER JOIN
        -- in the recursive member). A node is a true Project only if a PROJECT
        -- row with project_flag='Y' exists; EPS pseudo-rows carry flag 'N'.
        SELECT w.wbs_id, w.parent_wbs_id, w.wbs_short_name, w.wbs_name, w.proj_id,
               CASE WHEN pr.proj_id IS NOT NULL THEN 1 ELSE 0 END AS is_project
        FROM ${S}.PROJWBS w
        LEFT JOIN ${S}.PROJECT pr ON pr.proj_id = w.proj_id AND pr.project_flag = 'Y'
      ),
      EPS_Tree AS (
        SELECT n.wbs_id, n.parent_wbs_id, n.wbs_short_name, n.wbs_name, n.proj_id,
               n.is_project,
               1 AS depth,
               CAST(n.wbs_short_name AS VARCHAR(1000)) AS path
        FROM N n
        WHERE n.parent_wbs_id IS NULL
        UNION ALL
        SELECT n.wbs_id, n.parent_wbs_id, n.wbs_short_name, n.wbs_name, n.proj_id,
               n.is_project,
               t.depth + 1,
               CAST(t.path + ' > ' + n.wbs_short_name AS VARCHAR(1000))
        FROM N n
        INNER JOIN EPS_Tree t ON n.parent_wbs_id = t.wbs_id AND t.is_project = 0
      )
      SELECT * FROM EPS_Tree ORDER BY path
      OPTION (MAXRECURSION 0)
    `)

    const rows = result.recordset
    const byId = new Map()
    rows.forEach(r => byId.set(r.wbs_id, r))

    // idPath: chain of wbs_ids from root down to (and including) the node
    function idPathOf(r) {
      const chain = []
      let cur = r
      let guard = 0
      while (cur && guard++ < 100) {
        chain.unshift(String(cur.wbs_id))
        cur = cur.parent_wbs_id != null ? byId.get(cur.parent_wbs_id) : null
      }
      return chain
    }

    // Descendant true-project counts: each project increments every EPS ancestor
    const counts = new Map()
    rows.forEach(r => {
      if (!r.is_project) return
      let cur = r.parent_wbs_id != null ? byId.get(r.parent_wbs_id) : null
      let guard = 0
      while (cur && guard++ < 100) {
        counts.set(cur.wbs_id, (counts.get(cur.wbs_id) || 0) + 1)
        cur = cur.parent_wbs_id != null ? byId.get(cur.parent_wbs_id) : null
      }
    })

    const nodes = rows.map(r => ({
      wbsId:       String(r.wbs_id),
      parentWbsId: r.parent_wbs_id != null ? String(r.parent_wbs_id) : null,
      projId:      r.proj_id != null ? r.proj_id : null,
      name:        r.wbs_short_name || r.wbs_name || String(r.wbs_id),
      longName:    r.wbs_name || r.wbs_short_name || '',
      type:        r.is_project ? 'project' : 'eps',
      depth:       r.depth,
      path:        r.path,
      idPath:      idPathOf(r),
      projectCount: r.is_project ? 1 : (counts.get(r.wbs_id) || 0),
    }))

    res.json({ nodes })
  } catch (err) {
    console.error('/api/eps-tree:', err.message)
    res.status(500).json({ error: err.message })
  }
})


// ─── Resources — Portfolio Level ──────────────────────────────────────────────

app.get('/resources', async (req, res) => {
  try {
    const db = await getPool()

    // Portfolio resource summary from TASKRSRC + RSRC
    const result = await db.request().query(`
      SELECT
        r.rsrc_id, r.rsrc_name, r.rsrc_short_name AS resource_code,
        CASE r.rsrc_type
          WHEN 'RT_Labor' THEN 'Labor'
          WHEN 'RT_Equip' THEN 'Equipment'
          WHEN 'RT_Mat'   THEN 'Material'
          ELSE 'Other' END AS resource_type,
        p.proj_id,
        p.proj_short_name AS project_name,
        SUM(ISNULL(tr.target_qty, 0))                             AS planned_hours,
        SUM(ISNULL(tr.act_reg_qty, 0) + ISNULL(tr.act_ot_qty, 0)) AS actual_hours,
        SUM(ISNULL(tr.remain_qty, 0))                             AS remaining_hours,
        SUM(ISNULL(tr.target_cost, 0))                            AS planned_cost,
        SUM(ISNULL(tr.act_reg_cost, 0) + ISNULL(tr.act_ot_cost, 0)) AS actual_cost,
        COUNT(DISTINCT tr.task_id)                                AS activity_count
      FROM ${S}.TASKRSRC tr
      JOIN ${S}.RSRC r ON r.rsrc_id = tr.rsrc_id
      JOIN ${S}.TASK t ON t.task_id = tr.task_id
      JOIN ${S}.PROJECT p ON p.proj_id = t.proj_id
      WHERE p.project_flag = 'Y'
        AND p.proj_short_name LIKE 'ZAP%'
        AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
        AND r.rsrc_type IN ('RT_Labor','RT_Equip','RT_Mat')
      GROUP BY r.rsrc_id, r.rsrc_name, r.rsrc_short_name, r.rsrc_type,
               p.proj_id, p.proj_short_name
      ORDER BY planned_hours DESC
    `)

    const resources = result.recordset.map(r => ({
      proj_id:        r.proj_id,
      project_name:   r.project_name,
      resource_code:  r.resource_code,
      resource_name:  r.resource_name,
      resource_type:  r.resource_type,
      planned_hours:  safe(r.planned_hours),
      actual_hours:   safe(r.actual_hours),
      remaining_hours: safe(r.remaining_hours),
      planned_cost:   safe(r.planned_cost),
      actual_cost:    safe(r.actual_cost),
      activity_count: safe(r.activity_count),
    }))

    const totalPlanned  = resources.reduce((s, r) => s + r.planned_hours,  0)
    const totalActual   = resources.reduce((s, r) => s + r.actual_hours,   0)
    const totalRemain   = resources.reduce((s, r) => s + r.remaining_hours, 0)
    const labor         = resources.filter(r => r.resource_type === 'Labor')
    const overAllocated = resources
      .filter(r => r.planned_hours > 0 && r.actual_hours > r.planned_hours)
      .map(r => ({
        ...r,
        overrun_pct: Math.round(((r.actual_hours - r.planned_hours) / r.planned_hours) * 100),
      }))

    // Monthly histogram — top 10 labor resources
    const topResources = labor.slice(0, 10).map(r => r.resource_code).join("','")
    let histogram = []
    if (topResources) {
      const histResult = await db.request().query(`
        SELECT
          r.rsrc_short_name AS resource_code,
          r.rsrc_name       AS resource_name,
          r.rsrc_type,
          CONVERT(date, DATEADD(month, DATEDIFF(month,0,t.target_start_date), 0)) AS month,
          SUM(ISNULL(tr.target_qty, 0))                              AS planned_hours,
          SUM(ISNULL(tr.act_reg_qty,0) + ISNULL(tr.act_ot_qty, 0))  AS actual_hours
        FROM ${S}.TASKRSRC tr
        JOIN ${S}.RSRC r ON r.rsrc_id = tr.rsrc_id
        JOIN ${S}.TASK t ON t.task_id = tr.task_id
        JOIN ${S}.PROJECT p ON p.proj_id = t.proj_id
        WHERE p.project_flag = 'Y'
          AND p.proj_short_name LIKE 'ZAP%'
          AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
          AND t.target_start_date IS NOT NULL
          AND r.rsrc_short_name IN ('${topResources}')
        GROUP BY r.rsrc_short_name, r.rsrc_name, r.rsrc_type,
                 CONVERT(date, DATEADD(month, DATEDIFF(month,0,t.target_start_date),0))
        ORDER BY month ASC
      `)
      histogram = histResult.recordset.map(h => ({
        resource_code: h.resource_code,
        resource_name: h.resource_name,
        resource_type: h.rsrc_type,
        month: new Date(h.month).toISOString().slice(0, 7),
        planned_hours: safe(h.planned_hours),
        actual_hours:  safe(h.actual_hours),
      }))
    }

    res.json({
      summary: {
        total_resources: resources.length,
        total_labor:     labor.length,
        total_planned_hrs:   totalPlanned,
        total_actual_hrs:    totalActual,
        total_remaining_hrs: totalRemain,
        over_allocated:  overAllocated.length,
      },
      resources,
      overAllocated,
      histogram,
    })
  } catch (err) {
    console.error('/resources:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Resources — Single Project ───────────────────────────────────────────────

app.get('/resources/:projId', async (req, res) => {
  try {
    const db     = await getPool()
    const projId = req.params.projId

    const result = await db.request().input('pid', sql.NVarChar, projId).query(`
      SELECT
        r.rsrc_short_name AS resource_code,
        r.rsrc_name       AS resource_name,
        CASE r.rsrc_type
          WHEN 'RT_Labor' THEN 'Labor'
          WHEN 'RT_Equip' THEN 'Equipment'
          WHEN 'RT_Mat'   THEN 'Material'
          ELSE 'Other' END AS resource_type,
        SUM(ISNULL(tr.target_qty, 0))                              AS planned_hours,
        SUM(ISNULL(tr.act_reg_qty,0) + ISNULL(tr.act_ot_qty, 0))  AS actual_hours,
        SUM(ISNULL(tr.remain_qty, 0))                              AS remaining_hours,
        SUM(ISNULL(tr.target_cost, 0))                             AS planned_cost,
        SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS actual_cost
      FROM ${S}.TASKRSRC tr
      JOIN ${S}.RSRC r   ON r.rsrc_id  = tr.rsrc_id
      JOIN ${S}.TASK t   ON t.task_id  = tr.task_id
      WHERE t.proj_id = @pid
        AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
      GROUP BY r.rsrc_short_name, r.rsrc_name, r.rsrc_type
      ORDER BY planned_hours DESC
    `)

    const resources = await Promise.all(result.recordset.map(async r => {
      const actResult = await db.request()
        .input('pid2', sql.NVarChar, projId)
        .input('rcode', sql.NVarChar, r.resource_code)
        .query(`
          SELECT TOP 20
            t.task_code AS activity_id, t.task_name AS activity_name,
            t.target_start_date AS start, t.target_end_date AS finish,
            t.phys_complete_pct AS pct_complete,
            ISNULL(tr.target_qty, 0)                              AS planned_hours,
            ISNULL(tr.act_reg_qty,0) + ISNULL(tr.act_ot_qty, 0)  AS actual_hours,
            ISNULL(tr.remain_qty, 0)                              AS remaining_hours
          FROM ${S}.TASKRSRC tr
          JOIN ${S}.RSRC r2 ON r2.rsrc_id = tr.rsrc_id
          JOIN ${S}.TASK t  ON t.task_id  = tr.task_id
          WHERE t.proj_id = @pid2
            AND r2.rsrc_short_name = @rcode
            AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
          ORDER BY tr.target_qty DESC
        `)
      return {
        resource_code:   r.resource_code,
        resource_name:   r.resource_name,
        resource_type:   r.resource_type,
        planned_hours:   safe(r.planned_hours),
        actual_hours:    safe(r.actual_hours),
        remaining_hours: safe(r.remaining_hours),
        planned_cost:    safe(r.planned_cost),
        actual_cost:     safe(r.actual_cost),
        activities: actResult.recordset.map(a => ({
          activity_id:     a.activity_id,
          activity_name:   a.activity_name,
          start:   a.start   ? new Date(a.start  ).toISOString().slice(0,10) : null,
          finish:  a.finish  ? new Date(a.finish ).toISOString().slice(0,10) : null,
          pct_complete:    safe(a.pct_complete),
          planned_hours:   safe(a.planned_hours),
          actual_hours:    safe(a.actual_hours),
          remaining_hours: safe(a.remaining_hours),
        })),
      }
    }))

    res.json({ resources })
  } catch (err) {
    console.error('/resources/:projId:', err.message)
    res.status(500).json({ error: err.message })
  }
})


// ─── Weekly Progress Report (live, read-only) ────────────────────────────────
function parseProjectIds(value) {
  return [...new Set(String(value || '').split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)).map(Number))]
}

app.get('/api/disciplines', async (req, res) => {
  try {
    const rawProjectIds = String(req.query.project_ids || '').split(',').map(value => value.trim()).filter(Boolean)
    if (!rawProjectIds.length || rawProjectIds.some(value => !/^\d+$/.test(value))) return res.status(400).json({ error: 'project_ids must contain numeric P6 project IDs' })
    const projectIds = parseProjectIds(req.query.project_ids)
    if (!projectIds.length) return res.status(400).json({ error: 'project_ids required' })
    const db = await getPool()
    const request = db.request()
    const placeholders = projectIds.map((projectId,index) => {
      request.input(`project${index}`,sql.Int,projectId)
      return `@project${index}`
    }).join(',')
    const result = await request.query(`
      SELECT DISTINCT ac.actv_code_id AS codeId, ac.short_name AS code, ac.actv_code_name AS name
      FROM ${S}.TASKACTV ta
      JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
      JOIN ${S}.ACTVCODE ac ON ac.actv_code_id=ta.actv_code_id
      WHERE ta.proj_id IN (${placeholders}) AND at2.actv_code_type='0zXPMO_DISC'
      ORDER BY ac.actv_code_name
    `)
    let disciplines = result.recordset
    if (!disciplines.length) {
      const globalResult = await db.request().query(`
        SELECT DISTINCT ac.actv_code_id AS codeId, ac.short_name AS code, ac.actv_code_name AS name
        FROM ${S}.ACTVCODE ac
        JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ac.actv_code_type_id
        WHERE at2.actv_code_type='0zXPMO_DISC'
        ORDER BY ac.actv_code_name
      `)
      disciplines = globalResult.recordset
    }
    res.json({ disciplines })
  } catch (err) {
    console.error('/api/disciplines:', err.message)
    res.status(500).json({ error: err.message })
  }
})

app.get('/api/phases', async (req, res) => {
  try {
    const raw = String(req.query.project_ids || '').split(',').map(v => v.trim()).filter(Boolean)
    if (!raw.length || raw.some(v => !/^\d+$/.test(v))) return res.status(400).json({ error: 'project_ids must contain numeric P6 project IDs' })
    const projectIds = parseProjectIds(req.query.project_ids), db = await getPool(), request = db.request()
    const placeholders = projectIds.map((id,index) => { request.input(`project${index}`,sql.Int,id); return `@project${index}` }).join(',')
    const result = await request.query(`
      SELECT DISTINCT ac.actv_code_id AS codeId, ac.short_name AS code, ac.actv_code_name AS name
      FROM ${S}.TASKACTV ta JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
      JOIN ${S}.ACTVCODE ac ON ac.actv_code_id=ta.actv_code_id
      WHERE ta.proj_id IN (${placeholders}) AND at2.actv_code_type='0zXPMO_PHASE'
      ORDER BY ac.short_name`)
    let phases = result.recordset
    if (!phases.length) {
      const globalResult = await db.request().query(`
        SELECT DISTINCT ac.actv_code_id AS codeId, ac.short_name AS code, ac.actv_code_name AS name
        FROM ${S}.ACTVCODE ac
        JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ac.actv_code_type_id
        WHERE at2.actv_code_type='0zXPMO_PHASE'
        ORDER BY ac.short_name
      `)
      phases = globalResult.recordset
    }
    res.json({ phases })
  } catch (err) { console.error('/api/phases:',err.message); res.status(500).json({error:err.message}) }
})

// GET /api/weekly-report?project_ids=1,2&discipline=ENG
// project_ids are internal P6 proj_id values. discipline accepts ACTVCODE.short_name
// or ACTVCODE.actv_code_name from the global type 0zXPMO_DISC.
app.get('/api/weekly-report', async (req, res) => {
  try {
    const db = await getPool()
    const projectIds = parseProjectIds(req.query.project_ids)
    if (!projectIds.length) return res.status(400).json({ error: 'project_ids required' })

    const discipline = String(req.query.discipline || '').trim()
    const phases = String(req.query.phases || req.query.phase || '')
      .split(',').map(value => value.trim()).filter(Boolean)
      .filter((value, index, list) => list.indexOf(value) === index)
    const years = String(req.query.years || req.query.year || '')
      .split(',').map(value => value.trim()).filter(value => /^\d{4}$/.test(value))
      .map(Number).filter((value, index, list) => list.indexOf(value) === index).sort()
    const ids = projectIds.join(',')
    const request = () => {
      const r = db.request()
      if (discipline) r.input('discipline', sql.NVarChar, discipline)
      phases.forEach((phase,index) => r.input(`phase${index}`, sql.NVarChar, phase))
      years.forEach((year,index) => r
        .input(`yearStart${index}`,sql.Date,new Date(Date.UTC(year,0,1)))
        .input(`yearEnd${index}`,sql.Date,new Date(Date.UTC(year+1,0,1))))
      return r
    }
    const discWhere = discipline ? `AND EXISTS (
      SELECT 1 FROM ${S}.TASKACTV ta_disc
      JOIN ${S}.ACTVTYPE at_disc ON at_disc.actv_code_type_id=ta_disc.actv_code_type_id
      JOIN ${S}.ACTVCODE ac_disc ON ac_disc.actv_code_id=ta_disc.actv_code_id
      WHERE ta_disc.task_id=t.task_id AND at_disc.actv_code_type='0zXPMO_DISC'
        AND (ac_disc.short_name=@discipline OR ac_disc.actv_code_name=@discipline)
    )` : ''
    const phaseWhere = phases.length ? `AND EXISTS (
      SELECT 1 FROM ${S}.TASKACTV ta_phase JOIN ${S}.ACTVTYPE at_phase ON at_phase.actv_code_type_id=ta_phase.actv_code_type_id
      JOIN ${S}.ACTVCODE ac_phase ON ac_phase.actv_code_id=ta_phase.actv_code_id
      WHERE ta_phase.task_id=t.task_id AND at_phase.actv_code_type='0zXPMO_PHASE'
        AND (${phases.map((_,index)=>`ac_phase.short_name=@phase${index} OR ac_phase.actv_code_name=@phase${index}`).join(' OR ')})
    )` : ''
    const yearWhere = years.length ? `AND (${years.map((_,index)=>`(
      COALESCE(t.act_start_date,t.target_start_date,t.early_start_date,t.target_end_date,t.early_end_date) < @yearEnd${index}
      AND COALESCE(t.act_end_date,t.early_end_date,t.target_end_date,t.act_start_date,t.target_start_date) >= @yearStart${index}
    )`).join(' OR ')})` : ''

    const [metaRes, discRes, evmRes, actRes, rowsRes] = await Promise.all([
      db.request().query(`
        SELECT p.proj_id, p.proj_short_name, w.wbs_name AS project_title,
               p.last_recalc_date, p.scd_end_date
        FROM ${S}.PROJECT p
        LEFT JOIN ${S}.PROJWBS w ON w.proj_id=p.proj_id AND w.proj_node_flag='Y'
        WHERE p.proj_id IN (${ids})
      `),
      db.request().query(`
        SELECT DISTINCT ac.short_name AS code, ac.actv_code_name AS name
        FROM ${S}.TASKACTV ta
        JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
        JOIN ${S}.ACTVCODE ac ON ac.actv_code_id=ta.actv_code_id
        WHERE ta.proj_id IN (${ids}) AND at2.actv_code_type='0zXPMO_DISC'
        ORDER BY ac.actv_code_name
      `),
      request().query(`
        SELECT
          SUM(ISNULL(rr.bac,0)) AS bac,
          SUM(ISNULL(rr.bac,0)*ISNULL(t.phys_complete_pct,0)/100.0) AS bcwp,
          SUM(ISNULL(rr.ac,0)) AS ac,
          SUM(ISNULL(rr.rc,0)) AS rc,
          COUNT(*) AS activity_count,
          SUM(CASE WHEN t.status_code='TK_Complete' THEN 1 ELSE 0 END) AS complete_count,
          SUM(CASE WHEN t.status_code='TK_Active' THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN t.total_float_hr_cnt < 0 AND t.status_code <> 'TK_Complete' THEN 1 ELSE 0 END) AS negative_float_count,
          SUM(CASE WHEN t.total_float_hr_cnt BETWEEN 0 AND 80 AND t.status_code <> 'TK_Complete' THEN 1 ELSE 0 END) AS near_critical_count,
          MIN(CASE WHEN t.status_code <> 'TK_Complete' THEN t.total_float_hr_cnt END) AS min_float_hrs,
          MAX(COALESCE(t.early_end_date,t.target_end_date)) AS forecast_finish,
          MAX(p.last_recalc_date) AS data_date
        FROM ${S}.TASK t
        JOIN ${S}.PROJECT p ON p.proj_id=t.proj_id
        OUTER APPLY (
          SELECT SUM(ISNULL(tr.target_cost,0)) bac,
                 SUM(ISNULL(tr.act_reg_cost,0)+ISNULL(tr.act_ot_cost,0)) ac,
                 SUM(ISNULL(tr.remain_cost,0)) rc
          FROM ${S}.TASKRSRC tr WHERE tr.task_id=t.task_id
        ) rr
        WHERE t.proj_id IN (${ids}) AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
          ${discWhere}
          ${phaseWhere}
          ${yearWhere}
      `),
      request().query(`
        SELECT TOP 300
          t.proj_id, p.proj_short_name, t.task_id, t.task_code, t.task_name,
           t.status_code, t.phys_complete_pct, t.total_float_hr_cnt, t.cstr_type AS constraint_type,
           COALESCE(t.early_start_date,t.target_start_date) AS start_date,
           COALESCE(t.early_end_date,t.target_end_date) AS finish_date,
           p.last_recalc_date AS project_data_date,
           w.wbs_short_name, w.wbs_name,
           ISNULL(trs.bac,0) AS bac,
           ISNULL(trs.ac,0) AS ac,
           disc.short_name AS discipline_code, disc.actv_code_name AS discipline_name,
           STUFF((SELECT DISTINCT ', '+r.rsrc_name
                  FROM ${S}.TASKRSRC trr JOIN ${S}.RSRC r ON r.rsrc_id=trr.rsrc_id
                  WHERE trr.task_id=t.task_id AND r.rsrc_name IS NOT NULL
                  FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,2,'') AS responsible_party
        FROM ${S}.TASK t
        JOIN ${S}.PROJECT p ON p.proj_id=t.proj_id
        LEFT JOIN ${S}.PROJWBS w ON w.wbs_id=t.wbs_id
        OUTER APPLY (
          SELECT SUM(ISNULL(tr.target_cost,0)) bac,
                 SUM(ISNULL(tr.act_reg_cost,0)+ISNULL(tr.act_ot_cost,0)) ac
          FROM ${S}.TASKRSRC tr WHERE tr.task_id=t.task_id
        ) trs
        OUTER APPLY (
          SELECT TOP 1 acd.short_name, acd.actv_code_name
          FROM ${S}.TASKACTV tad
          JOIN ${S}.ACTVTYPE atd ON atd.actv_code_type_id=tad.actv_code_type_id
          JOIN ${S}.ACTVCODE acd ON acd.actv_code_id=tad.actv_code_id
          WHERE tad.task_id=t.task_id AND atd.actv_code_type='0zXPMO_DISC'
        ) disc
        WHERE t.proj_id IN (${ids}) AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
          AND t.status_code <> 'TK_Complete'
          ${discWhere}
          ${phaseWhere}
          ${yearWhere}
        ORDER BY t.total_float_hr_cnt ASC, COALESCE(t.early_start_date,t.target_start_date)
      `),
      request().query(`
        SELECT t.clndr_id, t.phys_complete_pct AS pct,
          ISNULL(tr.target_cost,0) AS target_cost,
          ISNULL(tr.act_reg_cost,0)+ISNULL(tr.act_ot_cost,0) AS actual_cost,
          COALESCE(tr.target_start_date,t.target_start_date,t.early_start_date) AS plan_start,
          COALESCE(tr.target_end_date,t.target_end_date,t.early_end_date) AS plan_finish,
          COALESCE(tr.act_start_date,t.act_start_date) AS act_start,
          COALESCE(tr.act_end_date,t.act_end_date) AS act_finish,
          p.last_recalc_date AS data_date
        FROM ${S}.TASKRSRC tr
        JOIN ${S}.TASK t ON t.task_id=tr.task_id
        JOIN ${S}.PROJECT p ON p.proj_id=t.proj_id
        WHERE t.proj_id IN (${ids}) AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
          ${discWhere}
          ${phaseWhere}
          ${yearWhere}
      `)
    ])

    const ev = evmRes.recordset[0] || {}
    const bac=safe(ev.bac), bcwp=safe(ev.bcwp), ac=safe(ev.ac), rc=safe(ev.rc)
    const dataDate=ev.data_date ? new Date(ev.data_date).toISOString().slice(0,10) : null

    const calCache = await loadCalendars(db)
    const bcws = rowsRes.recordset.reduce((sum, row) => {
      const cal = calCache.get(row.clndr_id) || calCache.fallback
      return sum + costThroughDate(row.target_cost, row.plan_start, row.plan_finish || row.plan_start, ev.data_date, cal)
    }, 0)
    const curve = spreadRows(rowsRes.recordset, calCache, ev.data_date, 1)
    const spi=bcws>0?bcwp/bcws:0, cpi=ac>0?bcwp/ac:0, eac=ac+rc

    const activities = actRes.recordset.map(a => ({
      projectId:a.proj_id, project:a.proj_short_name, taskId:a.task_id,
      taskCode:a.task_code, taskName:a.task_name, status:a.status_code,
      physPct:safe(a.phys_complete_pct), totalFloatDays:Math.round(safe(a.total_float_hr_cnt)/8),
      start:a.start_date?new Date(a.start_date).toISOString().slice(0,10):null,
      finish:a.finish_date?new Date(a.finish_date).toISOString().slice(0,10):null,
      dataDate:a.project_data_date?new Date(a.project_data_date).toISOString().slice(0,10):null,
      wbsCode:a.wbs_short_name||'', wbsName:a.wbs_name||'', bac:safe(a.bac), ac:safe(a.ac),
      disciplineCode:a.discipline_code||'', disciplineName:a.discipline_name||'',
      responsible:a.responsible_party||null, constraintType:a.constraint_type||null
    }))
    const lookAhead = activities.filter(a => {
      if (!a.start || !a.dataDate) return false
      const projectDate=new Date(a.dataDate), projectEnd=new Date(a.dataDate)
      projectEnd.setDate(projectEnd.getDate()+28)
      return new Date(a.start)>=projectDate && new Date(a.start)<=projectEnd
    }).slice(0,80)
    const riskActivities = activities.filter(a => a.totalFloatDays < 0).slice(0,20)

    res.json({
      meta:{
        projects:metaRes.recordset.map(p=>({id:p.proj_id,code:p.proj_short_name,title:p.project_title||p.proj_short_name})),
        dataDate, discipline:discipline||null,
        phase:phases.length===1?phases[0]:null, phases:phases.length?phases:null,
        year:years.length===1?years[0]:null, years:years.length?years:null, projectCount:metaRes.recordset.length,
        scurveScale:1, evBasis:'physical-percent'
      },
      disciplines:discRes.recordset,
      evm:{bac,bcwp,bcws,ac,rc,eac,vac:bac-eac,sv:bcwp-bcws,cv:bcwp-ac,spi,cpi,
           pctComplete:bac>0?bcwp/bac*100:0, activityCount:safe(ev.activity_count),
           completeCount:safe(ev.complete_count),activeCount:safe(ev.active_count),
           negativeFloatCount:safe(ev.negative_float_count),nearCriticalCount:safe(ev.near_critical_count),
           minFloatDays:Math.round(safe(ev.min_float_hrs)/8),
           forecastFinish:ev.forecast_finish?new Date(ev.forecast_finish).toISOString().slice(0,10):null,
           currency:'SAR'},
      scurve:curve,
      scurveAsOf:{date:dataDate,planned:bcws,earned:bcwp,actual:ac},
      activities,
      lookAhead,
      risks:{negativeFloat:riskActivities},
      source:'live-p6'
    })
  } catch (err) {
    console.error('/api/weekly-report:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Pipeline endpoints (Time-Warp spec §4.1) — READ-ONLY SELECTs only ───────
// Used exclusively by C:\Projects\xpmoai\pipeline (local CLI). Never writes.

// Resolve an EPS node by wbs_short_name (fallback wbs_name) and return the
// project roots anywhere below it with the Stage-0 stats block per project.
app.get('/api/pipeline/eps-projects', async (req, res) => {
  try {
    const db = await getPool()
    const epsName = String(req.query.eps || '').trim()
    if (!epsName) return res.status(400).json({ error: 'eps required' })

    // EPS node = PROJWBS row whose short/long name matches and which is NOT
    // a true project (no PROJECT row with project_flag='Y').
    const epsRow = await db.request()
      .input('n', sql.VarChar, epsName)
      .query(`
        SELECT TOP 1 w.wbs_id
        FROM ${S}.PROJWBS w
        LEFT JOIN ${S}.PROJECT pr ON pr.proj_id = w.proj_id AND pr.project_flag = 'Y'
        WHERE (w.wbs_short_name = @n OR w.wbs_name = @n) AND pr.proj_id IS NULL
      `)
    if (!epsRow.recordset.length) return res.status(404).json({ error: `EPS not found: ${epsName}` })
    const rootId = epsRow.recordset[0].wbs_id

    // All true-project roots in the subtree (recursion stops at projects).
    const projs = await db.request().query(`
      ${epsSubtreeCte(rootId)}
      SELECT p.proj_id, p.proj_short_name, p.plan_start_date, p.plan_end_date,
             p.scd_end_date, p.last_recalc_date, p.fcst_start_date,
             w.wbs_id AS root_wbs_id, w.wbs_name AS project_title
      FROM ${S}.PROJECT p
      JOIN ${S}.PROJWBS w ON w.proj_id = p.proj_id AND w.proj_node_flag = 'Y'
      WHERE p.project_flag = 'Y'
        AND w.parent_wbs_id IN (SELECT wbs_id FROM EPS_Sub WHERE is_project = 0)
      OPTION (MAXRECURSION 0)
    `)
    if (!projs.recordset.length) return res.json({ eps: epsName, projects: [] })
    const ids = projs.recordset.map(p => p.proj_id).join(',')

    const [taskAgg, rsrcAgg, calAgg, codeAgg] = await Promise.all([
      db.request().query(`
        SELECT proj_id,
          SUM(CASE WHEN task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT') THEN 1 ELSE 0 END) AS activity_count,
          MIN(COALESCE(act_start_date, target_start_date, early_start_date)) AS min_date,
          MAX(COALESCE(act_end_date,   target_end_date,   early_end_date))   AS max_date,
          SUM(CASE WHEN act_start_date IS NOT NULL THEN 1 ELSE 0 END) AS acts_with_actual_start,
          SUM(CASE WHEN act_end_date   IS NOT NULL THEN 1 ELSE 0 END) AS acts_with_actual_finish,
          AVG(CAST(phys_complete_pct AS FLOAT)) AS phys_avg,
          MAX(CAST(phys_complete_pct AS FLOAT)) AS phys_max,
          SUM(CASE WHEN status_code = 'TK_Complete' THEN 1 ELSE 0 END) AS complete_count,
          SUM(CASE WHEN status_code = 'TK_Active'   THEN 1 ELSE 0 END) AS active_count
        FROM ${S}.TASK WHERE proj_id IN (${ids}) GROUP BY proj_id
      `),
      db.request().query(`
        SELECT t.proj_id,
          COUNT(*) AS assignment_count,
          SUM(ISNULL(tr.target_qty,0))  AS target_qty,
          SUM(ISNULL(tr.target_cost,0)) AS target_cost,
          SUM(ISNULL(tr.act_reg_qty,0) + ISNULL(tr.act_ot_qty,0))   AS actual_units,
          SUM(ISNULL(tr.act_reg_cost,0) + ISNULL(tr.act_ot_cost,0)) AS actual_cost,
          SUM(CASE WHEN ABS(ISNULL(tr.cost_per_qty,0) - 1) < 0.0001 THEN 1 ELSE 0 END) AS one_dollar_rates
        FROM ${S}.TASKRSRC tr JOIN ${S}.TASK t ON t.task_id = tr.task_id
        WHERE t.proj_id IN (${ids}) GROUP BY t.proj_id
      `),
      db.request().query(`
        SELECT DISTINCT t.proj_id, c.clndr_name
        FROM ${S}.TASK t JOIN ${S}.CALENDAR c ON c.clndr_id = t.clndr_id
        WHERE t.proj_id IN (${ids})
      `),
      db.request().query(`
        SELECT ta.proj_id, at2.actv_code_type,
               COUNT(DISTINCT ta.actv_code_id) AS value_count,
               COUNT(*) AS assignment_count
        FROM ${S}.TASKACTV ta
        JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id = ta.actv_code_type_id
        WHERE ta.proj_id IN (${ids})
        GROUP BY ta.proj_id, at2.actv_code_type
      `),
    ])

    const tMap = {}; taskAgg.recordset.forEach(r => { tMap[r.proj_id] = r })
    const rMap = {}; rsrcAgg.recordset.forEach(r => { rMap[r.proj_id] = r })
    const cMap = {}; calAgg.recordset.forEach(r => { (cMap[r.proj_id] = cMap[r.proj_id] || []).push(r.clndr_name) })
    const kMap = {}; codeAgg.recordset.forEach(r => {
      (kMap[r.proj_id] = kMap[r.proj_id] || []).push({
        type: r.actv_code_type, values: r.value_count, assignments: r.assignment_count,
      })
    })

    const projects = projs.recordset.map(p => {
      const t = tMap[p.proj_id] || {}
      const r = rMap[p.proj_id] || {}
      const targetCost = safe(r.target_cost)
      const targetQty  = safe(r.target_qty)
      const costRealism = targetCost === 0 ? 'none'
        : (safe(r.one_dollar_rates) > 0.8 * safe(r.assignment_count) ||
           Math.abs(targetCost - targetQty) < 0.01 * Math.max(targetCost, 1)) ? 'placeholder' : 'real'
      return {
        projId: p.proj_id,
        projShortName: p.proj_short_name,
        projectTitle: p.project_title,
        rootWbsId: p.root_wbs_id,
        planStart: p.plan_start_date, planEnd: p.plan_end_date,
        scdEnd: p.scd_end_date, lastRecalc: p.last_recalc_date,
        activityCount: safe(t.activity_count),
        minDate: t.min_date || null, maxDate: t.max_date || null,
        actsWithActualStart: safe(t.acts_with_actual_start),
        actsWithActualFinish: safe(t.acts_with_actual_finish),
        physAvg: safe(t.phys_avg), physMax: safe(t.phys_max),
        completeCount: safe(t.complete_count), activeCount: safe(t.active_count),
        assignmentCount: safe(r.assignment_count),
        targetCost, targetQty,
        actualUnits: safe(r.actual_units), actualCost: safe(r.actual_cost),
        resourceLoaded: safe(r.assignment_count) > 0,
        costRealism,
        calendars: cMap[p.proj_id] || [],
        codeTypes: kMap[p.proj_id] || [],
      }
    })
    res.json({ eps: epsName, rootWbsId: rootId, projects })
  } catch (err) {
    console.error('/api/pipeline/eps-projects:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// Code types + values present on one project (existing client codes + 0z).
app.get('/api/pipeline/project-codes/:projId', async (req, res) => {
  try {
    const db = await getPool()
    const pid = parseInt(req.params.projId)
    const result = await db.request().query(`
      SELECT at2.actv_code_type, at2.actv_code_type_id, at2.proj_id AS type_proj_id,
             ac.actv_code_id, ac.actv_code_name, ac.short_name,
             COUNT(ta.task_id) AS assignments
      FROM ${S}.TASKACTV ta
      JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id = ta.actv_code_type_id
      JOIN ${S}.ACTVCODE ac  ON ac.actv_code_id = ta.actv_code_id
      WHERE ta.proj_id = ${pid}
      GROUP BY at2.actv_code_type, at2.actv_code_type_id, at2.proj_id,
               ac.actv_code_id, ac.actv_code_name, ac.short_name
      ORDER BY at2.actv_code_type, ac.actv_code_name
    `)
    res.json({ projId: pid, codes: result.recordset })
  } catch (err) {
    console.error('/api/pipeline/project-codes:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// Paged activity sample for ID-pattern mining and WBS conformance scoring.
app.get('/api/pipeline/task-sample/:projId', async (req, res) => {
  try {
    const db = await getPool()
    const pid = parseInt(req.params.projId)
    const page = Math.max(0, parseInt(req.query.page || '0'))
    const size = Math.min(5000, Math.max(1, parseInt(req.query.size || '5000')))
    const result = await db.request().query(`
      SELECT t.task_id, t.task_code, t.task_name, t.task_type, t.wbs_id,
             w.wbs_short_name, w.wbs_name, w.parent_wbs_id
      FROM ${S}.TASK t
      LEFT JOIN ${S}.PROJWBS w ON w.wbs_id = t.wbs_id
      WHERE t.proj_id = ${pid}
      ORDER BY t.task_id
      OFFSET ${page * size} ROWS FETCH NEXT ${size} ROWS ONLY
    `)
    res.json({ projId: pid, page, size, tasks: result.recordset })
  } catch (err) {
    console.error('/api/pipeline/task-sample:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// TASKACTV assignments for one project (calibration answer key: 2BL-UP1-6).
app.get('/api/pipeline/task-assignments/:projId', async (req, res) => {
  try {
    const db = await getPool()
    const pid = parseInt(req.params.projId)
    const prefix = String(req.query.typePrefix || '')
    const filter = prefix ? `AND at2.actv_code_type LIKE '${prefix.replace(/'/g, "''")}%'` : ''
    const result = await db.request().query(`
      SELECT t.task_id, t.task_code, t.task_name,
             at2.actv_code_type, ac.actv_code_name, ac.short_name
      FROM ${S}.TASKACTV ta
      JOIN ${S}.TASK t       ON t.task_id = ta.task_id
      JOIN ${S}.ACTVTYPE at2 ON at2.actv_code_type_id = ta.actv_code_type_id
      JOIN ${S}.ACTVCODE ac  ON ac.actv_code_id = ta.actv_code_id
      WHERE ta.proj_id = ${pid} ${filter}
      ORDER BY t.task_code, at2.actv_code_type
    `)
    res.json({ projId: pid, assignments: result.recordset })
  } catch (err) {
    console.error('/api/pipeline/task-assignments:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// Live GLOBAL activity code types + values (0z name validation, spec §6.5).
app.get('/api/pipeline/global-code-types', async (req, res) => {
  try {
    const db = await getPool()
    const result = await db.request().query(`
      SELECT at2.actv_code_type_id, at2.actv_code_type, at2.actv_short_len,
             ac.actv_code_id, ac.actv_code_name, ac.short_name
      FROM ${S}.ACTVTYPE at2
      LEFT JOIN ${S}.ACTVCODE ac ON ac.actv_code_type_id = at2.actv_code_type_id
      WHERE at2.proj_id IS NULL
      ORDER BY at2.actv_code_type, ac.actv_code_name
    `)
    res.json({ types: result.recordset })
  } catch (err) {
    console.error('/api/pipeline/global-code-types:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// XPMO-BL discipline intake registry. Review Before Injection is the safe default;
// this scanner is read-only and never invokes the blocked P6 assignment step.
const disciplineIntake = require('./disciplineIntake')
let intakeScanPromise = null
function runIntakeScan() {
  if (!intakeScanPromise) intakeScanPromise = disciplineIntake.scan().finally(() => { intakeScanPromise = null })
  return intakeScanPromise
}
app.get('/api/discipline-intake/status', (req,res) => {
  try { res.json(disciplineIntake.loadRegistry()) }
  catch { res.status(500).json({error:'Unable to read the discipline intake registry.'}) }
})
app.post('/api/discipline-intake/scan', async (req,res) => {
  try { res.json(await runIntakeScan()) }
  catch (err) { res.status(500).json({error:err.message}) }
})

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀 XPMO AI Bridge running on port ${PORT}`)
  console.log(`DB: ${DB.database} (schema ${S})`)
  console.log(`Endpoints: /health /api/portfolio /api/eps /api/eps-tree /api/projects /api/project/:id /api/scurve/:id /api/scurve-eps`)
  console.log(`Pipeline:  /api/pipeline/eps-projects /api/pipeline/project-codes/:projId /api/pipeline/task-sample/:projId /api/pipeline/task-assignments/:projId /api/pipeline/global-code-types\n`)
  setTimeout(() => runIntakeScan().catch(err => console.error('Discipline intake initial scan:',err.message)),10_000)
  setInterval(() => runIntakeScan().catch(err => console.error('Discipline intake scheduled scan:',err.message)),5*60*1000).unref()
})

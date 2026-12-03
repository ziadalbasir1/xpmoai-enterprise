/**
 * XPMO AI — Computed Risk Intelligence
 * Uses XPMO risk conditions + DCMA 14-point + 4-tier project status
 * Every snapshot generates at least one entry.
 */
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, snapshotScope } from '@/lib/sessionUser'
import { getAllowedProjects } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export const runtime = 'nodejs'

// group=approved,uploaded → SQL clause for the upload workspace groups
function groupClauseFor(groupParam: string | null, legacyClause: string): { clause: string; explicit: boolean } {
  if (groupParam === null) return { clause: legacyClause, explicit: false }
  const g = groupParam.split(',').map(x => x.trim()).filter(Boolean)
  const wantA = g.includes('approved')
  const wantU = g.includes('uploaded')
  if (wantA && wantU) return { clause: '1=1', explicit: true }
  if (wantU) return { clause: "(approval_status IS NULL OR approval_status != 'approved')", explicit: true }
  if (wantA) return { clause: "approval_status = 'approved'", explicit: true }
  return { clause: '1=0', explicit: true }
}

async function bridgeFetch(path: string) {
  try {
    const bridge = getBridgeConfig()
    const r = await fetch(`${bridge.url}${path}`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(10_000),
    })
    return r.ok ? await r.json() : null
  } catch { return null }
}

function risk(snapshotId: any, projectName: string, projectId: any,
  name: string, detail: string, prob: number, iBand: number,
  category: string, source = 'upload', status = 'Computed') {
  const pBand = prob < 0.2 ? 1 : prob < 0.4 ? 2 : prob < 0.6 ? 3 : prob < 0.8 ? 4 : 5
  const score = pBand * iBand
  return {
    snapshotId, projectName, projectId, source, name, detail,
    probability: prob, pBand, iBand, score, category,
    rag: score >= 15 ? 'red' : score >= 6 ? 'amber' : 'green', status,
  }
}

// ── 4-tier project status (XPMO standard formula) ─────────────────────────
function projectStatus(ac: number, cpi: number): string {
  if (ac === 0)       return 'Not Started'
  if (cpi < 0.9)      return 'At Risk'
  if (cpi < 1.0)      return 'Needs Attention'
  return 'On Track'
}

// ── Map insight flags from xerParser ─────────────────────────────────────
function flagToRisk(flag: string, sid: any, pName: string, pId: any) {
  const f = flag.toLowerCase()
  let prob = 0.60, iBand = 3, cat = 'Schedule'
  if      (f.includes('negative float'))              { prob = 0.90; iBand = 5; cat = 'Critical Path' }
  else if (f.includes('must finish date'))            { prob = 0.85; iBand = 4; cat = 'Delay' }
  else if (f.includes('recovery plan'))               { prob = 0.80; iBand = 4; cat = 'Schedule' }
  else if (f.includes('cost overrun'))                { prob = 0.80; iBand = 4; cat = 'Cost' }
  else if (f.includes('cascades'))                    { prob = 0.65; iBand = 4; cat = 'Critical Path' }
  else if (f.includes('spi'))                         { prob = 0.65; iBand = 3; cat = 'Schedule' }
  else if (f.includes('cpi'))                         { prob = 0.65; iBand = 3; cat = 'Cost' }
  else if (f.includes('missing logic'))               { prob = 0.70; iBand = 2; cat = 'Schedule Quality' }
  else if (f.includes('hard constraint'))             { prob = 0.60; iBand = 2; cat = 'Schedule Quality' }
  else if (f.includes('exceed 44') || f.includes('working days')) { prob = 0.45; iBand = 2; cat = 'Schedule Quality' }
  else if (f.includes('placeholder') || f.includes('proxy'))      { prob = 0.90; iBand = 3; cat = 'Data Quality' }
  else if (f.includes('no resources'))                             { prob = 0.85; iBand = 3; cat = 'Data Quality' }
  return risk(sid, pName, pId, flag.length > 120 ? flag.slice(0,117)+'…' : flag, '', prob, iBand, cat)
}

// ── Core risk engine — runs for EVERY snapshot ───────────────────────────
function deriveRisks(s: any): any[] {
  const r: any[] = []
  const sid = s.id
  const pName = s.project_name || s.project_id || `#${sid}`
  const pId   = s.project_id
  const src   = s.source || 'upload'

  const bac  = Number(s.bac)  || 0
  const bcwp = Number(s.bcwp) || 0
  const bcws = Number(s.bcws) || 0
  const ac   = Number(s.ac)   || 0
  const eac  = Number(s.eac)  || bac
  const cpi  = Number(s.cpi)  || 0
  const spi  = Number(s.spi)  || 0
  const dcma = Number(s.dcma_score) || 0
  const delay = Number(s.delay_days) || 0
  const ds   = s.delay_status || ''
  const isBaseline = Boolean(s.is_baseline)
  const hasRes  = Boolean(s.has_resources)
  const hasCosts = Boolean(s.has_costs)
  const costPat = s.cost_pattern || ''

  // ── Derived metrics ────────────────────────────────────────────────────
  // CV = BCWP - AC   (positive = under budget, negative = over)
  const cv = bcwp - ac
  // SV = BCWP - BCWS (positive = ahead, negative = behind)
  const sv = bcwp - bcws
  // Budget utilisation %
  const budgetUtil = bac > 0 ? (ac / bac) * 100 : 0
  // BEI approximation: if we have BCWP and BAC, BEI = actual % / planned %
  // (activities executed on time vs planned). Approximated from SPI when no baseline compare.
  const bei = (spi > 0 && cpi > 0) ? (spi * cpi) : 0

  // Project status (4-tier old formula)
  const status = projectStatus(ac, cpi)

  // ── 1. Project Status ─────────────────────────────────────────────────
  // Always emit one status entry per project (even On Track = visible green dot)
  if (status === 'At Risk')
    r.push(risk(sid, pName, pId, `Status: At Risk — CPI ${cpi.toFixed(3)}`,
      `Cost Performance Index below 0.9. Immediate corrective action required.`, 0.80, 4, 'EVM', src))
  else if (status === 'Needs Attention')
    r.push(risk(sid, pName, pId, `Status: Needs Attention — CPI ${cpi.toFixed(3)}`,
      `Cost performance slightly below budget. Monitor closely.`, 0.55, 3, 'EVM', src))
  else if (status === 'Not Started')
    r.push(risk(sid, pName, pId, `Status: Not Started — No Actual Cost`,
      `No actual cost recorded. Verify project has commenced or update start date.`, 0.60, 2, 'EVM', src))
  else
    r.push(risk(sid, pName, pId, `Status: On Track — CPI ${cpi > 0 ? cpi.toFixed(3) : 'N/A'}`,
      `Cost performance within acceptable range.`, 0.10, 1, 'EVM', src))

  // ── 2. Cost Variance ─────────────────────────────────────────────────
  if (ac > 0 && cv < 0) {
    const cvPct = bac > 0 ? Math.abs(cv / bac) * 100 : 0
    r.push(risk(sid, pName, pId,
      `Cost Variance: ${cvPct.toFixed(1)}% under earned value`,
      `CV = BCWP − AC = negative. Spending more than work accomplished.`,
      cvPct > 15 ? 0.80 : cvPct > 5 ? 0.65 : 0.50, cvPct > 15 ? 4 : 3, 'Cost', src))
  }

  // ── 3. Schedule Variance ──────────────────────────────────────────────
  if (bcws > 0 && sv < 0) {
    const svPct = bac > 0 ? Math.abs(sv / bac) * 100 : 0
    r.push(risk(sid, pName, pId,
      `Schedule Variance: ${svPct.toFixed(1)}% behind plan`,
      `SV = BCWP − BCWS = negative. Earned value below planned value.`,
      svPct > 15 ? 0.80 : svPct > 5 ? 0.65 : 0.50, svPct > 15 ? 4 : 3, 'Schedule', src))
  }

  // ── 4. SPI thresholds ────────────────────────────────────────────────
  if (spi > 0 && spi < 0.75)
    r.push(risk(sid, pName, pId, `Severe Schedule Slippage — SPI ${spi.toFixed(3)}`,
      'Significantly behind planned value. Recovery plan required.', 0.80, 4, 'Schedule', src))
  else if (spi > 0 && spi < 0.90)
    r.push(risk(sid, pName, pId, `Schedule Underperformance — SPI ${spi.toFixed(3)}`,
      'Behind planned value. Intervention needed.', 0.60, 3, 'Schedule', src))

  // ── 5. Budget Utilisation ────────────────────────────────────────────
  if (budgetUtil > 100)
    r.push(risk(sid, pName, pId,
      `Budget Exceeded — ${budgetUtil.toFixed(1)}% utilisation`,
      'Actual costs exceed Budget at Completion.', 0.90, 5, 'Cost', src))
  else if (budgetUtil > 91)
    r.push(risk(sid, pName, pId,
      `Budget Nearly Exhausted — ${budgetUtil.toFixed(1)}% utilisation`,
      'Approaching budget limit with work remaining.', 0.70, 4, 'Cost', src))
  else if (budgetUtil > 60 && eac > bac)
    r.push(risk(sid, pName, pId,
      `EAC Trending Over Budget — ${budgetUtil.toFixed(1)}% spent`,
      `Forecast final cost exceeds BAC.`, 0.65, 3, 'Cost', src))

  // ── 6. EAC vs BAC ────────────────────────────────────────────────────
  if (eac > bac && bac > 0) {
    const overpct = ((eac / bac) - 1) * 100
    r.push(risk(sid, pName, pId,
      `EAC Exceeds BAC by ${overpct.toFixed(1)}%`,
      `Forecast at Completion: ${eac.toLocaleString()}. Budget: ${bac.toLocaleString()}.`,
      overpct > 20 ? 0.85 : 0.70, overpct > 20 ? 4 : 3, 'Cost', src))
  }

  // ── 7. BEI — Baseline Execution Index ────────────────────────────────
  // BEI = bcwp / planned_to_date. If BEI < 1 → behind schedule plan
  if (bei > 0 && bei < 0.80)
    r.push(risk(sid, pName, pId,
      `BEI: ${bei.toFixed(3)} — Baseline execution significantly behind`,
      `Baseline Execution Index < 0.80. Combined schedule and cost performance critically low.`,
      0.80, 4, 'BEI', src))
  else if (bei > 0 && bei < 0.95)
    r.push(risk(sid, pName, pId,
      `BEI: ${bei.toFixed(3)} — Execution below baseline plan`,
      `Combined SPI × CPI indicates execution behind baseline expectations.`,
      0.60, 3, 'BEI', src))

  // ── 8. Delay ─────────────────────────────────────────────────────────
  if (delay > 90 || ds === 'delayed')
    r.push(risk(sid, pName, pId,
      delay > 0 ? `${delay} days beyond Must Finish Date` : 'Project delayed',
      'Contractual breach risk. Client and PMO Director notification may be required.',
      0.80, 4, 'Delay', src))
  else if (delay > 30 || ds === 'at-risk')
    r.push(risk(sid, pName, pId,
      delay > 0 ? `${delay} days behind planned finish` : 'Schedule at risk',
      'Approaching delay threshold.', 0.55, 3, 'Delay', src))

  // ── 9. DCMA thresholds ───────────────────────────────────────────────
  if (dcma > 0 && dcma < 50)
    r.push(risk(sid, pName, pId, `DCMA Critical — ${dcma}/100`,
      'Multiple checks failing. Schedule cannot be relied upon for control or forecasting.',
      0.85, 4, 'Schedule Quality', src))
  else if (dcma > 0 && dcma < 65)
    r.push(risk(sid, pName, pId, `DCMA Poor — ${dcma}/100`,
      'Several checks failing. Address before using as control baseline.',
      0.70, 3, 'Schedule Quality', src))
  else if (dcma > 0 && dcma < 80)
    r.push(risk(sid, pName, pId, `DCMA Marginal — ${dcma}/100`,
      'Some checks failing. Review and correct for next progress update.',
      0.55, 2, 'Schedule Quality', src))
  else if (dcma === 0)
    r.push(risk(sid, pName, pId, `DCMA Not Computed`,
      'Run Recalculate DCMA to assess schedule quality.',
      0.50, 2, 'Schedule Quality', src))

  // ── 10. Data quality ────────────────────────────────────────────────
  if (!hasRes && bac === 0)
    r.push(risk(sid, pName, pId, 'No Resources Loaded — EVM not possible',
      'No resource or cost loading. Cannot track earned value or cost performance.',
      0.95, 3, 'Data Quality', src))
  else if (!hasCosts)
    r.push(risk(sid, pName, pId, 'No Cost Data',
      'Schedule loaded without costs. Financial control not possible.',
      0.90, 3, 'Data Quality', src))

  if (costPat === 'placeholder')
    r.push(risk(sid, pName, pId, 'Cost Rates are Placeholders ($1/unit)',
      'BAC represents labour hours, not actual cost. Financial reporting will be misleading.',
      0.90, 3, 'Data Quality', src))

  // ── 11. Baseline-specific ───────────────────────────────────────────
  if (isBaseline && !hasRes)
    r.push(risk(sid, pName, pId, 'Baseline — No Resource Loading',
      'Baseline approved without resources. EVM tracking will not be possible during execution.',
      0.85, 4, 'Data Quality', src))

  return r
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    const scope = snapshotScope(user)
    let allowedEps: string[] | null = null
    try {
      const [er]: any = await db.execute('SELECT eps_id FROM user_eps_access WHERE user_id = ?', [user.id])
      const epsList = (er || []).map((r: any) => String(r.eps_id))
      allowedEps = user.role === 'admin' ? (epsList.length ? epsList : null) : epsList
    } catch { allowedEps = user.role === 'admin' ? null : [] }

    const { searchParams } = new URL(req.url)
    const snapshotId = searchParams.get('snapshot')
    const grp = groupClauseFor(searchParams.get('group'), '1=1')
    const epsParamRaw = searchParams.get('eps')
    const requestedEps = epsParamRaw !== null
      ? epsParamRaw.split(',').map(x => x.trim()).filter(Boolean)
      : null
    const effEps: string[] | null = requestedEps === null
      ? allowedEps
      : (allowedEps === null ? requestedEps : requestedEps.filter(e => allowedEps!.includes(String(e))))

    // All snapshots — no approval filter
    const [snapRows]: any = snapshotId
      ? await db.execute(`SELECT * FROM portfolio_snapshots WHERE id = ?${scope.clause}`, [snapshotId, ...scope.params])
      : await db.execute(`SELECT * FROM portfolio_snapshots WHERE ${grp.clause}${scope.clause} ORDER BY created_at DESC`, scope.params)

    const snaps: any[] = snapRows || []
    const allRisks: any[] = []

    if (snaps.length > 0) {
      const snapIds = snaps.map((s: any) => s.id)
      const ph = snapIds.map(() => '?').join(',')
      const snapMap: Record<number, any> = {}
      snaps.forEach((s: any) => { snapMap[s.id] = s })

      // Layer 1: Snapshot-row derived (always generates entries)
      snaps.forEach((s: any) => allRisks.push(...deriveRisks(s)))

      // Layer 2: insight flags from xerParser
      const [insRows]: any = await db.execute(
        `SELECT snapshot_id, risk_flags, quality_flags
         FROM snapshot_insights WHERE snapshot_id IN (${ph})`, snapIds
      ).catch(() => [[]])

      ;(insRows || []).forEach((ins: any) => {
        const s = snapMap[ins.snapshot_id]
        const pName = s?.project_name || s?.project_id || `#${ins.snapshot_id}`
        let rf: string[] = [], qf: string[] = []
        try { rf = JSON.parse(ins.risk_flags   || '[]') } catch {}
        try { qf = JSON.parse(ins.quality_flags || '[]') } catch {}
        ;[...rf, ...qf].forEach(flag => {
          if (!flag.trim()) return
          const dup = allRisks.some(r =>
            r.snapshotId === ins.snapshot_id && r.name.slice(0,40) === flag.slice(0,40))
          if (!dup) allRisks.push(flagToRisk(flag, ins.snapshot_id, pName, s?.project_id))
        })
      })

      // Layer 3: Failing DCMA checks (DCMA 14-point — old conditions)
      const [dcmaRows]: any = await db.execute(
        `SELECT snapshot_id, check_id, check_name, count_val, pct_val, threshold_pct, pass_fail, description
         FROM snapshot_dcma WHERE snapshot_id IN (${ph}) AND pass_fail = 0`, snapIds
      ).catch(() => [[]])

      ;(dcmaRows || []).forEach((d: any) => {
        const s    = snapMap[d.snapshot_id]
        const pName = s?.project_name || s?.project_id || `#${d.snapshot_id}`
        const pct  = Number(d.pct_val)
        // Check 3: High lags > 15 days threshold (old condition)
        // Check 9: Invalid dates = actual in future (old condition)
        const dup = allRisks.some(r =>
          r.snapshotId === d.snapshot_id &&
          r.name.toLowerCase().includes(d.check_name.toLowerCase()))
        if (!dup) {
          const prob  = pct > 20 ? 0.80 : pct > 10 ? 0.65 : pct > 5 ? 0.50 : 0.35
          const iBand = pct > 20 ? 3 : pct > 5 ? 2 : 1
          allRisks.push(risk(d.snapshot_id, pName, s?.project_id,
            `DCMA #${d.check_id} ${d.check_name} — ${pct.toFixed(1)}% failing`,
            d.description || '',
            prob, iBand, 'DCMA', 'upload', 'DCMA'))
        }
      })

      // Layer 4: Activity detail
      const [actRows]: any = await db.execute(
        `SELECT snapshot_id,
                SUM(CASE WHEN total_float_hrs < 0  THEN 1 ELSE 0 END) AS neg,
                SUM(CASE WHEN total_float_hrs >= 0 AND total_float_hrs <= 40 THEN 1 ELSE 0 END) AS near,
                COUNT(*) AS total
         FROM snapshot_activities
         WHERE snapshot_id IN (${ph}) AND status != 'TK_Complete'
         GROUP BY snapshot_id`, snapIds
      ).catch(() => [[]])

      ;(actRows || []).forEach((a: any) => {
        const s = snapMap[a.snapshot_id]
        const pName = s?.project_name || s?.project_id || `#${a.snapshot_id}`
        const neg = Number(a.neg), near = Number(a.near)
        if (neg > 0 && !allRisks.some(r =>
          r.snapshotId === a.snapshot_id && r.name.toLowerCase().includes('negative float')))
          allRisks.push(risk(a.snapshot_id, pName, s?.project_id,
            `${neg} activities with negative float`,
            'Cannot finish on time without intervention.',
            Math.min(0.9, 0.5 + neg/100), neg > 10 ? 5 : 4, 'Critical Path'))

        if (near > 5 && !allRisks.some(r =>
          r.snapshotId === a.snapshot_id && r.name.toLowerCase().includes('near-critical')))
          allRisks.push(risk(a.snapshot_id, pName, s?.project_id,
            `${near} near-critical activities (≤5d float)`,
            'Any delay pushes onto critical path.', 0.55, 3, 'Critical Path'))
      })
    }

    // Layer 5: Live bridge
    if (!snapshotId) {
      let liveList: any[] = []
      if (effEps === null) {
        const liveData = await bridgeFetch('/api/projects?prefix=ZAP')
        liveList = liveData?.projects || []
      } else if (effEps.length > 0) {
        // Fetch exactly the selected/allowed EPS groups (not limited to ZAP prefix)
        try { liveList = (await getAllowedProjects(effEps)).projects as any[] } catch { liveList = [] }
      }
      for (const lp of liveList) {
        if (snaps.some((s: any) => s.project_id === lp.projectId)) continue
        const synth = {
          id: `live-${lp.projectId}`, source: 'live',
          project_name: lp.projectTitle || lp.projectName,
          project_id: lp.projectId,
          bac: Number(lp.bac)||0, bcwp: Number(lp.bcwp)||0,
          bcws: Number(lp.bcwp)||0, ac: Number(lp.ac)||0, eac: Number(lp.eac)||0,
          cpi: Number(lp.cpi)||0, spi: Number(lp.spi)||0,
          dcma_score: 0, delay_days: Number(lp.delayDays)||0,
          delay_status: lp.delayStatus || '',
          is_baseline: false, has_resources: Number(lp.bac) > 0,
          has_costs: Number(lp.bac) > 0, cost_pattern: '',
        }
        allRisks.push(...deriveRisks(synth))
        const critPct = (Number(lp.criticalCount)/Math.max(Number(lp.activityCount),1))*100
        if (critPct > 25)
          allRisks.push(risk(`live-${lp.projectId}`,
            lp.projectTitle || lp.projectName, lp.projectId,
            `${critPct.toFixed(0)}% critical activities`, `${lp.criticalCount} critical.`,
            0.65, 3, 'Critical Path', 'live'))
      }
    }

    allRisks.sort((a, b) => b.score - a.score)

    const heatmap: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0))
    allRisks.forEach(r => {
      heatmap[Math.max(0,Math.min(4,(r.pBand||1)-1))][Math.max(0,Math.min(4,(r.iBand||1)-1))]++
    })

    const high   = allRisks.filter(r => r.rag === 'red').length
    const medium = allRisks.filter(r => r.rag === 'amber').length
    const low    = allRisks.filter(r => r.rag === 'green').length

    const projMap: Record<string, any> = {}
    allRisks.forEach(r => {
      const k = String(r.snapshotId)
      if (!projMap[k]) projMap[k] = {
        snapshotId: r.snapshotId, projectName: r.projectName,
        source: r.source, total: 0, high: 0, medium: 0, low: 0
      }
      projMap[k].total++
      if (r.rag === 'red')   projMap[k].high++
      if (r.rag === 'amber') projMap[k].medium++
      if (r.rag === 'green') projMap[k].low++
    })

    return NextResponse.json({
      summary: {
        totalRisks: allRisks.length, high, medium, low,
        currency: snaps[0]?.currency || 'SAR',
        projectCount: Object.keys(projMap).length,
        source: 'computed',
      },
      heatmap,
      risks: allRisks.slice(0, 300),
      projects: Object.values(projMap).sort((a: any, b: any) => b.high - a.high),
    })

  } catch (err: unknown) {
    console.error('[Computed Risks]', err)
    return NextResponse.json({ risks: [], projects: [], heatmap: null,
      summary: { totalRisks: 0, high: 0, medium: 0, low: 0 } })
  }
}

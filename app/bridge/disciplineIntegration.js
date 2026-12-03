/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const sql = require('mssql')

const TYPE_NAME = '0zXPMO_DISC'
const SCOPE_ROOT_WBS_ID = 107037
const GENERAL_CODE = 'D-05-GEN'
const REPORTS_DIR = path.join(__dirname, '..', 'reports')
const DRY_RUN_PATH = path.join(REPORTS_DIR, 'XPMO-BL_Discipline_Dry_Run.json')
const BACKUP_PATH = path.join(REPORTS_DIR, 'XPMO-BL_TASKACTV_Pre_Injection_Backup.json')
const RESULT_PATH = path.join(REPORTS_DIR, 'XPMO-BL_Discipline_Injection_Result.json')
const ZA_ROOT_WBS_ID = 76982
const ZA_DRY_RUN_PATH = path.join(REPORTS_DIR, 'ZA1040-Copy_Discipline_Dry_Run.json')
const ZA_BACKUP_PATH = path.join(REPORTS_DIR, 'ZA1040-Copy_TASKACTV_Pre_Injection_Backup.json')

// Keep classifier and validation functions importable in offline tests. Actual
// bridge startup validates every required value before opening a connection.
const { config: DB } = require('./dbConfig').getP6DatabaseConfig({allowIncomplete:true})

const RULES = [
  ['D-10-SUR', ['survey', 'geotechnical', 'soil investigation', 'topographic', 'setting out']],
  ['D-15-CIV', ['earthwork*', 'earth work*', 'roadwork*', 'road work*', 'paving', 'grading', 'excavat*', 'site civil']],
  ['D-20-STR', ['structural steel', 'reinforced concrete', 'foundation*', 'rebar', 'formwork', 'concrete structure']],
  ['D-25-ARC', ['architectural', 'fit-out', 'fit out', 'facade', 'façade', 'partition*', 'ceiling*', 'door*', 'window*', 'floor finish*']],
  ['D-30-MEC', ['hvac', 'chiller', 'ductwork', 'ventilation', 'air conditioning', 'mechanical equipment']],
  ['D-35-WAT', ['stormwater', 'storm water', 'sewerage', 'sewage', 'drainage', 'plumbing', 'water supply', 'wet utilit*']],
  ['D-40-FIR', ['firefighting', 'fire fighting', 'fire protection', 'sprinkler', 'fire suppression']],
  ['D-45-ELE', ['electrical', 'switchgear*', 'transformer*', 'power cable*', 'cabling', 'lighting system*']],
  ['D-50-ICT', ['instrumentation', 'telecom*', 'scada', 'building management system', 'bms', 'elv', 'fire alarm', 'security system*']],
  ['D-55-PRO', ['process equipment', 'process system', 'industrial process']],
  ['D-60-UTL', ['dry utilit*', 'utility diversion*', 'gas network', 'fuel system', 'external service*']],
  ['D-65-LSC', ['landscape', 'softscape', 'hardscape', 'planting', 'irrigation system']],
  ['D-70-ENV', ['environmental', 'environment permit', 'environment monitoring']],
  ['D-75-HSE', ['health and safety', 'hse', 'scaffold*', 'temporary works', 'site safety']],
  ['D-80-QAQ', ['quality assurance', 'quality control', 'qa/qc', 'ncr', 'inspection test plan']],
  ['D-85-COM', ['commercial', 'contract admin*', 'claim*', 'variation order*', 'cost control']],
  ['D-90-INT', ['third party', 'authority approval', 'interface management', 'utility provider']],
  ['D-05-GEN', ['mobilization', 'mobilisation', 'project management', 'preliminaries', 'project milestone', 'notice to proceed']],
]

function normalize(value) { return ` ${String(value || '').toLowerCase().replace(/[_/.-]+/g, ' ').replace(/\\s+/g, ' ')} ` }
function termMatches(text, term) {
  if (term.endsWith('*')) {
    const stem = normalize(term.slice(0,-1)).trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    return new RegExp(`(?:^|\\s)${stem}\\w*(?:$|\\s)`).test(text)
  }
  return text.includes(normalize(term))
}
function classify(activity, dictionaryByCode) {
  if (activity.existingDisciplines.length === 1) {
    return { code: activity.existingDisciplines[0].shortName, confidence: 100, level: 'Existing', evidence: 'Existing P6 TASKACTV assignment', alternative: '', reviewReason: '', status: 'Existing' }
  }
  if (activity.existingDisciplines.length > 1) throw new Error(`Multiple existing discipline assignments on task ${activity.taskId}`)
  const sources = [
    ['Existing activity codes', activity.otherCodes],
    ['WBS hierarchy', activity.wbsPath],
    ['Activity ID and name', `${activity.activityId} ${activity.activityName}`],
  ]
  const hits = new Map()
  for (const [source, raw] of sources) {
    const text = normalize(raw)
    for (const [code, terms] of RULES) {
      const matched = terms.filter(term => termMatches(text,term))
      if (matched.length) {
        const hit = hits.get(code) || { sources: [], terms: [] }
        hit.sources.push(source); hit.terms.push(...matched); hits.set(code, hit)
      }
    }
  }
  if (hits.size === 1) {
    const [code, hit] = [...hits.entries()][0]
    if (!dictionaryByCode.has(code)) throw new Error(`Classifier target is absent from P6 dictionary: ${code}`)
    const confidence = hit.sources.includes('Existing activity codes') ? 98 : hit.sources.includes('WBS hierarchy') ? 95 : 92
    return { code, confidence, level: 'High', evidence: `${[...new Set(hit.sources)].join(' + ')}: ${[...new Set(hit.terms)].join(', ')}`, alternative: '', reviewReason: '', status: 'Proposed — High Confidence' }
  }
  const alternatives = [...hits.keys()].filter(code => code !== GENERAL_CODE)
  return {
    code: '', confidence: hits.size ? 45 : 10, level: hits.size ? 'Low' : 'Unclassified',
    evidence: hits.size ? `Conflicting evidence: ${[...hits.entries()].map(([code, h]) => `${code} (${[...new Set(h.terms)].join(', ')})`).join('; ')}` : 'No unambiguous specialist evidence in existing codes, WBS hierarchy, activity ID, or activity name',
    alternative: alternatives.join(', '), reviewReason: hits.size ? 'Conflicting discipline evidence' : 'Insufficient discipline evidence',
    status: 'Review Required — Do Not Inject',
  }
}

async function dictionary(pool, request = pool.request()) {
  const result = await request.query(`SELECT at2.actv_code_type_id,at2.actv_code_type,at2.proj_id AS type_proj_id,ac.actv_code_id,ac.short_name,ac.actv_code_name FROM dbo.ACTVTYPE at2 JOIN dbo.ACTVCODE ac ON ac.actv_code_type_id=at2.actv_code_type_id WHERE at2.actv_code_type='${TYPE_NAME}' ORDER BY ac.short_name`)
  return result.recordset
}
async function scope(pool, request = pool.request(), rootWbsId = SCOPE_ROOT_WBS_ID) {
  const result = await request.query(`
    WITH EPS_Sub AS (
      SELECT w.wbs_id,w.parent_wbs_id,w.wbs_short_name,w.wbs_name,CAST(w.wbs_name AS nvarchar(max)) AS eps_path
      FROM dbo.PROJWBS w WHERE w.wbs_id=${Number(rootWbsId)}
      UNION ALL
      SELECT c.wbs_id,c.parent_wbs_id,c.wbs_short_name,c.wbs_name,CAST(p.eps_path+' > '+c.wbs_name AS nvarchar(max))
      FROM dbo.PROJWBS c JOIN EPS_Sub p ON c.parent_wbs_id=p.wbs_id
      WHERE NOT EXISTS (SELECT 1 FROM dbo.PROJECT px WHERE px.proj_id=c.proj_id AND px.project_flag='Y')
    )
    SELECT p.proj_id,p.proj_short_name,p.update_date AS last_update_date,r.wbs_name AS project_name,r.wbs_id AS root_wbs_id,
           r.parent_wbs_id,e.wbs_short_name AS parent_eps_code,e.wbs_name AS parent_eps_name,e.eps_path
    FROM dbo.PROJECT p JOIN dbo.PROJWBS r ON r.proj_id=p.proj_id AND r.proj_node_flag='Y'
    JOIN EPS_Sub e ON e.wbs_id=r.parent_wbs_id
    WHERE p.project_flag='Y' ORDER BY p.proj_id OPTION (MAXRECURSION 0)
  `)
  return result.recordset
}

async function epsScopeAudit(pool) {
  const rootWbsId = 76982
  const projects = await scope(pool, pool.request(), rootWbsId)
  const ids = projects.map(project => Number(project.proj_id))
  if (!ids.length) return { rootWbsId, epsNodes: [], projects: [], totals: {} }
  const idList = ids.join(',')
  const [epsNodes, counts] = await Promise.all([
    pool.request().query(`
      WITH Nodes AS (
        SELECT w.wbs_id,w.parent_wbs_id,w.wbs_short_name,w.wbs_name,
               CAST(w.wbs_short_name AS nvarchar(max)) AS eps_path
        FROM dbo.PROJWBS w WHERE w.wbs_id=${rootWbsId}
        UNION ALL
        SELECT c.wbs_id,c.parent_wbs_id,c.wbs_short_name,c.wbs_name,
               CAST(n.eps_path+' > '+c.wbs_short_name AS nvarchar(max))
        FROM dbo.PROJWBS c JOIN Nodes n ON c.parent_wbs_id=n.wbs_id
        WHERE NOT EXISTS (SELECT 1 FROM dbo.PROJECT p WHERE p.proj_id=c.proj_id AND p.project_flag='Y')
      )
      SELECT wbs_id,parent_wbs_id,wbs_short_name,wbs_name,eps_path FROM Nodes OPTION (MAXRECURSION 0)
    `),
    pool.request().query(`
      WITH Disc AS (
        SELECT ta.proj_id,ta.task_id,COUNT(*) AS assignments
        FROM dbo.TASKACTV ta JOIN dbo.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
        WHERE ta.proj_id IN (${idList}) AND at2.actv_code_type='${TYPE_NAME}' GROUP BY ta.proj_id,ta.task_id
      )
      SELECT p.proj_id,p.last_recalc_date AS data_date,p.update_date AS last_update_date,
             COUNT(t.task_id) AS activity_count,
             SUM(CASE WHEN t.task_id IS NOT NULL AND ISNULL(d.assignments,0)=0 THEN 1 ELSE 0 END) AS missing_count,
             SUM(CASE WHEN d.assignments=1 THEN 1 ELSE 0 END) AS exactly_one_count,
             SUM(CASE WHEN d.assignments>1 THEN 1 ELSE 0 END) AS multiple_count
      FROM dbo.PROJECT p
      LEFT JOIN dbo.TASK t ON t.proj_id=p.proj_id AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
      LEFT JOIN Disc d ON d.task_id=t.task_id
      WHERE p.proj_id IN (${idList})
      GROUP BY p.proj_id,p.last_recalc_date,p.update_date ORDER BY p.proj_id
    `),
  ])
  const countByProject = new Map(counts.recordset.map(row => [Number(row.proj_id), row]))
  const rows = projects.map(project => ({ ...project, ...countByProject.get(Number(project.proj_id)) }))
  return {
    rootWbsId,
    epsNodes: epsNodes.recordset,
    projects: rows,
    totals: rows.reduce((total,row) => ({
      projects: total.projects+1,
      populatedProjects: total.populatedProjects+(Number(row.activity_count)>0?1:0),
      emptyProjects: total.emptyProjects+(Number(row.activity_count)===0?1:0),
      activities: total.activities+Number(row.activity_count||0),
      existingAssignments: total.existingAssignments+Number(row.exactly_one_count||0),
      missingAssignments: total.missingAssignments+Number(row.missing_count||0),
      multipleAssignments: total.multipleAssignments+Number(row.multiple_count||0),
    }), { projects:0,populatedProjects:0,emptyProjects:0,activities:0,existingAssignments:0,missingAssignments:0,multipleAssignments:0 }),
  }
}
async function activities(pool, projects, request = pool.request()) {
  const ids = projects.map(p => Number(p.proj_id)).join(',')
  const result = await request.query(`
    WITH WbsPath AS (
      SELECT w.wbs_id,w.proj_id,w.parent_wbs_id,CAST(w.wbs_name AS nvarchar(max)) AS wbs_path
      FROM dbo.PROJWBS w
      WHERE w.proj_id IN (${ids}) AND NOT EXISTS (SELECT 1 FROM dbo.PROJWBS p WHERE p.wbs_id=w.parent_wbs_id AND p.proj_id=w.proj_id)
      UNION ALL
      SELECT c.wbs_id,c.proj_id,c.parent_wbs_id,CAST(p.wbs_path+' > '+c.wbs_name AS nvarchar(max))
      FROM dbo.PROJWBS c JOIN WbsPath p ON c.parent_wbs_id=p.wbs_id AND c.proj_id=p.proj_id
    )
    SELECT t.proj_id,t.task_id,t.task_code,t.task_name,t.wbs_id,wp.wbs_path,
      STUFF((SELECT ' | '+atx.actv_code_type+':'+acx.short_name+':'+acx.actv_code_name
             FROM dbo.TASKACTV tax JOIN dbo.ACTVTYPE atx ON atx.actv_code_type_id=tax.actv_code_type_id
             JOIN dbo.ACTVCODE acx ON acx.actv_code_id=tax.actv_code_id
             WHERE tax.task_id=t.task_id AND atx.actv_code_type<>'${TYPE_NAME}' FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,3,'') AS other_codes
    FROM dbo.TASK t LEFT JOIN WbsPath wp ON wp.wbs_id=t.wbs_id
    WHERE t.proj_id IN (${ids}) AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
    ORDER BY t.proj_id,t.task_id OPTION (MAXRECURSION 0)
  `)
  const disc = await request.query(`
    SELECT ta.proj_id,ta.task_id,ac.actv_code_id,ac.short_name,ac.actv_code_name
    FROM dbo.TASKACTV ta JOIN dbo.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
    JOIN dbo.ACTVCODE ac ON ac.actv_code_id=ta.actv_code_id
    WHERE ta.proj_id IN (${ids}) AND at2.actv_code_type='${TYPE_NAME}' ORDER BY ta.task_id
  `)
  const byTask = new Map()
  for (const row of disc.recordset) {
    const list = byTask.get(row.task_id) || []
    list.push({ codeId: row.actv_code_id, shortName: row.short_name, name: row.actv_code_name })
    byTask.set(row.task_id, list)
  }
  return result.recordset.map(row => ({
    projectId: row.proj_id, taskId: row.task_id, activityId: row.task_code,
    activityName: row.task_name, wbsId: row.wbs_id, wbsPath: row.wbs_path || '',
    otherCodes: row.other_codes || '', existingDisciplines: byTask.get(row.task_id) || [],
  }))
}
async function allTaskActv(pool, projects, request = pool.request()) {
  const ids = projects.map(p => Number(p.proj_id)).join(',')
  const result = await request.query(`SELECT task_id,actv_code_type_id,actv_code_id,proj_id,update_date,update_user,create_date,create_user,delete_session_id,delete_date FROM dbo.TASKACTV WHERE proj_id IN (${ids}) ORDER BY proj_id,task_id,actv_code_type_id`)
  return result.recordset
}
async function schemaFields(pool) {
  const result=await pool.request().query(`SELECT TABLE_NAME,COLUMN_NAME,DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='dbo' AND TABLE_NAME IN ('TASK','TASKRSRC','PROJECT','PROJWBS') AND (COLUMN_NAME LIKE '%cost%' OR COLUMN_NAME LIKE '%expense%' OR COLUMN_NAME LIKE '%date%' OR COLUMN_NAME LIKE '%float%' OR COLUMN_NAME LIKE '%complete%') ORDER BY TABLE_NAME,ORDINAL_POSITION`)
  return result.recordset
}

async function projectSearch(pool) {
  const result = await pool.request().query(`
    SELECT p.proj_id, p.proj_short_name, root.wbs_name AS project_name,
           root.wbs_id AS root_wbs_id, root.parent_wbs_id
    FROM dbo.PROJECT p
    JOIN dbo.PROJWBS root ON root.proj_id=p.proj_id AND root.proj_node_flag='Y'
    WHERE LOWER(LTRIM(RTRIM(ISNULL(p.proj_short_name,''))))='za1040-copy'
       OR LOWER(LTRIM(RTRIM(ISNULL(root.wbs_name,''))))='za1040-copy'
       OR p.proj_short_name LIKE '%ZA1040%' OR root.wbs_name LIKE '%ZA1040%'
       OR p.proj_short_name LIKE '%Copy%' OR root.wbs_name LIKE '%Copy%'
    ORDER BY p.proj_id
  `)
  return result.recordset
}

async function projectAudit(pool) {
  const projectId = 5174
  const [project, dictionary, counts] = await Promise.all([
    pool.request().input('projectId', sql.Int, projectId).query(`
      WITH Parents AS (
        SELECT w.wbs_id,w.parent_wbs_id,w.wbs_short_name,w.wbs_name,0 AS depth
        FROM dbo.PROJWBS w WHERE w.wbs_id=(SELECT parent_wbs_id FROM dbo.PROJWBS WHERE proj_id=@projectId AND proj_node_flag='Y')
        UNION ALL
        SELECT p.wbs_id,p.parent_wbs_id,p.wbs_short_name,p.wbs_name,c.depth+1
        FROM dbo.PROJWBS p JOIN Parents c ON p.wbs_id=c.parent_wbs_id
      )
      SELECT p.proj_id,p.proj_short_name,r.wbs_name AS project_name,r.wbs_id AS root_wbs_id,r.parent_wbs_id,
             (SELECT STRING_AGG(CONCAT(wbs_short_name,': ',wbs_name),' > ') WITHIN GROUP (ORDER BY depth DESC) FROM Parents) AS eps_path
      FROM dbo.PROJECT p JOIN dbo.PROJWBS r ON r.proj_id=p.proj_id AND r.proj_node_flag='Y'
      WHERE p.proj_id=@projectId
    `),
    pool.request().query(`
      SELECT at2.actv_code_type_id,at2.actv_code_type,at2.proj_id AS type_proj_id,
             ac.actv_code_id,ac.short_name,ac.actv_code_name
      FROM dbo.ACTVTYPE at2 JOIN dbo.ACTVCODE ac ON ac.actv_code_type_id=at2.actv_code_type_id
      WHERE at2.actv_code_type='0zXPMO_DISC' ORDER BY ac.short_name
    `),
    pool.request().input('projectId', sql.Int, projectId).query(`
      WITH Disc AS (
        SELECT ta.task_id,COUNT(*) AS assignments
        FROM dbo.TASKACTV ta JOIN dbo.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id
        WHERE ta.proj_id=@projectId AND at2.actv_code_type='0zXPMO_DISC' GROUP BY ta.task_id
      )
      SELECT COUNT(*) AS activity_count,
             SUM(CASE WHEN ISNULL(d.assignments,0)=0 THEN 1 ELSE 0 END) AS missing_count,
             SUM(CASE WHEN d.assignments=1 THEN 1 ELSE 0 END) AS exactly_one_count,
             SUM(CASE WHEN d.assignments>1 THEN 1 ELSE 0 END) AS multiple_count
      FROM dbo.TASK t LEFT JOIN Disc d ON d.task_id=t.task_id
      WHERE t.proj_id=@projectId AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')
    `),
  ])
  return { project: project.recordset[0], dictionary: dictionary.recordset, counts: counts.recordset[0] }
}
function hash(value) { return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex') }

async function buildDryRun(pool) {
  const codes = await dictionary(pool)
  if (codes.length === 0 || codes.some(c => c.actv_code_type_id !== 2735 || c.type_proj_id !== null)) throw new Error('Authoritative global discipline dictionary validation failed')
  const dictionaryByCode = new Map(codes.map(code => [code.short_name, code]))
  const projects = await scope(pool)
  const expected = [5152,5186,5187,5336,5463,5466,5467,5469,5470]
  if (projects.map(p => p.proj_id).sort((a,b)=>a-b).join(',') !== expected.join(',')) throw new Error('XPMO-BL project scope differs from the proved project list')
  const rows = await activities(pool, projects)
  const projectById = new Map(projects.map(p => [p.proj_id,p]))
  const audit = rows.map(activity => {
    const classification = classify(activity, dictionaryByCode)
    const project = projectById.get(activity.projectId)
    return {
      eps: project.parent_eps_code || project.parent_eps_name,
      projectId: activity.projectId, projectShortName: project.proj_short_name,
      projectName: project.project_name, activityId: activity.activityId,
      activityName: activity.activityName, taskId: activity.taskId,
      wbsId: activity.wbsId, wbsPath: activity.wbsPath,
      existingDiscipline: activity.existingDisciplines.map(d => d.shortName).join(', '),
      assignedDiscipline: classification.status === 'Existing' ? '' : classification.code,
      finalDiscipline: classification.code, assignmentStatus: classification.status,
      confidence: classification.confidence, confidenceLevel: classification.level,
      evidence: classification.evidence, alternativeDiscipline: classification.alternative,
      reviewReason: classification.reviewReason, injectionResult: 'Dry run — not injected',
    }
  })
  const backupRows = await allTaskActv(pool, projects)
  const payload = { generatedAt: new Date().toISOString(), scopeRootWbsId: SCOPE_ROOT_WBS_ID, typeName: TYPE_NAME, typeId: 2735, projects, dictionary: codes, audit }
  payload.auditHash = hash(audit)
  fs.mkdirSync(REPORTS_DIR,{recursive:true})
  fs.writeFileSync(DRY_RUN_PATH,JSON.stringify(payload,null,2))
  fs.writeFileSync(BACKUP_PATH,JSON.stringify({generatedAt:payload.generatedAt,scopeRootWbsId:SCOPE_ROOT_WBS_ID,projects,rows:backupRows,rowsHash:hash(backupRows)},null,2))
  return { dryRunPath:DRY_RUN_PATH,backupPath:BACKUP_PATH,projects:projects.length,activities:audit.length,existing:audit.filter(r=>r.assignmentStatus==='Existing').length,highConfidence:audit.filter(r=>r.assignmentStatus==='Proposed — High Confidence').length,generalReview:audit.filter(r=>r.assignmentStatus==='General — Requires Owner Review').length,backupRows:backupRows.length,auditHash:payload.auditHash }
}

async function buildZaDryRun(pool) {
  const codes = await dictionary(pool)
  if (codes.length === 0 || codes.some(c => c.actv_code_type_id !== 2735 || c.type_proj_id !== null)) throw new Error('Authoritative global discipline dictionary validation failed')
  const dictionaryByCode = new Map(codes.map(code => [code.short_name, code]))
  const projects = await scope(pool, pool.request(), ZA_ROOT_WBS_ID)
  const expected = [5145,5153,5155,5158,5159,5160,5161,5162,5164,5165,5166,5167,5168,5169,5170,5171,5172,5173,5175,5176,5177,5178,5179,5180,5181,5182,5183,5184,5185,5333,5337,5457,5462]
  if (projects.map(p => p.proj_id).sort((a,b)=>a-b).join(',') !== expected.join(',')) throw new Error('ZA1040-Copy EPS project scope differs from the proved project list')
  const rows = await activities(pool, projects)
  const projectById = new Map(projects.map(p => [p.proj_id,p]))
  const audit = rows.map(activity => {
    const classification = classify(activity, dictionaryByCode)
    const project = projectById.get(activity.projectId)
    return {
      eps: project.parent_eps_code || project.parent_eps_name,
      projectId: activity.projectId, projectShortName: project.proj_short_name,
      projectName: project.project_name, activityId: activity.activityId,
      activityName: activity.activityName, taskId: activity.taskId,
      wbsId: activity.wbsId, wbsPath: activity.wbsPath,
      existingDiscipline: activity.existingDisciplines.map(d => d.shortName).join(', '),
      assignedDiscipline: classification.status === 'Existing' ? '' : classification.code,
      finalDiscipline: classification.code, assignmentStatus: classification.status,
      confidence: classification.confidence, confidenceLevel: classification.level,
      evidence: classification.evidence, alternativeDiscipline: classification.alternative,
      reviewReason: classification.reviewReason, injectionResult: 'Dry run — not injected',
    }
  })
  const backupRows = await allTaskActv(pool, projects)
  const payload = { generatedAt:new Date().toISOString(),scopeRootWbsId:ZA_ROOT_WBS_ID,typeName:TYPE_NAME,typeId:2735,projects,dictionary:codes,audit }
  payload.auditHash = hash(audit)
  fs.mkdirSync(REPORTS_DIR,{recursive:true})
  fs.writeFileSync(ZA_DRY_RUN_PATH,JSON.stringify(payload,null,2))
  fs.writeFileSync(ZA_BACKUP_PATH,JSON.stringify({generatedAt:payload.generatedAt,scopeRootWbsId:ZA_ROOT_WBS_ID,projects,rows:backupRows,rowsHash:hash(backupRows)},null,2))
  return { dryRunPath:ZA_DRY_RUN_PATH,backupPath:ZA_BACKUP_PATH,projects:projects.length,activities:audit.length,existing:audit.filter(r=>r.assignmentStatus==='Existing').length,highConfidence:audit.filter(r=>r.assignmentStatus==='Proposed — High Confidence').length,generalReview:audit.filter(r=>r.assignmentStatus==='General — Requires Owner Review').length,backupRows:backupRows.length,auditHash:payload.auditHash }
}

async function inject(pool) {
  throw new Error('Legacy raw-SQL activity-code injection is disabled by XPMO-ACTCODE-3.0')
  /* istanbul ignore next -- retained temporarily for forensic comparison only */
  const dry = JSON.parse(fs.readFileSync(DRY_RUN_PATH,'utf8'))
  if (hash(dry.audit) !== dry.auditHash) throw new Error('Dry-run audit integrity check failed')
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const request = () => new sql.Request(transaction)
    const projects = await scope(pool, request())
    const codes = await dictionary(pool, request())
    const codeByName = new Map(codes.map(c=>[c.short_name,c]))
    const liveActivities = await activities(pool, projects, request())
    const liveByTask = new Map(liveActivities.map(a=>[a.taskId,a]))
    const proposed = dry.audit.filter(row=>row.assignmentStatus!=='Existing')
    for (const row of proposed) {
      const live = liveByTask.get(row.taskId)
      if (!live || live.projectId !== row.projectId) throw new Error(`Target task is outside current XPMO-BL scope: ${row.taskId}`)
      if (live.existingDisciplines.length) throw new Error(`Target task gained an assignment after dry run: ${row.taskId}`)
      if (!codeByName.has(row.finalDiscipline)) throw new Error(`Target code is no longer valid: ${row.finalDiscipline}`)
    }
    let inserted = 0
    for (let offset=0;offset<proposed.length;offset+=150) {
      const batch = proposed.slice(offset,offset+150)
      const req = request()
      const values = batch.map((row,index)=>{
        const code = codeByName.get(row.finalDiscipline)
        req.input(`t${index}`,sql.Int,row.taskId);req.input(`p${index}`,sql.Int,row.projectId);req.input(`c${index}`,sql.Int,code.actv_code_id)
        return `(@t${index},2735,@c${index},@p${index},GETDATE(),'XPMO_DISC_INTEGRATION',GETDATE(),'XPMO_DISC_INTEGRATION')`
      }).join(',')
      await req.query(`INSERT INTO dbo.TASKACTV(task_id,actv_code_type_id,actv_code_id,proj_id,update_date,update_user,create_date,create_user) VALUES ${values}`)
      inserted += batch.length
    }
    if (inserted !== proposed.length) throw new Error(`Inserted ${inserted} rows; expected ${proposed.length}`)
    const ids = projects.map(p=>p.proj_id).join(',')
    const validation = await request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.TASK t WHERE t.proj_id IN (${ids}) AND t.task_type NOT IN ('TT_WBS','TT_BOT','TT_EOT')) AS activity_count,
        (SELECT COUNT(*) FROM dbo.TASKACTV ta JOIN dbo.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id WHERE ta.proj_id IN (${ids}) AND at2.actv_code_type='${TYPE_NAME}') AS assignment_count,
        (SELECT COUNT(*) FROM (SELECT ta.task_id FROM dbo.TASKACTV ta JOIN dbo.ACTVTYPE at2 ON at2.actv_code_type_id=ta.actv_code_type_id WHERE ta.proj_id IN (${ids}) AND at2.actv_code_type='${TYPE_NAME}' GROUP BY ta.task_id HAVING COUNT(*)<>1) q) AS invalid_task_count,
        (SELECT COUNT(*) FROM dbo.TASKACTV WHERE create_user='XPMO_DISC_INTEGRATION' AND proj_id NOT IN (${ids})) AS out_of_scope_count
    `)
    const check = validation.recordset[0]
    if (check.activity_count !== check.assignment_count || check.invalid_task_count !== 0 || check.out_of_scope_count !== 0) throw new Error(`Post-injection validation failed: ${JSON.stringify(check)}`)
    await transaction.commit()
    const result = {committed:true,rolledBack:false,completedAt:new Date().toISOString(),inserted,validation:check,auditHash:dry.auditHash}
    fs.writeFileSync(RESULT_PATH,JSON.stringify(result,null,2))
    return result
  } catch (error) {
    await transaction.rollback()
    const result={committed:false,rolledBack:true,completedAt:new Date().toISOString(),error:error.message}
    fs.writeFileSync(RESULT_PATH,JSON.stringify(result,null,2))
    throw error
  }
}

async function main() {
  const mode=process.argv[2]
  if (!['dry-run','za-dry-run','inject','schema','project-search','project-audit','eps-scope-audit'].includes(mode)) throw new Error('Usage: node disciplineIntegration.js dry-run|za-dry-run|inject|schema|project-search|project-audit|eps-scope-audit')
  const pool=await sql.connect(DB)
  try { process.stdout.write(`${JSON.stringify(mode==='dry-run'?await buildDryRun(pool):mode==='za-dry-run'?await buildZaDryRun(pool):mode==='inject'?await inject(pool):mode==='project-search'?await projectSearch(pool):mode==='project-audit'?await projectAudit(pool):mode==='eps-scope-audit'?await epsScopeAudit(pool):await schemaFields(pool),null,2)}\n`) }
  finally { await pool.close() }
}
if (require.main === module) main().catch(error=>{console.error(`Discipline integration failed: ${error.message}`);process.exitCode=1})

module.exports = { DB, TYPE_NAME, GENERAL_CODE, dictionary, scope, activities, allTaskActv, classify, hash }

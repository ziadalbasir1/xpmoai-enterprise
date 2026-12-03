/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const sql = require('mssql')
const { DB, dictionary, scope, activities } = require('./disciplineIntegration')

const ROOT_WBS_ID = 107037
const REGISTRY_PATH = path.join(__dirname,'..','reports','XPMO_Discipline_Intake_Registry.json')
const MODE = 'Audit Only'
const VALID_MODES = ['Audit Only']

function fingerprint(project,activityCount,dictionaryVersion) {
  return crypto.createHash('sha256').update(JSON.stringify({projectId:project.proj_id,lastUpdate:project.last_update_date||null,activityCount,dictionaryVersion})).digest('hex')
}
function loadRegistry(){try{return JSON.parse(fs.readFileSync(REGISTRY_PATH,'utf8'))}catch{return {version:1,rootWbsId:ROOT_WBS_ID,mode:MODE,projects:[]}}}

async function scan() {
  if(!VALID_MODES.includes(MODE))throw new Error(`Invalid intake mode: ${MODE}`)
  const pool=await new sql.ConnectionPool(DB).connect()
  try {
    const [projects,codes]=await Promise.all([scope(pool,pool.request(),ROOT_WBS_ID),dictionary(pool)])
    const rows=await activities(pool,projects)
    const byProject=new Map()
    for(const row of rows){const item=byProject.get(row.projectId)||{activities:0,existing:0};item.activities++;if(row.existingDisciplines.length===1)item.existing++;byProject.set(row.projectId,item)}
    const prior=loadRegistry(),priorById=new Map(prior.projects.map(project=>[project.projectId,project]))
    const dictionaryVersion=crypto.createHash('sha256').update(JSON.stringify(codes.map(code=>[code.actv_code_id,code.short_name,code.actv_code_name]))).digest('hex')
    const now=new Date().toISOString()
    const records=projects.map(project=>{const counts=byProject.get(project.proj_id)||{activities:0,existing:0};const fp=fingerprint(project,counts.activities,dictionaryVersion);const old=priorById.get(project.proj_id);return{
      projectId:project.proj_id,epsId:project.parent_wbs_id,firstDetected:old?.firstDetected||now,lastDetected:now,
      activityCount:counts.activities,p6LastUpdateDate:project.last_update_date||null,projectFingerprint:fp,dictionaryVersion,classifierVersion:'discipline-rules-v1',
      processingStatus:old&&old.projectFingerprint===fp?'Completed':old&&old.projectFingerprint!==fp?'Changed Since Completion':'Detected',
      existingAssignmentCount:counts.existing,injectedCount:old?.injectedCount||0,generalReviewCount:old?.generalReviewCount||0,
      validationStatus:counts.existing===counts.activities&&counts.activities>0?'Covered':'Audit Required',errorRetryStatus:null,
    }})
    const registry={version:1,rootWbsId:ROOT_WBS_ID,mode:MODE,scanIntervalMinutes:5,scannedAt:now,projects:records}
    fs.mkdirSync(path.dirname(REGISTRY_PATH),{recursive:true});fs.writeFileSync(REGISTRY_PATH,JSON.stringify(registry,null,2))
    return {registryPath:REGISTRY_PATH,mode:MODE,projects:records.length,detected:records.filter(row=>row.processingStatus==='Detected').length,changed:records.filter(row=>row.processingStatus==='Changed Since Completion').length}
  } finally {await pool.close()}
}

if(require.main===module)scan().then(result=>process.stdout.write(`${JSON.stringify(result,null,2)}\n`)).catch(error=>{console.error(`Discipline intake scan failed: ${error.message}`);process.exitCode=1})
module.exports={scan,loadRegistry,ROOT_WBS_ID,REGISTRY_PATH}

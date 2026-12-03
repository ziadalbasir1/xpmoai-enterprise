import {parseXER} from '@/lib/xerParser'

export type EvidenceScheduleActivity = {
  id:string;code:string;name:string;wbsId:string;wbsName:string;phase:string;discipline:string
  duration:number;start:string;finish:string;predecessorId?:string;source:'xer'
}

export type EvidenceSchedule = {
  wbs:Array<{id:string;code:string;name:string}>
  activities:EvidenceScheduleActivity[]
}

function tableRows(content:string,tableName:string){
  const rows:Record<string,string>[]=[]
  let active=false,fields:string[]=[]
  for(const line of content.replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n')){
    if(line.startsWith('%T\t')){active=line.slice(3).trim()===tableName;fields=[];continue}
    if(!active)continue
    if(line.startsWith('%F\t'))fields=line.slice(3).split('\t')
    if(line.startsWith('%R\t')&&fields.length){const values=line.slice(3).split('\t'),row:Record<string,string>={};fields.forEach((field,index)=>row[field]=values[index]||'');rows.push(row)}
  }
  return rows
}

export function parseXerEvidenceSchedule(content:string):EvidenceSchedule{
  const parsed=parseXER(content)
  const wbsById=new Map(parsed.wbsTree.map(node=>[node.wbsId,node]))
  const predecessors=new Map<string,string>()
  for(const row of tableRows(content,'TASKPRED')){
    const taskId=row.task_id,predId=row.pred_task_id
    if(taskId&&predId&&!predecessors.has(taskId))predecessors.set(taskId,predId)
  }
  const activities=parsed.activities.map(activity=>{
    const wbs=wbsById.get(activity.wbsId)
    return {
      id:activity.taskId,code:activity.taskCode||activity.taskId,name:activity.taskName,
      wbsId:activity.wbsId,wbsName:wbs?.name||wbs?.code||'Imported XER',phase:'Imported',discipline:'Source XER',
      duration:Math.max(0,activity.plannedDuration),
      start:activity.plannedStart||activity.earlyStart||activity.actualStart||parsed.project.plannedStart,
      finish:activity.plannedFinish||activity.earlyFinish||activity.actualFinish||parsed.project.scheduledFinish,
      predecessorId:predecessors.get(activity.taskId),source:'xer' as const,
    }
  })
  const usedWbs=new Set(activities.map(activity=>activity.wbsId))
  const wbs=parsed.wbsTree.filter(node=>usedWbs.has(node.wbsId)).map(node=>({id:node.wbsId,code:node.code||node.wbsId,name:node.name}))
  return {wbs,activities}
}

export function composeEvidenceFirstSchedule<E,S>(evidence:E[],supplements:S[]):Array<E|S>{
  return evidence.length?[...evidence,...supplements]:supplements
}

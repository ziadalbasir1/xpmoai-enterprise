import {NextRequest,NextResponse} from 'next/server'
import db from '@/lib/db'
import {getSessionUser,snapshotScope} from '@/lib/sessionUser'
import type {WeeklyReportResponse} from '@/lib/weeklyReportTypes'

export const runtime='nodejs'
export const dynamic='force-dynamic'

export async function GET(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 const requested=(new URL(req.url).searchParams.get('ids')||'').split(',').map(Number).filter(id=>id>0)
 if(!requested.length)return NextResponse.json({error:'Select at least one uploaded schedule.'},{status:400})
 try{
  const scope=snapshotScope(user),placeholders=requested.map(()=>'?').join(',')
  const[rows]:any=await db.execute(
   `SELECT id,file_name,project_id,project_name,data_date,scheduled_finish,currency,
           bac,bcwp,bcws,ac,eac,activity_count,complete_count,active_count,
           not_started_count,critical_count,delay_days,approval_status,is_demo
    FROM portfolio_snapshots WHERE id IN (${placeholders})${scope.clause}`,
   [...requested,...scope.params])
  const snapshots:any[]=rows||[]
  if(!snapshots.length)return NextResponse.json({error:'The selected schedules are not available to this account.'},{status:403})
  const ids=snapshots.map(item=>Number(item.id)),scPlaceholders=ids.map(()=>'?').join(',')
  const[scRows]:any=await db.execute(
   `SELECT DATE_FORMAT(period_date,'%Y-%m-01') period,
           SUM(planned_cum) planned,SUM(earned_cum) earned,SUM(actual_cum) actual
    FROM snapshot_scurve WHERE snapshot_id IN (${scPlaceholders})
    GROUP BY period ORDER BY period`,ids)
  const sum=(field:string)=>snapshots.reduce((total,item)=>total+Number(item[field]||0),0)
  const bac=sum('bac'),bcwp=sum('bcwp'),bcws=sum('bcws'),ac=sum('ac'),storedEac=sum('eac')
  const spi=bcws>0?bcwp/bcws:0,cpi=ac>0?bcwp/ac:0,eac=storedEac||(cpi>0?bac/cpi:bac)
  const dataDate=snapshots.map(item=>item.data_date).filter(Boolean).sort().reverse()[0]||''
  const p6Finish=snapshots.map(item=>item.scheduled_finish).filter(Boolean).sort().reverse()[0]||null
  const hasPV=bcws>0,hasEV=bcwp>0,hasAC=ac>0
  const report:WeeklyReportResponse={
   source:'snapshot',filtered:true,
   meta:{
    dataDate:dataDate?new Date(dataDate).toISOString().slice(0,10):'',
    projectIds:snapshots.map(item=>item.project_id||item.id),
    projects:snapshots.map(item=>({projectId:item.project_id||item.id,projectName:item.project_name||item.file_name,epsId:null})),
    isFiltered:true,
    reportingPeriod:dataDate?`Data date ${new Date(dataDate).toISOString().slice(0,10)}`:'Uploaded schedule',
    currency:snapshots[0]?.currency||'USD',confidenceLevel:'Medium'
   },
   evm:{
    bac,bcwp,bcws,ac,eac,sv:bcwp-bcws,cv:bcwp-ac,vac:bac-eac,spi,cpi,
    pctComplete:bac>0?bcwp/bac*100:0,activityCount:sum('activity_count'),
    completeCount:sum('complete_count'),activeCount:sum('active_count'),
    negativeFloatCount:sum('critical_count')
   },
   scurve:(scRows||[]).map((row:any)=>({
    month:new Date(row.period).toLocaleString('en',{month:'short',year:'2-digit'}),
    period:new Date(row.period).toISOString().slice(0,10),
    plannedCum:Number(row.planned||0),earnedCum:Number(row.earned||0),actualCum:Number(row.actual||0)
   })),
   kpis:{},lookAhead:[],disciplineInsights:undefined,
   risk:{
    level:snapshots.some(item=>Number(item.delay_days)>30||Number(item.critical_count)>0)?'HIGH':'LOW',
    activeCount:sum('critical_count'),criticalCount:sum('critical_count'),critical:[]
   },
   forecast:{p6Finish,currentTrend:null,recoveryFinish:null,confidence:60,daysSlip:Math.max(0,...snapshots.map(item=>Number(item.delay_days||0))),recoveryDays:0,recoveryTeams:0},
   actions:snapshots.filter(item=>Number(item.delay_days)>0).slice(0,6).map((item,index)=>({
    priority:index+1,description:`Review ${item.project_name||item.file_name}: ${Number(item.delay_days)} days of recorded delay.`,
    impact:Number(item.delay_days)>30?'High':'Medium'
   })),
   traceability:{
    source:'snapshot',snapshotId:ids.length===1?ids[0]:undefined,p6DataDate:dataDate||undefined,
    formulaDefinitions:{SPI:'BCWP / BCWS',CPI:'BCWP / AC',VAC:'BAC - EAC'},
    p6Tables:['portfolio_snapshots','snapshot_scurve'],p6Fields:{portfolio_snapshots:['bac','bcwp','bcws','ac','eac','data_date'],snapshot_scurve:['planned_cum','earned_cum','actual_cum']}
   },
   metricAvailability:{pv:hasPV,ev:hasEV,ac:hasAC,spi:hasPV&&hasEV,cpi:hasEV&&hasAC,eac:eac>0}
  }
  return NextResponse.json(report)
 }catch(error){
  console.error('[Uploaded weekly report]',error)
  return NextResponse.json({error:'Unable to load the selected uploaded schedules.'},{status:500})
 }
}

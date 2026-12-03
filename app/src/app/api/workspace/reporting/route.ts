import { NextRequest, NextResponse } from 'next/server'
import { apiV13User, canWriteV13, readV13Store, writeV13Store } from '@/lib/v13Store'
import { summarize, type DecisionRecord, type RiskRecord, type ReportingData, type V13Mode } from '@/lib/v13Demo'

export const runtime='nodejs'
export const dynamic='force-dynamic'
const recordTypes=['invoices','risks','decisions'] as const
type RecordType=typeof recordTypes[number]
type V13User=NonNullable<Awaited<ReturnType<typeof apiV13User>>>
type RegisterRow={id:string;projectId:string;[field:string]:unknown}
function audit(data:ReportingData,user:V13User,action:string,entity:string,id:string,detail?:unknown){data.audit.unshift({id:`AUD-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,at:new Date().toISOString(),user:user.email,action,entity,recordId:id,detail});data.audit=data.audit.slice(0,1000)}

export async function GET(req:NextRequest){
  const user=await apiV13User(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
  const mode=(new URL(req.url).searchParams.get('mode')||'demo') as V13Mode
  if(!['demo','live','hybrid'].includes(mode))return NextResponse.json({error:'Invalid reporting mode'},{status:400})
  if(mode==='live')return NextResponse.json({mode,provenance:'LIVE P6 / team records only',projects:[],invoices:[],risks:[],mitigations:[],decisions:[],approvals:[],decisionActions:[],summary:{risks:0,totalDecisions:0,implementation:{'Not Started':0,'In Progress':0,Completed:0},decisionRequests:{Draft:0,Submitted:0,'Under Review':0,Rejected:0,Deferred:0,'Revision Requested':0},invoiceCount:0,projectCount:0},notice:'Live project data is served by the existing EPS-authorized P6 reporting APIs. Open the Portfolio Command Center to load your authorized EPS and projects.'})
  const data=await readV13Store()
  if(mode==='hybrid')return NextResponse.json({...data,mode,provenance:{verified:'Live P6 reporting APIs',demonstration:'Synthetic demo projects only'},summary:summarize(data),notice:'Demo records are visibly synthetic. Live P6 selection remains controlled by existing EPS authorization.'})
  return NextResponse.json({...data,mode,provenance:'SYNTHETIC DEMONSTRATION DATA',summary:summarize(data)})
}

export async function POST(req:NextRequest){
  const user=await apiV13User(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401});if(!canWriteV13(user))return NextResponse.json({error:'Reviewer or admin access is required to edit reporting registers.'},{status:403})
  try{
    const body=await req.json() as Record<string,unknown>,type=String(body.type||'') as RecordType,action=String(body.action||'save')
    if(!recordTypes.includes(type))return NextResponse.json({error:'Unsupported register.'},{status:400})
    const data=await readV13Store(),rows=data[type] as unknown as RegisterRow[]
    if(action==='request-decision'&&type==='risks'){
      const risk=rows.find(r=>r.id===String(body.id||'')) as RiskRecord|undefined;if(!risk)return NextResponse.json({error:'Risk not found.'},{status:404})
      const id=`D-LOCAL-${Date.now()}`;const decision:DecisionRecord={id,projectId:risk.projectId,projectName:risk.projectName,title:`Management decision: ${risk.title}`,source:'Risk escalation',approvalStatus:'Draft',implementationStatus:'Not Started',owner:risk.owner,approver:'',costImpact:0,scheduleImpactDays:0,alternatives:risk.mitigation,evidence:risk.id,verification:'Pending',actions:[],recordSource:'LOCAL'}
      data.decisions.unshift(decision);risk.linkedDecisionId=id;audit(data,user,'CREATE','decision',id,{riskId:risk.id});audit(data,user,'LINK','risk',risk.id,{decisionId:id});await writeV13Store(data);return NextResponse.json({ok:true,decision})
    }
    if(action==='approve'&&type==='decisions'){
      const decision=rows.find(r=>r.id===String(body.id||'')) as unknown as DecisionRecord|undefined;if(!decision)return NextResponse.json({error:'Decision not found.'},{status:404})
      if(!['Submitted','Under Review','Revision Requested'].includes(decision.approvalStatus))return NextResponse.json({error:'Submit the request for review before recording approval.'},{status:409})
      const approver=user.email.trim();if(!approver)return NextResponse.json({error:'The signed-in reviewer account has no email identity for the approval audit.'},{status:400})
      if(decision.source==='AI recommendation'&&approver.toLowerCase()===String(decision.owner||'').trim().toLowerCase())return NextResponse.json({error:'Approval must be recorded by a human approver who is not the AI recommendation owner.'},{status:409})
      decision.approvalStatus='Approved';decision.approver=approver;data.approvals.unshift({id:`APR-LOCAL-${Date.now()}`,decisionId:decision.id,approver,status:'Approved',date:new Date().toISOString().slice(0,10),comment:String(body.comment||'')});audit(data,user,'APPROVE','decision',decision.id,{approver});await writeV13Store(data);return NextResponse.json({ok:true,decision})
    }
    if(action==='set-status'){
      const id=String(body.id||''),row=rows.find(item=>item.id===id);if(!row)return NextResponse.json({error:'Register record not found.'},{status:404})
      const status=String(body.status||''),previousStatus=String(row.status||'')
      if(type==='invoices'){
        if(!['Submitted','Certified','Partially Paid','Paid','Overdue'].includes(status))return NextResponse.json({error:'Invoice status is invalid.'},{status:400})
        if(status==='Paid'){if(Number(row.paid)<Number(row.certified))return NextResponse.json({error:'Record the certified payment amount before marking this invoice paid.'},{status:409});row.paid=row.certified}
      }else if(type==='risks'){
        if(!['Open','Mitigating','Monitoring','Closed'].includes(status))return NextResponse.json({error:'Risk status is invalid.'},{status:400})
        if(status==='Closed'&&!String(body.verification||'').trim())return NextResponse.json({error:'Closure verification is required.'},{status:400})
        if(status==='Closed')row.closureVerification=String(body.verification).trim()
      }else{
        const field=String(body.field||'')
        if(field==='approvalStatus'){
          if(!['Draft','Submitted','Under Review','Rejected','Deferred','Revision Requested'].includes(status))return NextResponse.json({error:'Use the human approval action to approve a decision.'},{status:400})
          row.approvalStatus=status
        }else if(field==='implementationStatus'){
          if(row.approvalStatus!=='Approved')return NextResponse.json({error:'Only approved decisions can move through implementation.'},{status:409})
          if(!['Not Started','In Progress','Completed'].includes(status))return NextResponse.json({error:'Implementation status is invalid.'},{status:400})
          row.implementationStatus=status
          if(status==='Completed'&&!String(body.verification||'').trim())return NextResponse.json({error:'Completion verification is required.'},{status:400})
          if(status==='Completed')row.verification=String(body.verification).trim()
        }else return NextResponse.json({error:'Decision status field is invalid.'},{status:400})
      }
      audit(data,user,'STATUS_CHANGE',type,id,{status,previousStatus});await writeV13Store(data);return NextResponse.json({ok:true,record:row,summary:summarize(data)})
    }
    const candidate=body.record;if(!candidate||typeof candidate!=='object'||Array.isArray(candidate))return NextResponse.json({error:'A record is required.'},{status:400});const row=candidate as Record<string,unknown>
    const projectId=String(row.projectId||'');if(!data.projects.some(p=>p.projectId===projectId))return NextResponse.json({error:'Project is not in the isolated synthetic demo map. Live P6 identifiers cannot be added to demo reporting.'},{status:400})
    if(type==='invoices'){
      if(!['Submitted','Certified','Paid','Overdue'].includes(String(row.status)))return NextResponse.json({error:'Invoice status is invalid.'},{status:400})
      const project=data.projects.find(p=>p.projectId===projectId)!;if(String(row.currency)!==project.currency)return NextResponse.json({error:`Invoice currency must match ${project.currency}.`},{status:400})
      for(const field of ['submitted','certified','paid'])if(!Number.isFinite(Number(row[field]))||Number(row[field])<0)return NextResponse.json({error:`${field} amount must be zero or greater.`},{status:400})
      if(Number(row.paid)>Number(row.certified)||Number(row.certified)>Number(row.submitted))return NextResponse.json({error:'Invoice amounts must satisfy paid ≤ certified ≤ submitted.'},{status:400})
    }
    if(type==='risks'){
      for(const field of ['probability','impact','residualProbability','residualImpact'])if(!Number.isInteger(Number(row[field]))||Number(row[field])<1||Number(row[field])>5)return NextResponse.json({error:'Risk probability and impact values must be from 1 to 5.'},{status:400})
      row.inherentScore=Number(row.probability)*Number(row.impact);row.residualScore=Number(row.residualProbability)*Number(row.residualImpact)
    }
    if(type==='decisions'){
      if(!['Draft','Submitted','Under Review','Approved','Rejected','Deferred','Revision Requested'].includes(String(row.approvalStatus)))return NextResponse.json({error:'Decision approval status is invalid.'},{status:400})
      if(!['Not Started','In Progress','Completed'].includes(String(row.implementationStatus)))return NextResponse.json({error:'Decision implementation status is invalid.'},{status:400})
      const existingIndex=rows.findIndex(item=>item.id===String(row.id||''))
      const existingDecision=existingIndex>=0?rows[existingIndex] as unknown as DecisionRecord:undefined
      if(row.approvalStatus==='Approved'&&existingDecision?.approvalStatus!=='Approved')return NextResponse.json({error:'Approval must be recorded through the human approval action after review.'},{status:409})
      if(row.approvalStatus==='Approved'&&row.source==='AI recommendation'&&String(row.owner||'').trim().toLowerCase()===String(existingDecision?.approver||'').trim().toLowerCase())return NextResponse.json({error:'An AI recommendation cannot be approved by its owner.'},{status:409})
    }
    const rowId=String(row.id||`${type.slice(0,-1).toUpperCase()}-LOCAL-${Date.now()}`),record:RegisterRow={...row,id:rowId,projectId,projectName:data.projects.find(p=>p.projectId===projectId)?.name||'',sourceTag:'LOCAL'}
    const existing=rows.findIndex(r=>r.id===rowId);if(existing>=0)rows[existing]={...rows[existing],...record};else rows.unshift(record)
    audit(data,user,existing>=0?'UPDATE':'CREATE',type,rowId,{projectId});await writeV13Store(data);return NextResponse.json({ok:true,record,summary:summarize(data)})
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to save the register record.'},{status:400})}
}

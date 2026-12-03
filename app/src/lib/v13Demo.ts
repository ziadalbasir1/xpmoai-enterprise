import workbookSeed from './v13WorkbookSeed.json'

export type V13Mode = 'live' | 'demo' | 'hybrid'
export type ImplementationStatus = 'Not Started' | 'In Progress' | 'Completed'
export type DecisionStatus = 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Rejected' | 'Deferred' | 'Revision Requested'

export type DemoProject = {
  projectId: string; name: string; sector: string; region: string; currency: string
  startDate: string; finishDate: string; dataDate: string; status: ImplementationStatus
  bac: number; pv: number; ev: number; ac: number; eac: number; spi: number | null; cpi: number | null
  contractValue: number
  lastWeekProgressReportedPct: number; lastWeekProgressReportedValue: number
  progressApprovedPct: number; progressApprovedValue: number
  progressInvoicedPct: number; progressInvoicedValue: number
  invoiceReceivedPct: number; invoiceReceivedValue: number
  milestones: { name: string; planned: string; forecast: string; status: string }[]
  wbs: { name: string; planned: number; earned: number; actual: number }[]
  disciplines: { name: string; planned: number; earned: number; actual: number }[]
  monthlyEvm: { month: string; pv: number; ev: number; ac: number }[]
}
export type InvoiceRecord = { id:string;projectId:string;projectName:string;reference:string;supplier:string;currency:string;submitted:number;certified:number;paid:number;submittedDate:string;dueDate:string;status:string;recordSource:string }
export type RiskRecord = { id:string;projectId:string;projectName:string;title:string;category:string;probability:number;impact:number;inherentScore:number;residualProbability:number;residualImpact:number;residualScore:number;owner:string;mitigation:string;dueDate:string;status:string;provenance:string;linkedDecisionId:string|null;recordSource:string;closureVerification?:string }
export type MitigationRecord = { id:string;riskId:string;projectId:string;owner:string;action:string;dueDate:string;status:string;verification:string }
export type DecisionAction = { id:string;decisionId:string;projectId:string;title:string;owner:string;dueDate:string;status:string }
export type DecisionRecord = { id:string;projectId:string;projectName:string;title:string;source:string;approvalStatus:DecisionStatus;implementationStatus:ImplementationStatus;owner:string;approver:string;costImpact:number;scheduleImpactDays:number;alternatives:string;evidence:string;actions:DecisionAction[];verification:string;recordSource:string }
export type ApprovalRecord = { id:string;decisionId:string;approver:string;status:string;date:string;comment:string }
export type AuditRecord = { id:string;at:string;user:string;action:string;entity:string;recordId:string;detail?:unknown }
export type ReportingData = {
  projects: DemoProject[]; invoices: InvoiceRecord[]; risks: RiskRecord[]; mitigations: MitigationRecord[]
  decisions: DecisionRecord[]; approvals: ApprovalRecord[]; decisionActions: DecisionAction[]; audit: AuditRecord[]
}

type SheetRow = Record<string,string>
const tables=workbookSeed as unknown as Record<string,SheetRow[]>
const n=(row:SheetRow,key:string)=>Number(row[key]||0)
const round=(value:number)=>Math.round(value*100)/100
const dataDate='2026-11-19'
const projectRows=tables.Projects
const projectNames=new Map(projectRows.map(row=>[row['Demo Project ID'],row['Project Name']]))
const projectInvoices=tables.Invoices
const projectRisks=tables.Risks
const actionRows=tables['Decision Actions']

export function buildDemoData(): ReportingData {
  const projects:DemoProject[]=projectRows.map(row=>{
    const projectId=row['Demo Project ID'],bac=n(row,'BAC'),pv=n(row,'PV'),ev=n(row,'EV'),ac=n(row,'AC')
    const cpi=ac>0?round(ev/ac):null,spi=pv>0?round(ev/pv):null
    const eac=cpi!==null&&cpi>0?round(Math.max(ac,ac+(bac-ev)/cpi)):Math.max(ac,bac)
    const status:ImplementationStatus=ev<=0?'Not Started':ev>=bac*0.98?'Completed':'In Progress'
    const invoices=projectInvoices.filter(invoice=>invoice['Project ID']===projectId)
    const invoiced=invoices.reduce((sum,invoice)=>sum+n(invoice,'Invoice Amount'),0)
    const paid=invoices.reduce((sum,invoice)=>sum+n(invoice,'Paid Amount'),0)
    const monthlyEvm=tables['Monthly EVM'].filter(point=>point['Project ID']===projectId&&point.Month<=dataDate.slice(0,7)).map(point=>({month:point.Month,pv:n(point,'PV Cumulative'),ev:n(point,'EV Cumulative'),ac:n(point,'AC Cumulative')}))
    return {projectId,name:row['Project Name'],sector:'Multi-sector',region:'Not specified',currency:row.Currency,startDate:'',finishDate:'',dataDate,status,bac,pv,ev,ac,eac,spi,cpi,contractValue:0,
      lastWeekProgressReportedPct:0,lastWeekProgressReportedValue:0,progressApprovedPct:0,progressApprovedValue:0,
      progressInvoicedPct:round(bac?invoiced/bac*100:0),progressInvoicedValue:round(invoiced),invoiceReceivedPct:round(bac?paid/bac*100:0),invoiceReceivedValue:round(paid),
      milestones:[],wbs:[],disciplines:[],monthlyEvm}
  })
  const invoices:InvoiceRecord[]=projectInvoices.map(row=>({id:row['Invoice ID'],projectId:row['Project ID'],projectName:projectNames.get(row['Project ID'])||'',reference:row['Invoice ID'],supplier:row.Description,currency:projectRows.find(project=>project['Demo Project ID']===row['Project ID'])?.Currency||'SAR',submitted:n(row,'Invoice Amount'),certified:n(row,'Certified Amount'),paid:n(row,'Paid Amount'),submittedDate:row['Invoice Date'],dueDate:'',status:row.Status,recordSource:'DEMO'}))
  const decisions:DecisionRecord[]=tables.Decisions.map(row=>{
    const decisionId=row['Decision ID'],actions:DecisionAction[]=actionRows.filter(action=>action['Decision ID']===decisionId).map(action=>({id:action['Action ID'],decisionId,projectId:action['Project ID'],title:action.Action,owner:action.Owner,dueDate:action['Due Date'],status:action.Status}))
    const approvals=tables.Approvals.filter(approval=>approval['Decision ID']===decisionId)
    const implementation=['In Progress','Completed'].includes(row['Implementation Status'])?row['Implementation Status'] as ImplementationStatus:'Not Started'
    return {id:decisionId,projectId:row['Project ID'],projectName:projectNames.get(row['Project ID'])||'',title:row['Decision Request'],source:row.Source,approvalStatus:row['Approval Status'] as DecisionStatus,implementationStatus:implementation,owner:row.Owner,approver:approvals.at(-1)?.Approver||'',costImpact:n(row,'Estimated Cost Impact'),scheduleImpactDays:n(row,'Schedule Impact Days'),alternatives:row.Alternative,evidence:'',actions,verification:'Synthetic workbook record; approval is not legally effective.',recordSource:'DEMO'}
  })
  const risks:RiskRecord[]=projectRisks.map(row=>{
    const id=row['Risk ID'],linkedDecision=tables.Decisions.find(decision=>decision['Linked Risk ID']===id)
    const probability=n(row,'Probability 1-5'),impact=n(row,'Impact 1-5'),score=n(row,'Score')
    return {id,projectId:row['Project ID'],projectName:projectNames.get(row['Project ID'])||'',title:row['Risk Description'],category:row.Category,probability,impact,inherentScore:score,residualProbability:probability,residualImpact:impact,residualScore:score,owner:row.Owner,mitigation:'',dueDate:row['Review Due'],status:row.Status,provenance:'Synthetic workbook',linkedDecisionId:linkedDecision?.['Decision ID']||null,recordSource:'DEMO'}
  })
  const mitigations:MitigationRecord[]=tables.Mitigations.map(row=>({id:row['Action ID'],riskId:row['Risk ID'],projectId:row['Project ID'],owner:row.Owner,action:row['Mitigation Action'],dueDate:row['Due Date'],status:row.Status,verification:`Workbook progress: ${row['Progress %']}%`}))
  const approvals:ApprovalRecord[]=tables.Approvals.map(row=>({id:row['Approval Event ID'],decisionId:row['Decision ID'],approver:row.Approver,status:row['Approval Result'],date:row['Approval Date'],comment:row.Notes}))
  const decisionActions:DecisionAction[]=decisions.flatMap(decision=>decision.actions)
  for(const risk of risks)risk.mitigation=mitigations.filter(item=>item.riskId===risk.id).map(item=>item.action).join('; ')
  return {projects,invoices,risks,mitigations,decisions,approvals,decisionActions,audit:[]}
}

export function summarize(data: ReportingData) {
  const implementation = { 'Not Started':0,'In Progress':0,Completed:0 }
  for (const d of data.decisions) if (d.approvalStatus === 'Approved' && d.implementationStatus in implementation) implementation[d.implementationStatus as ImplementationStatus]++
  const approvedTotal=Object.values(implementation).reduce((a,b)=>a+b,0)
  const workflow={Draft:0,Submitted:0,'Under Review':0,Rejected:0,Deferred:0,'Revision Requested':0}
  for (const d of data.decisions) if (d.approvalStatus in workflow) workflow[d.approvalStatus as keyof typeof workflow]++
  return {risks:data.risks.filter(r=>r.status!=='Closed').length,totalDecisions:approvedTotal,implementation,decisionRequests:workflow,invoiceCount:data.invoices.length,projectCount:data.projects.length}
}

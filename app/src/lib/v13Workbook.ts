import ExcelJS from 'exceljs'
import type { ReportingData } from './v13Demo'

const navy='172B45', burgundy='752C47', gold='C49A43'
type Row = Record<string, unknown>
const sheets: Record<string,{key:keyof ReportingData;headers:string[]}> = {
  Invoices:{key:'invoices',headers:['id','projectId','projectName','reference','supplier','currency','submitted','certified','paid','submittedDate','dueDate','status','supportingReference']},
  Risks:{key:'risks',headers:['id','projectId','projectName','title','category','probability','impact','inherentScore','residualProbability','residualImpact','residualScore','owner','mitigation','dueDate','status','provenance','linkedDecisionId']},
  Mitigations:{key:'mitigations',headers:['id','riskId','projectId','owner','action','dueDate','status','verification']},
  Decisions:{key:'decisions',headers:['id','projectId','projectName','title','source','approvalStatus','implementationStatus','owner','approver','costImpact','scheduleImpactDays','alternatives','evidence','verification']},
  Approvals:{key:'approvals',headers:['id','decisionId','approver','status','date','comment']},
  'Decision Actions':{key:'decisionActions',headers:['id','decisionId','projectId','title','owner','dueDate','status']},
  'Monthly EVM':{key:'projects',headers:['projectId','month','pv','ev','ac']},
}
function styleSheet(ws:ExcelJS.Worksheet){
  ws.views=[{state:'frozen',ySplit:1}]
  ws.autoFilter={from:{row:1,column:1},to:{row:1,column:Math.max(ws.columnCount,1)}}
  ws.getRow(1).height=29
  ws.getRow(1).eachCell(cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:`FF${navy}`}};cell.font={bold:true,color:{argb:'FFFFFFFF'},size:10};cell.alignment={vertical:'middle',wrapText:true};cell.border={bottom:{style:'medium',color:{argb:`FF${gold}`}}}})
  ws.columns.forEach(column=>{column.width=Math.min(38,Math.max(16,String(column.header||'').length+5))})
}
export async function makeReportingWorkbook(data:ReportingData,includeData:boolean){
  const wb=new ExcelJS.Workbook();wb.creator='XPMOAI';wb.subject='Central project controls reporting registers';wb.created=new Date('2026-11-23T00:00:00Z')
  const instruction=wb.addWorksheet('Instructions');instruction.addRows([['XPMOAI v1.3 — Central Reporting Workbook'],['Synthetic demonstration workbook. Every DEMO project is fictional and is excluded from Live P6 reports.'],['Enter dates as YYYY-MM-DD. Keep currency consistent with the mapped project. Do not rename, duplicate, or invent Project IDs.'],['Use Validate & Import in the application. The import validates the full workbook and rejects it without applying rows if any errors exist.'],['Project mapping is locked to the Projects sheet; imported rows must refer to one of the listed project IDs.'],['PV = Planned Value; EV = Earned Value; AC = Actual Cost through the project data date only. EAC = AC + (BAC − EV) / CPI when CPI is positive.'],['Invoice paid amounts are team reporting data and are not P6 actual costs.'],['Decision approval status is separate from implementation status. AI recommendations cannot approve themselves.']]);instruction.getColumn(1).width=115;instruction.eachRow(row=>{row.height=28;row.alignment={vertical:'middle',wrapText:true}});instruction.getCell('A1').font={bold:true,size:18,color:{argb:`FF${navy}`}};instruction.getCell('A2').font={bold:true,color:{argb:`FF${burgundy}`}}
  const projects=wb.addWorksheet('Projects');projects.columns=['projectId','name','sector','region','currency','startDate','finishDate','dataDate','status','contractValue','lastWeekProgressReportedPct','lastWeekProgressReportedValue','progressApprovedPct','progressApprovedValue','progressInvoicedPct','progressInvoicedValue','invoiceReceivedPct','invoiceReceivedValue','BAC','PV','EV','AC','EAC','SPI','CPI'].map(header=>({header,key:header}));
  for(const p of data.projects)projects.addRow({projectId:p.projectId,name:p.name,sector:p.sector,region:p.region,currency:p.currency,startDate:p.startDate,finishDate:p.finishDate,dataDate:p.dataDate,status:p.status,contractValue:p.contractValue,lastWeekProgressReportedPct:p.lastWeekProgressReportedPct,lastWeekProgressReportedValue:p.lastWeekProgressReportedValue,progressApprovedPct:p.progressApprovedPct,progressApprovedValue:p.progressApprovedValue,progressInvoicedPct:p.progressInvoicedPct,progressInvoicedValue:p.progressInvoicedValue,invoiceReceivedPct:p.invoiceReceivedPct,invoiceReceivedValue:p.invoiceReceivedValue,BAC:p.bac,PV:p.pv,EV:p.ev,AC:p.ac,EAC:p.eac,SPI:p.spi,CPI:p.cpi})
  styleSheet(projects);projects.protect('XPMOAI-DEMO-REFERENCE',{selectLockedCells:true,selectUnlockedCells:true,autoFilter:false,sort:false})
  for(const [name,definition] of Object.entries(sheets)){
    const ws=wb.addWorksheet(name);ws.columns=definition.headers.map(header=>({header,key:header}));
    if(includeData){
      const rows:Row[]=name==='Monthly EVM'?data.projects.flatMap(p=>p.monthlyEvm.map(m=>({projectId:p.projectId,...m}))):data[definition.key] as unknown as Row[]
      for(const item of rows)ws.addRow(definition.headers.map(header=>item[header]??''))
    } else if(name!=='Monthly EVM') ws.addRow(definition.headers.map(()=>''))
    styleSheet(ws)
    const statusCol=definition.headers.indexOf('status')+1
    if(statusCol>0){for(let row=2;row<=Math.max(200,ws.rowCount);row++)ws.getCell(row,statusCol).dataValidation={type:'list',allowBlank:true,formulae:[`"Submitted,Certified,Paid,Overdue,Open,Monitoring,Closed,Draft,Under Review,Approved,Rejected,Deferred,Revision Requested,Not Started,In Progress,Completed"`]}}
    const projectCol=definition.headers.indexOf('projectId')+1
    if(projectCol>0){for(let row=2;row<=Math.max(200,ws.rowCount);row++)ws.getCell(row,projectCol).dataValidation={type:'list',allowBlank:true,formulae:["'Projects'!$A$2:$A$31"]}}
  }
  const summary=wb.addWorksheet('Demo Summary');summary.addRows([['Metric','Value'],['Projects',data.projects.length],['Invoices',data.invoices.length],['Risks',data.risks.length],['Mitigations',data.mitigations.length],['Decision requests',data.decisions.length],['Approval records',data.approvals.length],['Decision actions',data.decisionActions.length],['Portfolio provenance','Synthetic demonstration data — not verified P6']]);summary.getColumn(1).width=34;summary.getColumn(2).width=60;styleSheet(summary)
  return wb.xlsx.writeBuffer()
}
function cellString(value:unknown){if(value instanceof Date)return value.toISOString().slice(0,10);return String(value??'').trim()}
export async function parseReportingWorkbook(buffer:Buffer,data:ReportingData){
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(new Uint8Array(buffer).buffer)
  const projectIds=new Set(data.projects.map(p=>p.projectId)),next=structuredClone(data),errors:{sheet:string;row:number;field:string;message:string}[]=[],updates:{sheet:string;key:string;projectId:unknown}[]=[]
  const projectSheet=wb.getWorksheet('Projects')
  if(!projectSheet)errors.push({sheet:'Projects',row:1,field:'sheet',message:'Required project mapping worksheet is missing.'})
  else {
    const headers=(projectSheet.getRow(1).values as unknown[]).slice(1).map(v=>cellString(v)),idColumn=headers.indexOf('projectId')+1
    if(!idColumn)errors.push({sheet:'Projects',row:1,field:'projectId',message:'Project mapping column is missing.'})
    else {
      const mapped=new Set<string>()
      for(let rowNumber=2;rowNumber<=projectSheet.rowCount;rowNumber++){
        const id=cellString(projectSheet.getRow(rowNumber).getCell(idColumn).value);if(!id)continue
        if(mapped.has(id))errors.push({sheet:'Projects',row:rowNumber,field:'projectId',message:`Duplicate mapped project ID ${id}.`})
        if(!projectIds.has(id))errors.push({sheet:'Projects',row:rowNumber,field:'projectId',message:`Unknown project ID ${id}; project mappings cannot be changed by workbook import.`})
        mapped.add(id)
      }
      for(const id of projectIds)if(!mapped.has(id))errors.push({sheet:'Projects',row:0,field:'projectId',message:`Locked project map is missing ${id}.`})
    }
  }
  for(const [name,definition] of Object.entries(sheets)){
    const ws=wb.getWorksheet(name);if(!ws){errors.push({sheet:name,row:1,field:'sheet',message:'Required worksheet is missing.'});continue}
    const headers=(ws.getRow(1).values as unknown[]).slice(1).map(v=>cellString(v))
    const missing=definition.headers.filter(h=>!headers.includes(h));if(missing.length){errors.push({sheet:name,row:1,field:'headers',message:`Missing columns: ${missing.join(', ')}`});continue}
    const index=new Map(headers.map((h,i)=>[h,i+1])),seenRows=new Set<string>(),parsed:Row[]=[]
    for(let rowNumber=2;rowNumber<=ws.rowCount;rowNumber++){
      const row=ws.getRow(rowNumber);const item:Row=Object.fromEntries(definition.headers.map(h=>[h,row.getCell(index.get(h)!).value]))
      if(Object.values(item).every(v=>v===null||v===undefined||cellString(v)===''))continue
      const id=cellString(item.id);const projectId=cellString(item.projectId)
      if(name!=='Monthly EVM'&&!id)errors.push({sheet:name,row:rowNumber,field:'id',message:'Record ID is required.'})
      const identity=name==='Monthly EVM'?`${projectId}:${cellString(item.month)}`:id
      if(seenRows.has(identity))errors.push({sheet:name,row:rowNumber,field:'id',message:`Duplicate row key ${identity} in this worksheet.`});seenRows.add(identity)
      if(projectId&&!projectIds.has(projectId))errors.push({sheet:name,row:rowNumber,field:'projectId',message:`${projectId} is not in the verified workbook project map. Synthetic or unknown IDs cannot enter reporting.`})
      if(name!=='Approvals'&&name!=='Decision Actions'&&!projectId)errors.push({sheet:name,row:rowNumber,field:'projectId',message:'Project ID is required.'})
      if(name==='Monthly EVM'&&!cellString(item.month))errors.push({sheet:name,row:rowNumber,field:'month',message:'Month is required.'})
      const currency=cellString(item.currency),project=next.projects.find(p=>p.projectId===projectId)
      if(name==='Invoices'&&project&&currency&&currency!==project.currency)errors.push({sheet:name,row:rowNumber,field:'currency',message:`Currency ${currency} does not match mapped project currency ${project.currency}.`})
      if(name==='Monthly EVM'&&project&&cellString(item.month)>project.dataDate.slice(0,7))errors.push({sheet:name,row:rowNumber,field:'month',message:`Monthly EVM cannot extend beyond the mapped project data date (${project.dataDate}).`})
      if(['probability','impact','residualProbability','residualImpact'].some(f=>item[f]!==undefined&&item[f]!==null&&(!Number.isFinite(Number(item[f]))||Number(item[f])<1||Number(item[f])>5)))errors.push({sheet:name,row:rowNumber,field:'score',message:'Probability and impact values must be from 1 to 5.'})
      if(name==='Invoices')for(const field of ['submitted','certified','paid'])if(!Number.isFinite(Number(item[field]))||Number(item[field])<0)errors.push({sheet:name,row:rowNumber,field,message:'Invoice amounts must be zero or greater.'})
      if(name==='Invoices'&&Number(item.paid)>Number(item.certified))errors.push({sheet:name,row:rowNumber,field:'paid',message:'Paid amount cannot exceed certified amount.'})
      if(name==='Invoices'&&Number(item.certified)>Number(item.submitted))errors.push({sheet:name,row:rowNumber,field:'certified',message:'Certified amount cannot exceed submitted amount.'})
      const normalized:Row={};for(const [field,value]of Object.entries(item)){if(value instanceof Date)normalized[field]=value.toISOString().slice(0,10);else if(isRecord(value)&&'text'in value)normalized[field]=value.text;else normalized[field]=value}
      if(project)normalized.projectName=project.name
      parsed.push(normalized)
    }
    if(name==='Monthly EVM'){
      const currentRows:Row[]=next.projects.flatMap(p=>p.monthlyEvm.map(month=>({projectId:p.projectId,...month})))
      const key=(row:Row)=>`${row.projectId}:${cellString(row.month)}`
      const map=new Map<string,Row>(currentRows.map(row=>[key(row),row]))
      for(const row of parsed){const recordKey=key(row);map.set(recordKey,{...map.get(recordKey),...row,recordSource:'DEMO'});updates.push({sheet:name,key:recordKey,projectId:row.projectId})}
      for(const p of next.projects){const points=Array.from(map.values()).filter(row=>cellString(row.projectId)===p.projectId).sort((a,b)=>cellString(a.month).localeCompare(cellString(b.month)));if(points.length)p.monthlyEvm=points.map(row=>({month:cellString(row.month).slice(0,7),pv:Number(row.pv)||0,ev:Number(row.ev)||0,ac:Number(row.ac)||0}))}
    } else {
      const current=next[definition.key] as unknown as Row[],key=(row:Row)=>cellString(row.id),map=new Map<string,Row>(current.map(row=>[key(row),row]))
      for(const row of parsed){const recordKey=key(row);map.set(recordKey,{...map.get(recordKey),...row,recordSource:'DEMO'});updates.push({sheet:name,key:recordKey,projectId:row.projectId})}
      next[definition.key]=Array.from(map.values()) as never
    }
  }
  if(errors.length===0){
    for(const d of next.decisions){if(!['Not Started','In Progress','Completed'].includes(d.implementationStatus))errors.push({sheet:'Decisions',row:0,field:'implementationStatus',message:`Decision ${d.id} has invalid implementation status.`});if(!['Draft','Submitted','Under Review','Approved','Rejected','Deferred','Revision Requested'].includes(d.approvalStatus))errors.push({sheet:'Decisions',row:0,field:'approvalStatus',message:`Decision ${d.id} has invalid approval status.`})}
    for(const r of next.risks)if(r.linkedDecisionId&&!next.decisions.some(d=>d.id===r.linkedDecisionId))errors.push({sheet:'Risks',row:0,field:'linkedDecisionId',message:`Risk ${r.id} links to a decision that does not exist.`})
    for(const a of next.approvals)if(!next.decisions.some(d=>d.id===a.decisionId))errors.push({sheet:'Approvals',row:0,field:'decisionId',message:`Approval ${a.id} links to a decision that does not exist.`})
    for(const a of next.decisionActions)if(!next.decisions.some(d=>d.id===a.decisionId))errors.push({sheet:'Decision Actions',row:0,field:'decisionId',message:`Action ${a.id} links to a decision that does not exist.`})
    for(const d of next.decisions)if(d.approvalStatus==='Approved'){
      const approval=next.approvals.find(a=>a.decisionId===d.id&&a.status==='Approved'&&String(a.approver||'').trim())
      if(!approval)errors.push({sheet:'Decisions',row:0,field:'approvalStatus',message:`Approved decision ${d.id} requires a separate human approval record.`})
      else if(d.source==='AI recommendation'&&String(approval.approver).trim().toLowerCase()===String(d.owner||'').trim().toLowerCase())errors.push({sheet:'Approvals',row:0,field:'approver',message:`AI recommendation ${d.id} cannot be approved by its owner.`})
    }
    for(const d of next.decisions)d.actions=next.decisionActions.filter(action=>action.decisionId===d.id)
  }
  return {data:next,errors,updates}
}
function isRecord(value:unknown):value is Record<string,unknown>{return typeof value==='object'&&value!==null}

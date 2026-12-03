import { describe,expect,it } from 'vitest'
import { buildDemoData,summarize } from '@/lib/v13Demo'
import { makeReportingWorkbook,parseReportingWorkbook } from '@/lib/v13Workbook'

describe('XPMOAI v1.3 reporting demo',()=>{
  it('builds 30 mapped synthetic projects with traceable registers',()=>{
    const data=buildDemoData()
    expect(data.projects).toHaveLength(30)
    expect(data.projects.every(p=>p.projectId.startsWith('DEMO-P'))).toBe(true)
    expect(data.projects.every(p=>p.dataDate==='2026-11-19')).toBe(true)
    expect(data.risks).toHaveLength(60)
    expect(data.decisions).toHaveLength(45)
    expect(data.invoices).toHaveLength(90)
    expect(data.risks.every(r=>!r.linkedDecisionId||data.decisions.some(d=>d.id===r.linkedDecisionId))).toBe(true)
    expect(data.invoices.every(i=>data.projects.find(p=>p.projectId===i.projectId)?.currency===i.currency)).toBe(true)
    expect(data.projects.every(p=>p.contractValue===0&&p.lastWeekProgressReportedValue>=0&&p.progressApprovedValue>=0&&p.progressInvoicedValue>=0&&p.invoiceReceivedValue>=0)).toBe(true)
    expect(data.projects.every(p=>(p.spi===null||Number.isFinite(p.spi))&&(p.cpi===null||Number.isFinite(p.cpi)))).toBe(true)
    expect(data.projects.filter(p=>p.status==='Not Started').every(p=>p.spi===null||p.spi===0)).toBe(true)
    for(const project of data.projects){
      const invoices=data.invoices.filter(invoice=>invoice.projectId===project.projectId)
      const submitted=invoices.reduce((sum,invoice)=>sum+invoice.submitted,0),paid=invoices.reduce((sum,invoice)=>sum+invoice.paid,0)
      expect(project.progressInvoicedValue).toBe(submitted)
      expect(project.invoiceReceivedValue).toBe(paid)
      expect(project.progressInvoicedPct).toBeCloseTo(submitted/project.bac*100,2)
      expect(project.invoiceReceivedPct).toBeCloseTo(paid/project.bac*100,2)
    }
  })

  it('keeps EVM within the data date and reconciles approved decision implementation counts',()=>{
    const data=buildDemoData(),summary=summarize(data)
    for(const p of data.projects){
      expect(p.ev).toBeLessThanOrEqual(p.bac)
      expect(p.pv).toBeGreaterThanOrEqual(0)
      expect(p.ac).toBeGreaterThanOrEqual(0)
      expect(p.eac).toBeGreaterThanOrEqual(p.ac)
      expect(p.monthlyEvm.every(point=>point.month<='2026-11')).toBe(true)
      expect(p.monthlyEvm.at(-1)?.month).toBe('2026-11')
      expect(p.milestones.every(m=>!Number.isNaN(Date.parse(m.planned))&&!Number.isNaN(Date.parse(m.forecast)))).toBe(true)
    }
    expect(summary.totalDecisions).toBe(summary.implementation['Not Started']+summary.implementation['In Progress']+summary.implementation.Completed)
  })

  it('round trips a current register workbook without row errors',async()=>{
    const data=buildDemoData(),buffer=await makeReportingWorkbook(data,true)
    const result=await parseReportingWorkbook(Buffer.from(buffer),data)
    expect(result.errors).toEqual([])
    expect(result.updates.length).toBeGreaterThan(100)
    expect(result.data.projects).toHaveLength(30)
    expect(result.data.projects.every(p=>p.monthlyEvm.length===11&&p.monthlyEvm.at(-1)?.month==='2026-11')).toBe(true)
    expect(result.data.decisionActions).toHaveLength(15)
  })

  it('rejects edits that add an unmapped project ID',async()=>{
    const data=buildDemoData(),buffer=await makeReportingWorkbook(data,true)
    const ExcelJS=(await import('exceljs')).default,book=new ExcelJS.Workbook()
    await book.xlsx.load(Buffer.from(buffer))
    book.getWorksheet('Invoices')!.getRow(2).getCell(2).value='P6-UNMAPPED-001'
    const changed=await book.xlsx.writeBuffer(),result=await parseReportingWorkbook(Buffer.from(changed),data)
    expect(result.errors.some(e=>e.field==='projectId'&&e.message.includes('P6-UNMAPPED-001'))).toBe(true)
  })

  it('rejects an AI decision approved by its owner in the workbook',async()=>{
    const data=buildDemoData(),decision=data.decisions.find(item=>item.approvalStatus==='Approved')
    expect(decision).toBeDefined()
    if(!decision)return
    const existingApproval=data.approvals.find(item=>item.decisionId===decision.id&&item.status==='Approved')
    expect(existingApproval).toBeDefined()
    if(!existingApproval)return
    decision.source='AI recommendation'
    decision.owner=existingApproval.approver
    const buffer=await makeReportingWorkbook(data,true),ExcelJS=(await import('exceljs')).default,book=new ExcelJS.Workbook()
    await book.xlsx.load(Buffer.from(buffer))
    const approvals=book.getWorksheet('Approvals')!,headers=(approvals.getRow(1).values as unknown[]).slice(1).map(String)
    const decisionColumn=headers.indexOf('decisionId')+1,approverColumn=headers.indexOf('approver')+1
    const approvalRow=Array.from({length:approvals.rowCount-1},(_,index)=>index+2).find(row=>String(approvals.getRow(row).getCell(decisionColumn).value)===decision!.id)
    expect(approvalRow).toBeDefined()
    approvals.getRow(approvalRow!).getCell(approverColumn).value=decision!.owner
    const changed=await book.xlsx.writeBuffer(),result=await parseReportingWorkbook(Buffer.from(changed),data)
    expect(result.errors.some(error=>error.field==='approver'&&error.message.includes('cannot be approved by its owner'))).toBe(true)
  })

  it('requires an approval event for every decision marked approved in the workbook',async()=>{
    const data=buildDemoData(),decision=data.decisions.find(item=>item.approvalStatus==='Approved')
    expect(decision).toBeDefined()
    const buffer=await makeReportingWorkbook(data,true),ExcelJS=(await import('exceljs')).default,book=new ExcelJS.Workbook()
    await book.xlsx.load(Buffer.from(buffer))
    const approvals=book.getWorksheet('Approvals')!,headers=(approvals.getRow(1).values as unknown[]).slice(1).map(String)
    const decisionColumn=headers.indexOf('decisionId')+1,statusColumn=headers.indexOf('status')+1
    for(let row=2;row<=approvals.rowCount;row++)if(String(approvals.getRow(row).getCell(decisionColumn).value)===decision!.id)approvals.getRow(row).getCell(statusColumn).value='Rejected'
    const changed=await book.xlsx.writeBuffer(),result=await parseReportingWorkbook(Buffer.from(changed),data)
    expect(result.errors.some(error=>error.field==='approvalStatus'&&error.message.includes('requires a separate human approval record'))).toBe(true)
  })
})

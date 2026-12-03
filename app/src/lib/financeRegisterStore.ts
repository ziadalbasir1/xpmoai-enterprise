import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { DemoProject } from './v13Demo'
import { buildDemoData } from './v13Demo'
import type { FinanceDomain, FinanceRegisterRecord } from './financeRegisterSchema'

const STORE_PATH = path.join(process.cwd(), 'tmp', 'xpmoai-finance-registers.json')
const REPORTING_DATE = '2026-12-02'
let writeQueue: Promise<void> = Promise.resolve()

function makeRecord(domain: FinanceDomain, project: DemoProject, recordId: string, fields: Record<string, string>): FinanceRegisterRecord {
  return { id: `SYN-${domain}-${recordId}`, domain, projectId: project.projectId, recordId, reportingDate: REPORTING_DATE, dataDate: REPORTING_DATE, sourceSystem: 'DEMO', evidenceReference: 'SYNTHETIC DEMONSTRATION RECORD — not a source document', createdAt: `${REPORTING_DATE}T00:00:00.000Z`, createdBy: 'Synthetic demonstration data', fields: { CurrencyCode: project.currency || 'AUD', ...fields } }
}

function buildFinanceDemoRecords(): FinanceRegisterRecord[] {
  const projects = buildDemoData().projects.slice(0, 3)
  if (projects.length < 3) return []
  const [p1, p2, p3] = projects
  const rows: FinanceRegisterRecord[] = []

  rows.push(makeRecord('contracts', p1, 'DEMO-CON-01', { ContractID: 'DEMO-CON-01', ContractNumber: 'DEMO-CN-001', ContractType: 'Lump sum', OriginalContractValue: '2400000', ApprovedVariationValue: '185000', RevisedContractValue: '2585000', RetentionPercent: '5', RetentionLimit: '120000', PaymentTermsDays: '30', ContractStartDate: '2026-01-15', ContractFinishDate: '2027-02-28', RevisedContractFinishDate: '2027-03-31', ContractStatus: 'Active' }))
  rows.push(makeRecord('contracts', p2, 'DEMO-CON-02', { ContractID: 'DEMO-CON-02', ContractNumber: 'DEMO-CN-002', ContractType: 'Measure and value', OriginalContractValue: '1850000', ApprovedVariationValue: '90000', RevisedContractValue: '1940000', RetentionPercent: '5', RetentionLimit: '92500', PaymentTermsDays: '45', ContractStartDate: '2026-02-01', ContractFinishDate: '2027-04-30', ContractStatus: 'Active' }))

  rows.push(makeRecord('ipc', p1, 'DEMO-IPC-001', { IPCID: 'DEMO-IPC-001', ContractID: 'DEMO-CON-01', IPCNumber: 'IPC-001', PeriodStartDate: '2026-10-01', PeriodEndDate: '2026-10-31', SubmittedDate: '2026-11-05', CertifiedDate: '2026-11-24', SubmittedAmount: '185000', CertifiedGrossAmount: '168000', RetentionDeduction: '8400', AdvanceRecovery: '6500', OtherDeductions: '1200', NetCertifiedAmount: '151900', TaxAmount: '7595', TotalPayableAmount: '159495', IPCStatus: 'Certified' }))
  rows.push(makeRecord('ipc', p2, 'DEMO-IPC-002', { IPCID: 'DEMO-IPC-002', ContractID: 'DEMO-CON-02', IPCNumber: 'IPC-002', PeriodStartDate: '2026-10-01', PeriodEndDate: '2026-10-31', SubmittedDate: '2026-11-10', SubmittedAmount: '132000', IPCStatus: 'Under Review' }))
  rows.push(makeRecord('ipc', p3, 'DEMO-IPC-003', { IPCID: 'DEMO-IPC-003', ContractID: 'DEMO-CON-03', IPCNumber: 'IPC-003', PeriodStartDate: '2026-09-01', PeriodEndDate: '2026-09-30', SubmittedDate: '2026-10-04', CertifiedDate: '2026-10-20', SubmittedAmount: '97000', CertifiedGrossAmount: '97000', RetentionDeduction: '4850', AdvanceRecovery: '3000', OtherDeductions: '0', NetCertifiedAmount: '89150', TaxAmount: '4457.5', TotalPayableAmount: '93607.5', IPCStatus: 'Paid' }))

  rows.push(makeRecord('retention', p1, 'DEMO-RET-001', { RetentionID: 'DEMO-RET-001', ContractID: 'DEMO-CON-01', IPCID: 'DEMO-IPC-001', RetentionAmount: '8400', RetentionType: 'Progress retention', ReleaseCondition: 'Practical completion', PlannedReleaseDate: '2027-02-28', EligibleReleaseDate: '2027-03-31', ReleasedAmount: '0', OutstandingAmount: '8400', RetentionStatus: 'Held', AdvancePaymentValue: '120000', AdvanceRecoveredAmount: '45000', AdvanceOutstandingAmount: '75000' }))
  rows.push(makeRecord('retention', p2, 'DEMO-RET-002', { RetentionID: 'DEMO-RET-002', ContractID: 'DEMO-CON-02', IPCID: 'DEMO-IPC-002', RetentionAmount: '6600', RetentionType: 'Progress retention', ReleaseCondition: 'DLP commencement', PlannedReleaseDate: '2026-11-20', EligibleReleaseDate: '2026-11-30', ReleasedAmount: '0', OutstandingAmount: '6600', RetentionStatus: 'Eligible', AdvancePaymentValue: '92500', AdvanceRecoveredAmount: '37000', AdvanceOutstandingAmount: '55500' }))
  rows.push(makeRecord('retention', p3, 'DEMO-RET-003', { RetentionID: 'DEMO-RET-003', ContractID: 'DEMO-CON-03', RetentionAmount: '4850', RetentionType: 'Progress retention', ReleaseCondition: 'DLP completion', PlannedReleaseDate: '2027-01-15', EligibleReleaseDate: '2027-01-31', ReleasedAmount: '2000', OutstandingAmount: '2850', RetentionStatus: 'Partially Released', AdvancePaymentValue: '50000', AdvanceRecoveredAmount: '25000', AdvanceOutstandingAmount: '25000' }))

  rows.push(makeRecord('claims', p1, 'DEMO-CLM-001', { ClaimID: 'DEMO-CLM-001', ContractID: 'DEMO-CON-01', ClaimNumber: 'CLM-001', ClaimType: 'Extension of time and cost', ClaimDescription: 'Synthetic example of late access event', EventDate: '2026-09-10', NoticeDueDate: '2026-09-17', NoticeSubmittedDate: '', SubmissionDate: '2026-10-15', ClaimedAmount: '145000', AssessedAmount: '90000', ApprovedAmount: '0', ClaimedEOTDays: '28', ApprovedEOTDays: '0', ClaimStatus: 'Under Assessment', ProbabilityOfRecovery: '0.65', ExpectedApprovalDate: '2027-01-15', ExpectedCollectionDate: '2027-02-28' }))
  rows.push(makeRecord('claims', p2, 'DEMO-CLM-002', { ClaimID: 'DEMO-CLM-002', ContractID: 'DEMO-CON-02', ClaimNumber: 'CLM-002', ClaimType: 'Variation', ClaimDescription: 'Synthetic example of additional scope', EventDate: '2026-10-10', NoticeDueDate: '2026-10-17', NoticeSubmittedDate: '2026-10-16', SubmissionDate: '2026-11-01', ClaimedAmount: '82000', AssessedAmount: '65000', ApprovedAmount: '50000', ClaimedEOTDays: '12', ApprovedEOTDays: '7', ClaimStatus: 'Partially Approved', ProbabilityOfRecovery: '0.8', ExpectedApprovalDate: '2026-12-20', ExpectedCollectionDate: '2027-01-31' }))
  rows.push(makeRecord('claims', p3, 'DEMO-CLM-003', { ClaimID: 'DEMO-CLM-003', ContractID: 'DEMO-CON-03', ClaimNumber: 'CLM-003', ClaimType: 'Disruption', ClaimDescription: 'Synthetic example; notice not submitted', EventDate: '2026-11-01', NoticeDueDate: '2026-11-08', ClaimedAmount: '42000', ClaimedEOTDays: '5', ClaimStatus: 'Notice Due', ProbabilityOfRecovery: '0.25' }))

  const weeks = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22', '2027-03-01']
  let closing = 86000
  weeks.forEach((forecastDate, index) => {
    const inflow = [32000, 18000, 54000, 12000, 47000, 18000, 65000, 16000, 42000, 20000, 58000, 22000, 71000][index]
    const outflow = [41000, 36000, 56000, 49000, 43000, 66000, 51000, 63000, 48000, 72000, 57000, 69000, 61000][index]
    closing += inflow - outflow
    rows.push(makeRecord('cashflow', p1, `DEMO-CF-${String(index + 1).padStart(2, '0')}`, { ForecastID: `DEMO-CF-${String(index + 1).padStart(2, '0')}`, ScenarioID: 'BASE-DEMO', ForecastDate: forecastDate, OpeningCash: String(closing - inflow + outflow), CashInflow: String(inflow), CashOutflow: String(outflow), ClosingCash: String(closing), ForecastCategory: 'Forecast', ConfidenceLevel: index < 4 ? '0.9' : '0.7', ApprovalStatus: 'Under Review' }))
  })
  rows.push(makeRecord('cashflow', p1, 'DEMO-CF-DOWN', { ForecastID: 'DEMO-CF-DOWN', ScenarioID: 'DELAYED-COLLECTIONS-DEMO', ForecastDate: '2027-01-18', OpeningCash: '65000', CashInflow: '12000', CashOutflow: '71000', ClosingCash: '6000', ForecastCategory: 'Stress scenario', ConfidenceLevel: '0.5', ApprovalStatus: 'Draft' }))

  rows.push(makeRecord('payables', p1, 'DEMO-PAY-001', { PayableID: 'DEMO-PAY-001', SupplierID: 'DEMO-SUP-01', POID: 'DEMO-PO-01', SupplierInvoiceNumber: 'SUP-INV-001', InvoiceDate: '2026-10-20', DueDate: '2026-11-19', PayableAmount: '48000', PaidAmount: '0', OutstandingAmount: '48000', PaymentStatus: 'Overdue' }))
  rows.push(makeRecord('payables', p1, 'DEMO-PAY-002', { PayableID: 'DEMO-PAY-002', SupplierID: 'DEMO-SUP-02', POID: 'DEMO-PO-02', SupplierInvoiceNumber: 'SUP-INV-002', InvoiceDate: '2026-11-10', DueDate: '2026-12-12', PayableAmount: '36000', PaidAmount: '12000', OutstandingAmount: '24000', PaymentStatus: 'Partially Paid' }))
  rows.push(makeRecord('payables', p2, 'DEMO-PAY-003', { PayableID: 'DEMO-PAY-003', SupplierID: 'DEMO-SUP-03', SubcontractID: 'DEMO-SUB-01', SupplierInvoiceNumber: 'SUB-INV-001', InvoiceDate: '2026-11-18', DueDate: '2026-12-20', PayableAmount: '71000', PaidAmount: '0', OutstandingAmount: '71000', PaymentStatus: 'Approved' }))

  rows.push(makeRecord('treasury', p1, 'DEMO-TR-BANK', { TreasuryRecordType: 'Bank Balance', BankID: 'DEMO-BANK-01', CashBalance: '215000', RestrictedCash: '25000', GuaranteeStatus: 'Active' }))
  rows.push(makeRecord('treasury', p1, 'DEMO-TR-FAC', { TreasuryRecordType: 'Facility', FacilityID: 'DEMO-FAC-01', BankID: 'DEMO-BANK-01', FacilityType: 'Working capital', FacilityLimit: '500000', UtilizedAmount: '365000', AvailableAmount: '135000', InterestRate: '0.075' }))
  rows.push(makeRecord('treasury', p2, 'DEMO-TR-GUA', { TreasuryRecordType: 'Guarantee', FacilityID: 'DEMO-FAC-01', GuaranteeID: 'DEMO-GUA-01', BankID: 'DEMO-BANK-01', GuaranteeType: 'Performance bond', GuaranteeValue: '97000', CashCollateral: '19400', IssueDate: '2026-02-01', ExpiryDate: '2027-01-15', GuaranteeStatus: 'Active' }))

  rows.push(makeRecord('closeout', p1, 'DEMO-CLO-01', { CloseoutID: 'DEMO-CLO-01', HandoverDate: '2027-02-28', DLPStartDate: '2027-03-01', DLPFinishDate: '2028-02-29', OpenDefectsCount: '8', OutstandingDocumentsCount: '4', FinalAccountStatus: 'In Progress', CloseoutStatus: 'In Progress' }))
  rows.push(makeRecord('closeout', p2, 'DEMO-CLO-02', { CloseoutID: 'DEMO-CLO-02', HandoverDate: '2026-11-20', DLPStartDate: '2026-11-21', DLPFinishDate: '2027-01-15', OpenDefectsCount: '2', OutstandingDocumentsCount: '1', FinalAccountStatus: 'Submitted', CloseoutStatus: 'DLP' }))
  rows.push(makeRecord('closeout', p3, 'DEMO-CLO-03', { CloseoutID: 'DEMO-CLO-03', DLPStartDate: '2025-12-01', DLPFinishDate: '2026-12-20', OpenDefectsCount: '0', OutstandingDocumentsCount: '0', FinalAccountStatus: 'Agreed', CloseoutStatus: 'Ready for Handover' }))

  rows.push(makeRecord('budgets', p1, 'DEMO-BUD-BASE', { ScenarioID: 'BASE-DEMO', ScenarioName: 'Base workload', ReportingPeriod: '2026-12-02', ApprovedBudget: '2200000', ForecastRevenue: '2550000', ForecastCost: '2310000', TenderID: 'DEMO-TND-01', TenderValue: '850000', WinProbability: '0.45', PlannedStartDate: '2027-05-01', DecisionStatus: 'Conditional Go', ApprovalStatus: 'Under Review' }))
  rows.push(makeRecord('budgets', p2, 'DEMO-BUD-LOW', { ScenarioID: 'LOW-COLLECTIONS-DEMO', ScenarioName: 'Delayed collection stress', ReportingPeriod: '2026-12-02', ApprovedBudget: '1800000', ForecastRevenue: '1960000', ForecastCost: '2010000', TenderID: 'DEMO-TND-02', TenderValue: '1200000', WinProbability: '0.3', PlannedStartDate: '2027-04-01', DecisionStatus: 'Insufficient Data', ApprovalStatus: 'Draft' }))
  rows.push(makeRecord('budgets', p3, 'DEMO-BUD-APPROVED', { ScenarioID: 'APPROVED-DEMO', ScenarioName: 'Approved work plan', ReportingPeriod: '2026-12-02', ApprovedBudget: '1450000', ForecastRevenue: '1690000', ForecastCost: '1510000', TenderID: 'DEMO-TND-03', TenderValue: '540000', WinProbability: '0.6', PlannedStartDate: '2027-06-15', DecisionStatus: 'Go', ApprovalStatus: 'Approved' }))
  return rows
}

const demoRecords = buildFinanceDemoRecords()

export async function readFinanceRegisters(): Promise<FinanceRegisterRecord[]> {
  let stored: FinanceRegisterRecord[] = []
  try {
    const parsed = JSON.parse(await readFile(STORE_PATH, 'utf8')) as FinanceRegisterRecord[]
    if (Array.isArray(parsed)) stored = parsed
  } catch { /* A missing local store is expected on first run. */ }
  const storedIds = new Set(stored.map(row => row.id))
  return [...demoRecords.filter(row => !storedIds.has(row.id)), ...stored]
}

export async function writeFinanceRegisters(records: FinanceRegisterRecord[]) {
  writeQueue = writeQueue.then(async () => {
    await mkdir(path.dirname(STORE_PATH), { recursive: true })
    const target = `${STORE_PATH}.${process.pid}.tmp`
    await writeFile(target, JSON.stringify(records, null, 2), 'utf8')
    await rename(target, STORE_PATH)
  })
  await writeQueue
}

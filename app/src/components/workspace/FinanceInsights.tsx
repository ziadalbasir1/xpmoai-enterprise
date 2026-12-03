'use client'

import { useMemo } from 'react'
import { AlertTriangle, CircleCheck, CircleDollarSign, FileClock } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { FinanceDomain, FinanceRegisterRecord } from '@/lib/financeRegisterSchema'

type Insight = { label: string; value: string; detail: string; tone?: 'warning' | 'good' | 'neutral' }
type Signal = { title: string; detail: string; tone: 'warning' | 'good' | 'info' }
type Series = { key: string; label: string; color: string }
const palette = ['#16351f', '#caa65a', '#527a57', '#b45a50', '#64748b', '#8a6f9d']
const amountKeys: Partial<Record<FinanceDomain, Series[]>> = {
  contracts: [{ key: 'OriginalContractValue', label: 'Original contract', color: '#527a57' }, { key: 'ApprovedVariationValue', label: 'Approved variations', color: '#caa65a' }, { key: 'RevisedContractValue', label: 'Revised contract', color: '#16351f' }],
  ipc: [{ key: 'SubmittedAmount', label: 'Submitted', color: '#527a57' }, { key: 'CertifiedGrossAmount', label: 'Certified gross', color: '#caa65a' }, { key: 'TotalPayableAmount', label: 'Net payable', color: '#16351f' }],
  retention: [{ key: 'RetentionAmount', label: 'Retention deducted', color: '#527a57' }, { key: 'ReleasedAmount', label: 'Released', color: '#caa65a' }, { key: 'OutstandingAmount', label: 'Retention outstanding', color: '#16351f' }],
  claims: [{ key: 'ClaimedAmount', label: 'Claimed', color: '#527a57' }, { key: 'AssessedAmount', label: 'Assessed', color: '#caa65a' }, { key: 'ApprovedAmount', label: 'Approved', color: '#16351f' }],
  cashflow: [{ key: 'CashInflow', label: 'Forecast inflow', color: '#527a57' }, { key: 'CashOutflow', label: 'Forecast outflow', color: '#b45a50' }, { key: 'ClosingCash', label: 'Forecast closing cash', color: '#16351f' }],
  payables: [{ key: 'PayableAmount', label: 'Payables', color: '#527a57' }, { key: 'PaidAmount', label: 'Paid', color: '#caa65a' }, { key: 'OutstandingAmount', label: 'Outstanding', color: '#16351f' }],
  treasury: [{ key: 'CashBalance', label: 'Bank cash', color: '#527a57' }, { key: 'RestrictedCash', label: 'Restricted cash', color: '#caa65a' }, { key: 'AvailableAmount', label: 'Available facility', color: '#16351f' }, { key: 'GuaranteeValue', label: 'Guarantee face value', color: '#8a6f9d' }],
  closeout: [{ key: 'OpenDefectsCount', label: 'Open defects', color: '#b45a50' }, { key: 'OutstandingDocumentsCount', label: 'Outstanding documents', color: '#caa65a' }],
  budgets: [{ key: 'ApprovedBudget', label: 'Approved budget', color: '#527a57' }, { key: 'ForecastRevenue', label: 'Forecast revenue', color: '#caa65a' }, { key: 'ForecastCost', label: 'Forecast cost', color: '#16351f' }, { key: 'TenderValue', label: 'Tender value', color: '#8a6f9d' }],
}
const titles: Record<FinanceDomain, string> = {
  contracts: 'Contract position and change exposure', ipc: 'Certification progress and payment gap', retention: 'Retention release and advance recovery', claims: 'Claim status, notice control and EOT exposure', cashflow: 'Forecast liquidity by period and scenario', payables: 'Supplier payment pressure and overdue exposure', treasury: 'Cash, facility and guarantee exposure', closeout: 'Closeout readiness and outstanding obligations', budgets: 'Budget variance and tender decision outlook',
}
const amount = (row: FinanceRegisterRecord, key: string) => {
  const raw = row.fields[key]
  return raw === undefined || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw)
}
const date = (row: FinanceRegisterRecord, key: string) => {
  const raw = row.fields[key]
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const parsed = new Date(`${raw}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}
const currency = (row: FinanceRegisterRecord) => row.fields.CurrencyCode || 'Unspecified currency'
const money = (value: number, code: string) => `${code} ${new Intl.NumberFormat('en-AU', { notation: Math.abs(value) >= 1_000_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)}`
const sum = (rows: FinanceRegisterRecord[], key: string) => rows.reduce((total, row) => total + (amount(row, key) ?? 0), 0)
const byCurrency = (rows: FinanceRegisterRecord[], key: string) => {
  const groups = new Map<string, number>()
  for (const row of rows) {
    const value = amount(row, key)
    if (value !== null) groups.set(currency(row), (groups.get(currency(row)) || 0) + value)
  }
  return [...groups.entries()]
}
const displayByCurrency = (rows: FinanceRegisterRecord[], key: string) => {
  const entries = byCurrency(rows, key)
  return entries.length ? entries.map(([code, value]) => money(value, code)).join(' · ') : 'Not supplied'
}
const countStatuses = (rows: FinanceRegisterRecord[], key: string) => {
  const map = new Map<string, number>()
  rows.forEach(row => { const value = row.fields[key]; if (value) map.set(value, (map.get(value) || 0) + 1) })
  return [...map.entries()].map(([name, value]) => ({ name, value }))
}

function analyze(domain: FinanceDomain, rows: FinanceRegisterRecord[]): { insights: Insight[]; signals: Signal[]; statusKey?: string } {
  const now = new Date(); now.setUTCHours(0, 0, 0, 0)
  const withinDays = (row: FinanceRegisterRecord, key: string, days: number) => { const d = date(row, key); return d !== null && d >= now && d.getTime() <= now.getTime() + days * 86400000 }
  const overdue = (row: FinanceRegisterRecord, key: string) => { const d = date(row, key); return d !== null && d < now }
  const pendingStatusCount = (key: string, exclude: string[]) => rows.filter(row => row.fields[key] && !exclude.includes(row.fields[key])).length
  switch (domain) {
    case 'contracts': {
      const active = rows.filter(r => r.fields.ContractStatus === 'Active').length
      const endSoon = rows.filter(r => withinDays(r, 'RevisedContractFinishDate', 60) || withinDays(r, 'ContractFinishDate', 60))
      const gap = rows.filter(r => amount(r, 'OriginalContractValue') !== null && amount(r, 'RevisedContractValue') !== null && (amount(r, 'RevisedContractValue')! < amount(r, 'OriginalContractValue')! || amount(r, 'RevisedContractValue')! < sum([r], 'OriginalContractValue') + sum([r], 'ApprovedVariationValue')))
      return { statusKey: 'ContractStatus', insights: [{ label: 'Contracts tracked', value: String(rows.length), detail: `${active} active in the current filter` }, { label: 'Revised contract value', value: displayByCurrency(rows, 'RevisedContractValue'), detail: 'Grouped by currency; based on entered contract records' }, { label: 'Approved variations', value: displayByCurrency(rows, 'ApprovedVariationValue'), detail: 'Unapproved claims are kept separate' }, { label: 'Finishing within 60 days', value: String(endSoon.length), detail: 'Uses the entered finish dates', tone: endSoon.length ? 'warning' : 'good' }], signals: [endSoon.length ? { title: 'Finish dates need review', detail: `${endSoon.length} contract(s) show a finish date in the next 60 days.`, tone: 'warning' } : { title: 'No near-term finish dates found', detail: 'No contract finish date is entered within 60 days.', tone: 'good' }, gap.length ? { title: 'Contract values do not reconcile', detail: `${gap.length} record(s) have revised values inconsistent with original value plus approved changes.`, tone: 'warning' } : { title: 'Value check', detail: 'No entered value inconsistency was detected in the visible records.', tone: 'info' }] }
    }
    case 'ipc': {
      const pending = pendingStatusCount('IPCStatus', ['Paid', 'Rejected'])
      const gapRows = rows.filter(r => amount(r, 'SubmittedAmount') !== null && amount(r, 'CertifiedGrossAmount') !== null)
      const gapByCurrency = new Map<string, number>()
      gapRows.forEach(r => gapByCurrency.set(currency(r), (gapByCurrency.get(currency(r)) || 0) + (amount(r, 'SubmittedAmount')! - amount(r, 'CertifiedGrossAmount')!)))
      const lag = rows.map(r => { const a = date(r, 'SubmittedDate'), b = date(r, 'CertifiedDate'); return a && b && b >= a ? (b.getTime() - a.getTime()) / 86400000 : null }).filter((v): v is number => v !== null)
      return { statusKey: 'IPCStatus', insights: [{ label: 'IPC records', value: String(rows.length), detail: `${pending} submitted or under review` }, { label: 'Submitted', value: displayByCurrency(rows, 'SubmittedAmount'), detail: 'Gross submissions entered' }, { label: 'Certified gross', value: displayByCurrency(rows, 'CertifiedGrossAmount'), detail: 'Certified values entered' }, { label: 'Submission less certification', value: [...gapByCurrency].map(([c, v]) => money(v, c)).join(' · ') || 'Not supplied', detail: 'Difference of entered submitted and certified amounts' }], signals: [pending ? { title: 'Certification work remains open', detail: `${pending} IPC record(s) are not marked paid or rejected.`, tone: 'warning' } : { title: 'No open IPC status found', detail: 'Check that all source statuses were imported.', tone: 'good' }, lag.length ? { title: 'Certification cycle time', detail: `Average entered submission-to-certification time: ${(lag.reduce((a, b) => a + b, 0) / lag.length).toFixed(1)} days across ${lag.length} records.`, tone: 'info' } : { title: 'Certification cycle time unavailable', detail: 'Both submitted and certified dates are needed.', tone: 'info' }] }
    }
    case 'retention': {
      const eligible = rows.filter(r => r.fields.RetentionStatus === 'Eligible' || withinDays(r, 'EligibleReleaseDate', 30))
      const overdueRelease = rows.filter(r => overdue(r, 'EligibleReleaseDate') && (amount(r, 'OutstandingAmount') || 0) > 0 && !r.fields.ActualReleaseDate)
      return { statusKey: 'RetentionStatus', insights: [{ label: 'Retention outstanding', value: displayByCurrency(rows, 'OutstandingAmount'), detail: 'Entered balance; not a contract-level reconciliation' }, { label: 'Released', value: displayByCurrency(rows, 'ReleasedAmount'), detail: 'Amounts recorded as released' }, { label: 'Advance outstanding', value: displayByCurrency(rows, 'AdvanceOutstandingAmount'), detail: 'Entered unrecovered advance balance' }, { label: 'Release eligible / due soon', value: String(eligible.length), detail: 'Eligible status or date within 30 days', tone: eligible.length ? 'warning' : 'good' }], signals: [overdueRelease.length ? { title: 'Eligible retention not recorded as released', detail: `${overdueRelease.length} record(s) have passed eligibility and show an outstanding amount.`, tone: 'warning' } : { title: 'No overdue eligible retention found', detail: 'Eligibility dates and outstanding balances are checked where present.', tone: 'good' }, { title: 'Advance recovery check', detail: 'Compare advance paid, recovered, and outstanding against IPC deductions and contract terms.', tone: 'info' }] }
    }
    case 'claims': {
      const noticesDue = rows.filter(r => overdue(r, 'NoticeDueDate') && !r.fields.NoticeSubmittedDate && !['Rejected', 'Withdrawn'].includes(r.fields.ClaimStatus))
      const open = rows.filter(r => !['Approved', 'Rejected', 'Withdrawn'].includes(r.fields.ClaimStatus || ''))
      const claimedEotCount = rows.filter(r => (amount(r, 'ClaimedEOTDays') ?? 0) > 0).length, approvedEotCount = rows.filter(r => (amount(r, 'ApprovedEOTDays') ?? 0) > 0).length
      return { statusKey: 'ClaimStatus', insights: [{ label: 'Claims / variations open', value: String(open.length), detail: `${rows.length} total records in scope` }, { label: 'Claimed', value: displayByCurrency(rows, 'ClaimedAmount'), detail: 'Unapproved exposure; not included in contract value' }, { label: 'Approved', value: displayByCurrency(rows, 'ApprovedAmount'), detail: 'Approved amount entered' }, { label: 'Claims with EOT requested / approved', value: `${claimedEotCount} / ${approvedEotCount}`, detail: 'Claim counts; EOT days are shown per claim, not added together' }], signals: [noticesDue.length ? { title: 'Notice deadline passed', detail: `${noticesDue.length} claim(s) have a past notice due date and no notice-submitted date.`, tone: 'warning' } : { title: 'No overdue notice identified', detail: 'Notice due and submission dates are checked where present.', tone: 'good' }, { title: 'Recovery probability', detail: 'Probability is displayed per claim only; no probability-weighted total is inferred.', tone: 'info' }] }
    }
    case 'cashflow': {
      const groups = new Map<string, FinanceRegisterRecord[]>()
      rows.forEach(r => { const key = `${r.fields.ScenarioID || 'Unspecified scenario'} · ${currency(r)}`; groups.set(key, [...(groups.get(key) || []), r]) })
      const latest = [...groups.values()].map(group => [...group].sort((a, b) => (date(b, 'ForecastDate')?.getTime() || 0) - (date(a, 'ForecastDate')?.getTime() || 0))[0]).filter(Boolean)
      const negative = rows.filter(r => (amount(r, 'ClosingCash') ?? 0) < 0).length
      const actuals = rows.filter(r => r.fields.ForecastCategory?.toLowerCase().includes('actual'))
      return { statusKey: 'ApprovalStatus', insights: [{ label: 'Forecast periods', value: String(rows.length), detail: `${groups.size} scenario / currency group(s)` }, { label: 'Latest forecast closing', value: latest.map(r => amount(r, 'ClosingCash') === null ? 'Not supplied' : money(amount(r, 'ClosingCash')!, currency(r))).join(' · ') || 'Not supplied', detail: 'Latest entered period per scenario and currency' }, { label: 'Periods below zero', value: String(negative), detail: 'Review each scenario; this is not a funding-gap calculation', tone: negative ? 'warning' : 'good' }, { label: 'Actual-labeled rows', value: String(actuals.length), detail: 'Forecast records are not bank-reconciled actual cash' }], signals: [negative ? { title: 'Negative closing cash in forecast', detail: `${negative} entered period(s) have closing cash below zero.`, tone: 'warning' } : { title: 'No negative closing cash entered', detail: 'No negative forecast balance appears in the selected records.', tone: 'good' }, { title: 'Scenario comparison', detail: 'Filter by project and compare scenario IDs; forecast periods are not combined across scenarios.', tone: 'info' }] }
    }
    case 'payables': {
      const pastDue = rows.filter(r => overdue(r, 'DueDate') && (amount(r, 'OutstandingAmount') ?? 0) > 0)
      const dueSoon = rows.filter(r => withinDays(r, 'DueDate', 14) && (amount(r, 'OutstandingAmount') ?? 0) > 0)
      const reconcile = rows.filter(r => amount(r, 'PayableAmount') !== null && amount(r, 'PaidAmount') !== null && amount(r, 'OutstandingAmount') !== null && Math.abs(amount(r, 'PayableAmount')! - amount(r, 'PaidAmount')! - amount(r, 'OutstandingAmount')!) > 0.01)
      return { statusKey: 'PaymentStatus', insights: [{ label: 'Outstanding payables', value: displayByCurrency(rows, 'OutstandingAmount'), detail: 'Supplier and subcontractor balances entered' }, { label: 'Past due', value: `${pastDue.length} invoices · ${displayByCurrency(pastDue, 'OutstandingAmount')}`, detail: 'Due date before today with balance outstanding', tone: pastDue.length ? 'warning' : 'good' }, { label: 'Due in next 14 days', value: `${dueSoon.length} invoices · ${displayByCurrency(dueSoon, 'OutstandingAmount')}`, detail: 'Plan payment timing against approved cash forecast' }, { label: 'Payment reconciliation flags', value: String(reconcile.length), detail: 'Payable less paid should equal outstanding', tone: reconcile.length ? 'warning' : 'good' }], signals: [pastDue.length ? { title: 'Supplier payment pressure', detail: `${pastDue.length} overdue invoice(s) require review with project and cash position.`, tone: 'warning' } : { title: 'No overdue payable found', detail: 'Due dates and outstanding amounts were checked where present.', tone: 'good' }, { title: 'Cost versus cash', detail: 'Payables, costs, commitments, and cash payments remain separate measures.', tone: 'info' }] }
    }
    case 'treasury': {
      const facilities = rows.filter(r => r.fields.TreasuryRecordType === 'Facility')
      const guarantees = rows.filter(r => r.fields.TreasuryRecordType === 'Guarantee')
      const nearExpiry = guarantees.filter(r => withinDays(r, 'ExpiryDate', 60) && !['Released', 'Expired'].includes(r.fields.GuaranteeStatus))
      const overLimit = facilities.filter(r => amount(r, 'UtilizedAmount') !== null && amount(r, 'FacilityLimit') !== null && amount(r, 'UtilizedAmount')! > amount(r, 'FacilityLimit')!)
      return { statusKey: 'GuaranteeStatus', insights: [{ label: 'Cash balance', value: displayByCurrency(rows.filter(r => r.fields.TreasuryRecordType === 'Bank Balance'), 'CashBalance'), detail: 'Reconcile to bank statement before use' }, { label: 'Facility available', value: displayByCurrency(facilities, 'AvailableAmount'), detail: 'Non-cash limits are shown separately from cash' }, { label: 'Guarantee face value', value: displayByCurrency(guarantees, 'GuaranteeValue'), detail: 'Face value is not an immediate cash outflow' }, { label: 'Guarantees expiring within 60 days', value: String(nearExpiry.length), detail: 'Release and extension status needs review', tone: nearExpiry.length ? 'warning' : 'good' }], signals: [nearExpiry.length ? { title: 'Guarantee expiry action', detail: `${nearExpiry.length} active guarantee(s) expire within 60 days.`, tone: 'warning' } : { title: 'No near-term guarantee expiry found', detail: 'Expiry dates are checked where supplied.', tone: 'good' }, overLimit.length ? { title: 'Facility utilization exceeds limit', detail: `${overLimit.length} facility record(s) show utilization above facility limit.`, tone: 'warning' } : { title: 'Facility limit check', detail: 'No entered facility exceeds its stated limit.', tone: 'info' }] }
    }
    case 'closeout': {
      const dlpSoon = rows.filter(r => withinDays(r, 'DLPFinishDate', 60) && r.fields.CloseoutStatus !== 'Closed')
      const unresolvedAccount = rows.filter(r => !['Agreed', 'Closed'].includes(r.fields.FinalAccountStatus || ''))
      const defects = sum(rows, 'OpenDefectsCount'), documents = sum(rows, 'OutstandingDocumentsCount')
      return { statusKey: 'CloseoutStatus', insights: [{ label: 'Packages in scope', value: String(rows.length), detail: 'One row per entered closeout record' }, { label: 'Open defects', value: String(defects), detail: 'Counts entered in closeout records', tone: defects ? 'warning' : 'good' }, { label: 'Outstanding documents', value: String(documents), detail: 'Handover documentation still recorded as open', tone: documents ? 'warning' : 'good' }, { label: 'DLP end within 60 days', value: String(dlpSoon.length), detail: 'Review defects, final account, and securities', tone: dlpSoon.length ? 'warning' : 'good' }], signals: [unresolvedAccount.length ? { title: 'Final account still open', detail: `${unresolvedAccount.length} closeout record(s) are not marked agreed or closed.`, tone: 'warning' } : { title: 'Final account status', detail: 'All visible closeout records are marked agreed or closed.', tone: 'good' }, { title: 'Security release', detail: 'Retention and guarantees should be checked against contractual release conditions.', tone: 'info' }] }
    }
    case 'budgets': {
      const marginRows = rows.filter(r => amount(r, 'ForecastRevenue') !== null && amount(r, 'ForecastCost') !== null)
      const marginSummary = marginRows.slice(0, 4).map(r => `${r.fields.ScenarioName || r.fields.ScenarioID || r.recordId}: ${money(amount(r, 'ForecastRevenue')! - amount(r, 'ForecastCost')!, currency(r))}`).join(' · ')
      const variance = rows.filter(r => amount(r, 'ApprovedBudget') !== null && amount(r, 'ForecastCost') !== null).map(r => ({ row: r, value: amount(r, 'ForecastCost')! - amount(r, 'ApprovedBudget')! }))
      const decisions = countStatuses(rows, 'DecisionStatus')
      return { statusKey: 'DecisionStatus', insights: [{ label: 'Scenarios / tenders', value: String(rows.length), detail: `${rows.filter(r => r.fields.TenderID).length} rows include a tender ID` }, { label: 'Approved budget', value: displayByCurrency(rows, 'ApprovedBudget'), detail: 'Entered values by currency; scenario values are not combined in a cross-scenario decision' }, { label: 'Forecast revenue less cost', value: marginSummary || 'Not supplied', detail: 'Shown per scenario; not approved profit' }, { label: 'Forecast cost above budget', value: `${variance.filter(v => v.value > 0).length} record(s)`, detail: 'Forecast cost compared with approved budget', tone: variance.some(v => v.value > 0) ? 'warning' : 'good' }], signals: [variance.some(v => v.value > 0) ? { title: 'Forecast cost exceeds budget', detail: `${variance.filter(v => v.value > 0).length} scenario(s) show cost above approved budget.`, tone: 'warning' } : { title: 'No budget overrun entered', detail: 'No visible forecast cost exceeds approved budget.', tone: 'good' }, { title: 'Tender decision coverage', detail: `${decisions.reduce((total, item) => total + item.value, 0)} decision status value(s) recorded; evaluate portfolio funding before award.` , tone: 'info' }] }
    }
  }
  return { insights: [], signals: [] }
}

function chartLabel(domain: FinanceDomain, row: FinanceRegisterRecord) {
  const keys: Partial<Record<FinanceDomain, string[]>> = { contracts: ['ContractNumber', 'ContractID'], ipc: ['IPCNumber', 'IPCID'], retention: ['RetentionID', 'IPCID'], claims: ['ClaimNumber', 'ClaimID'], cashflow: ['ForecastDate', 'ForecastID'], payables: ['SupplierInvoiceNumber', 'PayableID'], treasury: ['FacilityID', 'GuaranteeID', 'BankID'], closeout: ['CloseoutID'], budgets: ['ScenarioName', 'TenderID', 'ScenarioID'] }
  return String((keys[domain] || []).map(key => row.fields[key]).find(Boolean) || row.recordId).slice(0, 18)
}

export default function FinanceInsights({ domain, records }: { domain: FinanceDomain; records: FinanceRegisterRecord[] }) {
  const result = useMemo(() => analyze(domain, records), [domain, records])
  const series = amountKeys[domain] || []
  const currencies = [...new Set(records.map(currency))]
  const chartGroups = currencies.map(code => ({ code, rows: records.filter(row => currency(row) === code) }))
  const statusData = result.statusKey ? countStatuses(records, result.statusKey) : []
  return <section className="mb-4 rounded-xl border border-[#cbd5ce] bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[.18em] text-[#9a7932]">Data insights · {records.length} records</p><h2 className="mt-1 text-lg font-black text-[#16351f]">{titles[domain]}</h2><p className="mt-1 text-xs text-slate-500">Findings use the selected project records and declared fields. Missing values remain unavailable.</p></div><span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10px] font-black uppercase text-amber-900">Synthetic demo + local review entries</span></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{result.insights.map((item, i) => <article key={`${item.label}-${i}`} className={`rounded-lg border p-3 ${item.tone === 'warning' ? 'border-amber-300 bg-amber-50' : item.tone === 'good' ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}><p className="text-[10px] font-black uppercase tracking-wide text-slate-600">{item.label}</p><p className="mt-2 break-words text-xl font-black text-[#16351f]">{item.value}</p><p className="mt-1 text-[10px] leading-4 text-slate-600">{item.detail}</p></article>)}</div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.65fr),minmax(260px,.8fr)]">
      <div className="rounded-lg border border-slate-200 p-3"><div className="mb-2 flex items-start justify-between gap-2"><div><h3 className="text-xs font-black text-[#16351f]">{domain === 'cashflow' ? 'Period cash profile' : domain === 'treasury' ? 'Treasury position by record' : domain === 'closeout' ? 'Outstanding closeout items by package' : 'Financial position by record'}</h3><p className="text-[10px] text-slate-500">Amounts are separated by currency. Up to 20 records per chart.</p></div><CircleDollarSign className="h-4 w-4 text-[#caa65a]"/></div>
        {series.some(s => records.some(row => amount(row, s.key) !== null)) ? <div className="space-y-4">{chartGroups.map(group => { const data = group.rows.slice(0, 20).map(row => { const point: Record<string, string | number> = { record: chartLabel(domain, row) }; series.forEach(s => { const v = amount(row, s.key); if (v !== null) point[s.key] = v }); return point }).filter(point => series.some(s => typeof point[s.key] === 'number')); return data.length ? <div key={group.code} className="h-[250px]"><p className="mb-1 text-[10px] font-black text-slate-600">{group.code}</p><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 28 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0"/><XAxis dataKey="record" interval={0} angle={-22} textAnchor="end" height={46} tick={{ fontSize: 9 }}/><YAxis width={62} tick={{ fontSize: 9 }}/><Tooltip formatter={(value, name) => [Number(value).toLocaleString('en-AU', { maximumFractionDigits: 2 }), series.find(s => s.key === name)?.label || String(name)]}/><Legend verticalAlign="top" height={28} formatter={value => series.find(s => s.key === value)?.label || String(value)}/>{series.map(s => <Bar key={s.key} dataKey={s.key} name={s.key} fill={s.color} radius={[3, 3, 0, 0]}/>)}</BarChart></ResponsiveContainer></div> : null })}</div> : <div className="flex h-32 items-center justify-center text-xs text-slate-500">No numeric source values are available for this chart.</div>}
      </div>
      <div className="space-y-3"><div className="rounded-lg border border-slate-200 p-3"><h3 className="text-xs font-black text-[#16351f]">Status distribution</h3>{statusData.length ? <div className="mt-2 h-[190px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={statusData} dataKey="value" nameKey="name" outerRadius={66} label={({ name, value }) => `${name}: ${value}`} labelLine={false}>{statusData.map((entry, index) => <Cell key={entry.name} fill={palette[index % palette.length]}/>)}</Pie><Tooltip/><Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: 9 }}/></PieChart></ResponsiveContainer></div> : <p className="mt-3 text-xs text-slate-500">No status values entered.</p>}</div>
        <div className="rounded-lg border border-slate-200 p-3"><h3 className="mb-2 text-xs font-black text-[#16351f]">Items requiring attention</h3><div className="space-y-2">{result.signals.map((signal, i) => { const Icon = signal.tone === 'warning' ? AlertTriangle : signal.tone === 'good' ? CircleCheck : FileClock; return <div key={`${signal.title}-${i}`} className={`flex gap-2 rounded-md p-2 ${signal.tone === 'warning' ? 'bg-amber-50 text-amber-950' : signal.tone === 'good' ? 'bg-emerald-50 text-emerald-950' : 'bg-slate-50 text-slate-700'}`}><Icon className="mt-0.5 h-3.5 w-3.5 shrink-0"/><div><p className="text-[10px] font-bold">{signal.title}</p><p className="mt-0.5 text-[10px] leading-4 opacity-80">{signal.detail}</p></div></div> })}</div></div></div>
    </div>
    <p className="mt-3 border-t border-slate-100 pt-2 text-[9px] text-slate-500">Review only: synthetic demo values and local manual entries are clearly labeled. These signals do not replace contract review, bank reconciliation, approval, or Power BI validation.</p>
  </section>
}

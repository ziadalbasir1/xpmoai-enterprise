'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, CircleDollarSign, FileCheck2, FileWarning, Landmark, PackageCheck, ShieldCheck } from 'lucide-react'
import { FINANCE_DOMAINS, type FinanceDomain, type FinanceField, type FinanceRegisterRecord } from '@/lib/financeRegisterSchema'
import FinanceInsights from '@/components/workspace/FinanceInsights'

type Project = { projectId: string; name: string; currency: string }
const PAGE: Record<FinanceDomain, { icon: typeof CircleDollarSign; subtitle: string; source: string }> = {
  contracts: { icon: FileCheck2, subtitle: 'Contract values, approved changes, payment terms, bonds and delivery dates.', source: 'Manual entries are kept in a local XPMOAI finance register.' },
  ipc: { icon: FileCheck2, subtitle: 'Track submitted and certified payment certificates, deductions, tax and payable amounts.', source: 'IPC records are separate from the existing invoice demo register.' },
  retention: { icon: CircleDollarSign, subtitle: 'Track retention held, advance recovery, release eligibility and released balances.', source: 'Enter values from approved IPCs and contract conditions; attach an evidence reference.' },
  claims: { icon: FileWarning, subtitle: 'Track notices, claim assessments, approved variations, EOT and expected recovery.', source: 'Keep claimed, assessed and approved values distinct.' },
  cashflow: { icon: CircleDollarSign, subtitle: 'Record project cash forecasts while keeping actual bank cash distinct from invoice balances.', source: 'A manual forecast does not represent a reconciled bank balance.' },
  payables: { icon: PackageCheck, subtitle: 'Track supplier commitments, invoices, due dates, payment and outstanding exposure.', source: 'Payable records are separate from Primavera actual cost and invoice receivables.' },
  treasury: { icon: Landmark, subtitle: 'Track bank balances, facilities, guarantees, collateral and expiry dates.', source: 'Enter balances only from reconciled treasury evidence.' },
  closeout: { icon: ShieldCheck, subtitle: 'Manage handover, outstanding defects, final account and defects liability period.', source: 'Use record IDs and evidence references to preserve traceability.' },
  budgets: { icon: AlertTriangle, subtitle: 'Record budget, tender and scenario assumptions for management review.', source: 'Scenario inputs are user-entered; this page does not infer forecast values.' },
}
const COMMON: FinanceField[] = [
  { name: 'recordId', label: 'Register record ID', type: 'text', required: true },
  { name: 'projectId', label: 'Project', type: 'text', required: true },
  { name: 'reportingDate', label: 'Reporting date', type: 'date', required: true },
  { name: 'dataDate', label: 'Data date', type: 'date', required: true },
  { name: 'evidenceReference', label: 'Evidence reference / file name', type: 'text' },
]
function inputType(field: FinanceField) { return field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text' }
function numericSummary(rows: FinanceRegisterRecord[], keys: string[]) {
  const currencies = new Set(rows.map(row => row.fields.CurrencyCode).filter(Boolean))
  if (currencies.size > 1) return 'Mixed currencies'
  const values = rows.flatMap(row => keys.map(key => row.fields[key]).filter(value => value !== undefined && value !== '').map(Number).filter(Number.isFinite))
  if (!values.length) return 'Not supplied'
  return values.reduce((total, value) => total + value, 0).toLocaleString('en-AU', { maximumFractionDigits: 2 })
}
function summaryKeys(domain: FinanceDomain): [string, string][] {
  const map: Record<FinanceDomain, [string, string][]> = {
    contracts: [['Original contract value', 'OriginalContractValue'], ['Revised contract value', 'RevisedContractValue']],
    ipc: [['Submitted amount', 'SubmittedAmount'], ['Net payable', 'TotalPayableAmount']],
    retention: [['Retention held', 'OutstandingAmount'], ['Advance outstanding', 'AdvanceOutstandingAmount']],
    claims: [['Claimed amount', 'ClaimedAmount'], ['Approved amount', 'ApprovedAmount']],
    cashflow: [['Cash inflow', 'CashInflow'], ['Cash outflow', 'CashOutflow']],
    payables: [['Payable amount', 'PayableAmount'], ['Outstanding amount', 'OutstandingAmount']],
    treasury: [['Guarantee value', 'GuaranteeValue'], ['Facility limit', 'FacilityLimit']],
    closeout: [['Open defects', 'OpenDefectsCount'], ['Open documents', 'OutstandingDocumentsCount']],
    budgets: [['Approved budget', 'ApprovedBudget'], ['Forecast cost', 'ForecastCost']],
  }
  return map[domain]
}
export default function EnterpriseDomainWorkspace({ domain }: { domain: FinanceDomain }) {
  const config = PAGE[domain], Icon = config.icon, definition = FINANCE_DOMAINS[domain]
  const [projects, setProjects] = useState<Project[]>([])
  const [records, setRecords] = useState<FinanceRegisterRecord[]>([])
  const [project, setProject] = useState('All')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const response = await fetch(`/api/workspace/finance-registers?domain=${domain}`, { cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not load the finance register.')
      setProjects(body.projects || []); setRecords(body.records || [])
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load the finance register.') }
    finally { setLoading(false) }
  }, [domain])
  useEffect(() => { void load() }, [load])
  const rows = useMemo(() => records.filter(row => project === 'All' || row.projectId === project), [records, project])
  const currencies = [...new Set(rows.map(row => row.fields.CurrencyCode).filter(Boolean))]
  const demoCount = rows.filter(row => row.sourceSystem === 'DEMO').length
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    const form = new FormData(event.currentTarget)
    const fields = Object.fromEntries(definition.fields.map(field => [field.name, String(form.get(field.name) || '')]))
    const payload = { domain, recordId: values.recordId || '', projectId: values.projectId || '', reportingDate: values.reportingDate || '', dataDate: values.dataDate || '', evidenceReference: values.evidenceReference || '', fields }
    try {
      const response = await fetch('/api/workspace/finance-registers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not save the record.')
      setNotice('Record saved with a manual source label and audit details.'); setValues({}); setShowForm(false); await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save the record.') }
    finally { setSaving(false) }
  }
  const fields = definition.fields.filter(field => !['Project'].includes(field.label))
  const keys = summaryKeys(domain)
  return <main className="min-h-screen bg-[#eef2f6] p-3 text-slate-800 sm:p-4 lg:p-5"><div className="mx-auto max-w-[1540px]">
    <header className="mb-4 overflow-hidden rounded-xl border border-[#d8dbe3] bg-white shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4 bg-[#16351f] px-4 py-4 text-white sm:px-5"><div className="flex items-start gap-3"><Icon className="mt-1 h-6 w-6 text-[#caa65a]"/><div><div className="text-[10px] font-black uppercase tracking-[.2em] text-[#caa65a]">XPMOAI · Commercial & finance</div><h1 className="mt-1 text-2xl font-black sm:text-3xl">{definition.label}</h1><p className="mt-1 max-w-3xl text-sm text-white/75">{config.subtitle}</p></div></div><label className="text-xs font-bold text-white">Project scope<select aria-label="Filter by project" className="mt-1 block min-w-64 rounded-lg border border-white/30 bg-white px-3 py-2 text-sm font-bold text-[#16351f]" value={project} onChange={event => setProject(event.target.value)}><option value="All">All projects</option>{projects.map(row => <option key={row.projectId} value={row.projectId}>{row.projectId} · {row.name}</option>)}</select></label></div><nav aria-label="Commercial and finance pages" className="flex flex-wrap gap-2 border-t border-slate-200 bg-white p-3"><Link className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-[#16351f]" href="/workspace/invoicing">Invoices & AR</Link>{Object.entries(FINANCE_DOMAINS).map(([key, item]) => <Link key={key} aria-current={key === domain ? 'page' : undefined} className={`rounded-lg border px-3 py-2 text-xs font-bold ${key === domain ? 'border-[#16351f] bg-[#16351f] text-white' : 'border-slate-300 text-[#16351f]'}`} href={`/workspace/${key}`}>{item.label}</Link>)}</nav></header>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</div>}{notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</div>}
    <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><b>LOCAL REVIEW DATA · {rows.length} records ({demoCount} synthetic demo)</b><p className="mt-1">{config.source} Synthetic examples are labeled DEMO and are not actual project values. New entries are labeled MANUAL and stored separately from P6, invoices and Power BI. Amounts are not added across currencies.</p></div>
    <FinanceInsights domain={domain} records={rows}/>
    <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-[10px] font-black uppercase tracking-wide text-slate-500">Records in scope</p><p className="mt-2 text-2xl font-black text-[#16351f]">{loading ? '…' : rows.length}</p><p className="mt-1 text-xs text-slate-500">Manual and synthetic records for selected project</p></article>{keys.map(([label, key]) => <article key={key} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{label} · entered values</p><p className="mt-2 text-xl font-black text-[#16351f]">{currencies.length === 1 ? `${currencies[0]} ` : ''}{numericSummary(rows, [key])}</p><p className="mt-1 text-xs text-slate-500">Entered-field total; verify currency, record status and evidence</p></article>)}</section>
    <section className="mb-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 bg-[#16351f] px-4 py-3 text-white"><h2 className="text-sm font-black">{definition.label} register</h2><button type="button" onClick={() => { setShowForm(value => !value); setError(''); setNotice('') }} className="rounded-lg bg-[#caa65a] px-3 py-2 text-xs font-black text-[#16351f]">{showForm ? 'Close entry form' : 'Add record'}</button></div>
      {showForm && <form onSubmit={save} className="border-b border-slate-200 bg-slate-50 p-4"><h3 className="mb-3 text-sm font-black text-[#16351f]">New {definition.label.toLowerCase()} record</h3><p className="mb-4 text-xs text-slate-600">Saved entries are immutable in this review version. To correct a record, add a new version ID and cite the previous record in the evidence reference.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{COMMON.map(field => <label key={field.name} className="text-xs font-bold text-slate-700">{field.label}{field.name === 'projectId' ? <select required name={field.name} value={values[field.name] || ''} onChange={event => setValues({ ...values, [field.name]: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="">Select project</option>{projects.map(item => <option key={item.projectId} value={item.projectId}>{item.projectId} · {item.name}</option>)}</select> : <input required={field.required} type={inputType(field)} value={values[field.name] || ''} onChange={event => setValues({ ...values, [field.name]: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>}</label>)}{fields.map(field => <label key={field.name} className="text-xs font-bold text-slate-700">{field.label}{field.options ? <select required={field.required} name={field.name} defaultValue="" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="">Select</option>{field.options.map(option => <option key={option}>{option}</option>)}</select> : <input name={field.name} required={field.required} type={inputType(field)} min={field.min} max={field.max} step={field.type === 'number' ? 'any' : undefined} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>}</label>)}</div><div className="mt-4 flex justify-end"><button disabled={saving} className="rounded-lg bg-[#16351f] px-5 py-2.5 text-sm font-black text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save record'}</button></div></form>}
      {loading ? <p className="p-6 text-sm text-slate-500">Loading register…</p> : rows.length === 0 ? <p className="p-6 text-sm text-slate-600">No records entered for this register yet. Use “Add record” to enter the approved source data.</p> : <div className="overflow-x-auto"><table className="min-w-full text-left text-xs"><thead className="bg-slate-100 text-[10px] uppercase text-slate-600"><tr><th className="px-3 py-3">Record</th><th className="px-3 py-3">Project</th><th className="px-3 py-3">Reporting date</th><th className="px-3 py-3">Data date</th><th className="px-3 py-3">Source</th><th className="px-3 py-3">Key entered details</th><th className="px-3 py-3">Evidence</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.id} className="align-top"><td className="whitespace-nowrap px-3 py-3 font-bold text-[#16351f]">{row.recordId}<span className="mt-1 block text-[10px] font-normal text-slate-500">by {row.createdBy || 'user'}</span></td><td className="whitespace-nowrap px-3 py-3">{row.projectId}</td><td className="whitespace-nowrap px-3 py-3">{row.reportingDate}</td><td className="whitespace-nowrap px-3 py-3">{row.dataDate}</td><td className="px-3 py-3">{row.sourceSystem}</td><td className="min-w-72 px-3 py-3">{Object.entries(row.fields).filter(([, value]) => value).slice(0, 6).map(([key, value]) => <div key={key}><b>{definition.fields.find(field => field.name === key)?.label || key}:</b> {value}</div>)}</td><td className="px-3 py-3">{row.evidenceReference || 'Not provided'}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="flex items-center gap-2 text-sm font-black text-[#16351f]"><FileCheck2 className="h-4 w-4 text-[#245231]"/>Power BI connection status</h2><p className="mt-2 text-xs leading-5 text-slate-600">These entries are not yet mapped into the Power BI model. Central Reporting must import and validate the local register source before any dashboard uses it. They do not change existing P6 or live invoice figures.</p><Link className="mt-3 inline-flex items-center gap-2 text-xs font-black text-[#245231] underline" href="/workspace/central-reporting">Open Central Reporting <ArrowRight className="h-3.5 w-3.5"/></Link></section>
  </div></main>
}

import { NextRequest, NextResponse } from 'next/server'
import { apiV13User, canWriteV13, readV13Store } from '@/lib/v13Store'
import { FINANCE_DOMAINS, type FinanceDomain, type FinanceRegisterRecord } from '@/lib/financeRegisterSchema'
import { readFinanceRegisters, writeFinanceRegisters } from '@/lib/financeRegisterStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isDomain(value: string): value is FinanceDomain { return Object.prototype.hasOwnProperty.call(FINANCE_DOMAINS, value) }
function validDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value }

export async function GET(req: NextRequest) {
  const user = await apiV13User(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  if (!canWriteV13(user)) return NextResponse.json({ error: 'Reviewer or admin access is required to view finance registers.' }, { status: 403 })
  const domain = new URL(req.url).searchParams.get('domain') || ''
  if (!isDomain(domain)) return NextResponse.json({ error: 'A valid register domain is required.' }, { status: 400 })
  const [records, demo] = await Promise.all([readFinanceRegisters(), readV13Store()])
  return NextResponse.json({ domain, projects: demo.projects.map(({ projectId, name, currency }) => ({ projectId, name, currency })), records: records.filter(row => row.domain === domain) })
}

export async function POST(req: NextRequest) {
  const user = await apiV13User(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  if (!canWriteV13(user)) return NextResponse.json({ error: 'Reviewer or admin access is required to add records.' }, { status: 403 })
  try {
    const body = await req.json() as Record<string, unknown>
    const domainText = String(body.domain || '')
    if (!isDomain(domainText)) return NextResponse.json({ error: 'A valid register domain is required.' }, { status: 400 })
    const projectId = String(body.projectId || '')
    const demo = await readV13Store()
    const project = demo.projects.find(row => row.projectId === projectId)
    if (!project) return NextResponse.json({ error: 'Choose a project from the local demonstration portfolio.' }, { status: 400 })
    const recordId = String(body.recordId || '').trim()
    const reportingDate = String(body.reportingDate || '').trim()
    const dataDate = String(body.dataDate || '').trim()
    const evidenceReference = String(body.evidenceReference || '').trim()
    const input = body.fields && typeof body.fields === 'object' && !Array.isArray(body.fields) ? body.fields as Record<string, unknown> : {}
    const fields: Record<string, string> = {}
    for (const field of FINANCE_DOMAINS[domainText].fields) {
      const raw = input[field.name]
      const value = raw === undefined || raw === null ? '' : String(raw).trim()
      if (field.required && !value) return NextResponse.json({ error: `${field.label} is required.` }, { status: 400 })
      if (value && field.type === 'date' && !validDate(value)) return NextResponse.json({ error: `${field.label} must be a valid date.` }, { status: 400 })
      if (value && field.type === 'number') {
        const number = Number(value)
        if (!Number.isFinite(number) || (field.min !== undefined && number < field.min) || (field.max !== undefined && number > field.max)) return NextResponse.json({ error: `${field.label} is outside its allowed range.` }, { status: 400 })
      }
      if (value && field.options && !field.options.includes(value)) return NextResponse.json({ error: `${field.label} has an invalid selection.` }, { status: 400 })
      fields[field.name] = value
    }
    if (!recordId || !reportingDate || !dataDate) return NextResponse.json({ error: 'Record ID, reporting date and data date are required.' }, { status: 400 })
    if (!validDate(reportingDate) || !validDate(dataDate)) return NextResponse.json({ error: 'Reporting date and data date must be valid dates.' }, { status: 400 })
    const records = await readFinanceRegisters()
    if (records.some(row => row.domain === domainText && row.projectId === projectId && row.recordId.toLowerCase() === recordId.toLowerCase())) return NextResponse.json({ error: 'That record ID already exists for this project and register. Add a new version ID to preserve the audit trail.' }, { status: 409 })
    const record: FinanceRegisterRecord = { id: `${domainText.toUpperCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, domain: domainText, projectId, recordId, reportingDate, dataDate, sourceSystem: 'MANUAL', evidenceReference, createdAt: new Date().toISOString(), createdBy: user.email, fields }
    records.unshift(record)
    await writeFinanceRegisters(records)
    return NextResponse.json({ ok: true, record }, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save the finance record.' }, { status: 400 })
  }
}

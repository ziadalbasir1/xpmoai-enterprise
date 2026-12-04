import { NextRequest, NextResponse } from 'next/server'
import { apiV13User } from '@/lib/v13Store'
import { buildDemoData } from '@/lib/v13Demo'
import { FINANCE_DOMAINS, type FinanceDomain } from '@/lib/financeRegisterSchema'
import { readFinanceRegisters } from '@/lib/financeRegisterStore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isDomain(value: string): value is FinanceDomain { return Object.prototype.hasOwnProperty.call(FINANCE_DOMAINS, value) }

export async function GET(req: NextRequest) {
  const user = await apiV13User(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  if (!['admin', 'reviewer', 'viewer'].includes(user.role)) return NextResponse.json({ error: 'You do not have access to these demonstration registers.' }, { status: 403 })
  const domain = new URL(req.url).searchParams.get('domain') || ''
  if (!isDomain(domain)) return NextResponse.json({ error: 'A valid register domain is required.' }, { status: 400 })
  const records = await readFinanceRegisters()
  const demo = buildDemoData()
  return NextResponse.json({ domain, projects: demo.projects.map(({ projectId, name, currency }) => ({ projectId, name, currency })), records: records.filter(row => row.domain === domain) })
}

export async function POST() {
  return NextResponse.json({ error: 'Finance registers are read-only demo pages. Record entry is not enabled.' }, { status: 405 })
}

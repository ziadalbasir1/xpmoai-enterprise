import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { decode } from 'next-auth/jwt'
import { cookies, headers } from 'next/headers'
import type { NextRequest } from 'next/server'
import { buildDemoData, type ReportingData } from './v13Demo'

const STORE_PATH = path.join(process.cwd(), 'tmp', 'xpmoai-v13-reporting.json')
const COOKIE_NAMES = ['__Secure-next-auth.session-token','__Host-next-auth.session-token','next-auth.session-token']
type LocalUser = { id: string; email: string; role: string }
let writeQueue: Promise<void> = Promise.resolve()
const localReviewer: LocalUser = { id: 'local-reviewer', email: 'local-reviewer@xpmoai.test', role: 'reviewer' }
function isLoopbackHost(hostname: string) { return hostname === '127.0.0.1' || hostname === 'localhost' }
function localReviewEnabled() {
  return process.env.NODE_ENV === 'development' && process.env.APP_ENV === 'development' && process.env.XPMOAI_LOCAL_REVIEW === '1'
}

async function readToken(token: string | undefined): Promise<LocalUser | null> {
  if (!token || !process.env.NEXTAUTH_SECRET) return null
  try {
    const decoded = await decode({ token, secret: process.env.NEXTAUTH_SECRET })
    if (!decoded?.email || !decoded.id) return null
    return { id: String(decoded.id), email: String(decoded.email), role: String(decoded.role || 'viewer') }
  } catch { return null }
}
export async function apiV13User(req: NextRequest) {
  if (process.env.APP_ENV !== 'development') {
    const { getSessionUser } = await import('@/lib/sessionUser')
    const user = await getSessionUser(req)
    if (!user) return null
    return { id: String(user.id), email: user.email, role: user.role }
  }
  // The dedicated review launcher binds Next.js to loopback and uses only
  // synthetic demo data. Avoid a database-backed login for that local session.
  if (localReviewEnabled() && isLoopbackHost(new URL(req.url).hostname)) return localReviewer
  for (const name of COOKIE_NAMES) {
    const user = await readToken(req.cookies.get(name)?.value)
    if (user) return user
  }
  return null
}
export async function serverV13User() {
  if (localReviewEnabled()) {
    const requestHeaders = await headers()
    const host = requestHeaders.get('host')
    try {
      if (host && isLoopbackHost(new URL(`http://${host}`).hostname)) return localReviewer
    } catch { /* fall through to the signed session check */ }
  }
  const jar = await cookies()
  for (const name of COOKIE_NAMES) {
    const user = await readToken(jar.get(name)?.value)
    if (user) return user
  }
  return null
}

function freshStore(): ReportingData { return buildDemoData() }
export async function readV13Store(): Promise<ReportingData> {
  try {
    const parsed = JSON.parse(await readFile(STORE_PATH, 'utf8')) as Partial<ReportingData>
    const base = freshStore()
    const ids = new Set(base.projects.map(p => p.projectId))
    // Persisted state may change reporting registers, but its project mapping
    // always remains inside the synthetic demo portfolio.
    const allowed = <T extends {projectId:string}>(rows: T[] | undefined) => (rows || []).filter(row => ids.has(String(row.projectId)))
    const invoices=allowed(parsed.invoices),savedProjects=new Map((parsed.projects||[]).map(project=>[project.projectId,project]))
    const projects = base.projects.map(project => {
      const saved=savedProjects.get(project.projectId)
      if(!saved)return project
      const merged={...project,...saved}
      // BAC is a budget baseline, not the contract value. The workbook has no
      // contract-value field, so keep it unknown unless a saved record supplies it.
      const contractValue=Number.isFinite(saved.contractValue)&&saved.contractValue>0?saved.contractValue:0
      const budget=Number.isFinite(merged.bac)&&merged.bac>0?merged.bac:project.bac
      const projectInvoices=invoices.filter(invoice=>invoice.projectId===project.projectId)
      const invoicedValue=projectInvoices.reduce((total,invoice)=>total+Number(invoice.submitted||0),0)
      const receivedValue=projectInvoices.reduce((total,invoice)=>total+Number(invoice.paid||0),0)
      return {...merged,contractValue,spi:Number.isFinite(saved.spi)?saved.spi:project.spi,cpi:Number.isFinite(saved.cpi)?saved.cpi:project.cpi,
        lastWeekProgressReportedPct:Number.isFinite(saved.lastWeekProgressReportedPct)?saved.lastWeekProgressReportedPct:project.lastWeekProgressReportedPct,
        lastWeekProgressReportedValue:Number.isFinite(saved.lastWeekProgressReportedValue)?saved.lastWeekProgressReportedValue:project.lastWeekProgressReportedValue,
        progressApprovedPct:Number.isFinite(saved.progressApprovedPct)?saved.progressApprovedPct:project.progressApprovedPct,
        progressApprovedValue:Number.isFinite(saved.progressApprovedValue)?saved.progressApprovedValue:project.progressApprovedValue,
        progressInvoicedValue:Math.round(invoicedValue*100)/100,progressInvoicedPct:Math.round((budget?invoicedValue/budget*100:0)*100)/100,
        invoiceReceivedValue:Math.round(receivedValue*100)/100,invoiceReceivedPct:Math.round((budget?receivedValue/budget*100:0)*100)/100}
    })
    return { projects, invoices, risks:allowed(parsed.risks), mitigations:allowed(parsed.mitigations), decisions:allowed(parsed.decisions), approvals:parsed.approvals || [], decisionActions:parsed.decisionActions || [], audit:parsed.audit || [] }
  } catch { return freshStore() }
}
export async function writeV13Store(data: ReportingData) {
  writeQueue = writeQueue.then(async () => {
    await mkdir(path.dirname(STORE_PATH), { recursive:true })
    const target = `${STORE_PATH}.${process.pid}.tmp`
    await writeFile(target, JSON.stringify(data, null, 2), 'utf8')
    await rename(target, STORE_PATH)
  })
  await writeQueue
}
export function canWriteV13(user: LocalUser) { return ['admin','reviewer'].includes(user.role) }

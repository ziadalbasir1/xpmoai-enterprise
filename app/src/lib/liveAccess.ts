/**
 * XPMO AI — Live Data Access Control
 * Per-user EPS-based access to live P6 bridge data.
 *
 * Rules:
 *  - No session            → 401
 *  - Admin role            → full access (allowed = null)
 *  - Reviewer/viewer       → only EPS ids listed in user_eps_access
 *  - No EPS rows assigned  → 403 (fail closed)
 */

import { NextRequest } from 'next/server'
import { decode } from 'next-auth/jwt'
import { query } from '@/lib/db'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export interface LiveAccessOk  { ok: true;  isAdmin: boolean; allowed: string[] | null; userId: number }
export interface LiveAccessErr { ok: false; status: number; error: string }
export type LiveAccess = LiveAccessOk | LiveAccessErr

export async function getLiveAccess(req: NextRequest): Promise<LiveAccess> {
  let email: string | null = null
  try {
    const token =
      req.cookies.get('__Secure-next-auth.session-token')?.value ||
      req.cookies.get('__Host-next-auth.session-token')?.value ||
      req.cookies.get('next-auth.session-token')?.value
    if (!token) return { ok: false, status: 401, error: 'Not authenticated. Please sign in.' }
    const decoded = await decode({ token, secret: process.env.NEXTAUTH_SECRET! })
    if (!decoded?.email) return { ok: false, status: 401, error: 'Not authenticated. Please sign in.' }
    email = decoded.email as string
  } catch {
    return { ok: false, status: 401, error: 'Not authenticated. Please sign in.' }
  }

  const users = await query<{ id: number; role: string }>(
    'SELECT id, role FROM users WHERE email = ? AND is_active = 1 LIMIT 1',
    [email]
  )
  if (!users.length) return { ok: false, status: 401, error: 'Account not found or disabled.' }

  const { id, role } = users[0]

  let allowed: string[] = []
  try {
    const rows = await query<{ eps_id: string }>(
      'SELECT eps_id FROM user_eps_access WHERE user_id = ?',
      [id]
    )
    allowed = rows.map(r => String(r.eps_id))
  } catch {
    allowed = [] // table missing → fail closed for non-admins
  }

  if (role === 'admin') {
    // Admins: no EPS rows = unrestricted; assigned rows = filtered live view (e.g. demos)
    return { ok: true, isAdmin: true, allowed: allowed.length ? allowed : null, userId: id }
  }

  if (!allowed.length) {
    return {
      ok: false,
      status: 403,
      error: 'No live data access assigned. Contact your administrator to request EPS access.',
    }
  }
  return { ok: true, isAdmin: false, allowed, userId: id }
}

/** True if epsId is within the allowed list (null allowed = admin = everything). */
export function epsAllowed(allowed: string[] | null, epsId: unknown): boolean {
  if (allowed === null) return true
  if (epsId === null || epsId === undefined || epsId === '') return false
  return allowed.includes(String(epsId))
}

export interface BridgeProject {
  projectId: number
  projectName: string
  epsId: number | string | null
  [key: string]: unknown
}

/** One node of the full recursive EPS hierarchy from the bridge. */
export interface EpsNode {
  wbsId: string
  parentWbsId: string | null
  projId: number | null
  name: string
  longName: string
  type: 'eps' | 'project'
  depth: number
  path: string
  idPath: string[]         // ancestor wbs_ids, root → self
  projectCount: number     // descendant true-project count (EPS nodes)
}

/**
 * Fetch the full EPS hierarchy (unbounded depth, recursive CTE on the bridge).
 * Includes empty EPS folders and project nodes. cache:'no-store' — a newly
 * created EPS must appear without redeploy.
 */
export async function fetchEpsNodes(nocache = false): Promise<EpsNode[]> {
  const { url, headers } = getBridgeConfig()
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  const res = await fetch(`${url}/api/eps-tree${nocache ? '?nocache=1' : ''}`, {
    headers,
    signal: AbortSignal.timeout(20_000),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Bridge ${res.status}: ${res.statusText}`)
  const data = await res.json()
  return (data.nodes || []) as EpsNode[]
}

/**
 * Expand granted EPS ids to include every descendant EPS id, so a grant on a
 * parent node covers its whole nested subtree. Falls back to the explicit
 * grants alone if the bridge is unreachable.
 */
export async function expandAllowed(allowed: string[]): Promise<Set<string>> {
  const base = new Set(allowed.map(String))
  const out  = new Set(base)
  try {
    const nodes = await fetchEpsNodes()
    for (const n of nodes) {
      if (n.type !== 'eps') continue
      if ((n.idPath || []).some(id => base.has(String(id)))) out.add(String(n.wbsId))
    }
  } catch { /* bridge offline — fail closed to explicit grants */ }
  return out
}

/** Fetch the full project list from the bridge (id → EPS mapping source). */
export async function fetchBridgeProjects(): Promise<BridgeProject[]> {
  const { url, headers } = getBridgeConfig()
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  const res = await fetch(`${url}/api/projects`, {
    headers,
    signal: AbortSignal.timeout(20_000),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Bridge ${res.status}: ${res.statusText}`)
  const data = await res.json()
  return (data.projects || []) as BridgeProject[]
}

/** Fetch ALL projects anywhere below one EPS node (recursive, any depth). */
async function fetchEpsProjects(epsId: string): Promise<BridgeProject[]> {
  const { url, headers } = getBridgeConfig()
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  try {
    const res = await fetch(`${url}/api/projects?under_wbs_id=${encodeURIComponent(epsId)}&compact=1`, {
      headers,
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    })
    if (!res.ok) return []
    const data = await res.json()
    return (data.projects || []) as BridgeProject[]
  } catch {
    return []
  }
}

/**
 * Resolve the projects a restricted user may see (by id and by short name).
 * Each allowed EPS node is resolved recursively on the bridge (under_wbs_id),
 * so grants on deep or parent EPS nodes work at any nesting depth.
 */
export async function getAllowedProjects(allowed: string[]): Promise<{
  ids: Set<string>
  names: Set<string>
  projects: BridgeProject[]
}> {
  const lists = await Promise.all(allowed.map(fetchEpsProjects))
  const seen = new Set<string>()
  const mine: BridgeProject[] = []
  for (const p of lists.flat()) {
    const key = String(p.projectId)
    if (!seen.has(key)) {
      seen.add(key)
      mine.push(p)
    }
  }
  return {
    ids:      new Set(mine.map(p => String(p.projectId))),
    names:    new Set(mine.map(p => String(p.projectName))),
    projects: mine,
  }
}

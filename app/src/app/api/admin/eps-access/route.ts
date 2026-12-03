/**
 * XPMO AI — Admin: per-user EPS access management
 * GET  ?userId=N  → { assigned: string[], groups: [{epsId, projectCount, projects, bac}], bridgeOffline? }
 * POST { userId, epsIds: string[] } → replace user's EPS assignments
 * Admin-only (same auth pattern as /api/admin/whitelist).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { decode } from 'next-auth/jwt'
import { query, execute } from '@/lib/db'
import { fetchEpsNodes } from '@/lib/liveAccess'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function expectedAdminToken() {
  return createHash('sha256')
    .update((process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025') + ':admin-panel')
    .digest('hex')
}

async function requireAdmin(req: NextRequest): Promise<{ id: number; role: string } | null> {
  const adminCookie = req.cookies.get('xpmoai-admin')?.value
  if (adminCookie && adminCookie === expectedAdminToken()) {
    return { id: 0, role: 'admin' }
  }
  try {
    const token =
      req.cookies.get('__Secure-next-auth.session-token')?.value ||
      req.cookies.get('__Host-next-auth.session-token')?.value ||
      req.cookies.get('next-auth.session-token')?.value
    if (!token) return null
    const decoded = await decode({ token, secret: process.env.NEXTAUTH_SECRET! })
    if (!decoded?.email) return null
    const users = await query<{ id: number; role: string }>(
      'SELECT id, role FROM users WHERE email = ? LIMIT 1',
      [decoded.email as string]
    )
    if (!users.length || users[0].role !== 'admin') return null
    return users[0]
  } catch { return null }
}

async function ensureTable() {
  await query(`CREATE TABLE IF NOT EXISTS user_eps_access (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    eps_id     VARCHAR(50) NOT NULL,
    eps_name   VARCHAR(255) DEFAULT NULL,
    granted_by INT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_eps (user_id, eps_id),
    INDEX idx_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
}

interface EpsGroup {
  epsId: string
  label: string          // wbs_short_name (fallback wbs_name) — never raw ids
  path: string           // breadcrumb, e.g. "ZAL123 > EPS1 > EPS2"
  depth: number
  projectCount: number   // descendant true-project count (recursive)
  projects: string[]     // descendant project names
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const userId = parseInt(searchParams.get('userId') || '0')

  try {
    await ensureTable()

    let assigned: string[] = []
    if (userId > 0) {
      const rows = await query<{ eps_id: string }>(
        'SELECT eps_id FROM user_eps_access WHERE user_id = ?', [userId])
      assigned = rows.map(r => String(r.eps_id))
    }

    // EPS hierarchy from the bridge — the SAME recursive source as the Live
    // EPS picker, so what is grantable and what is loadable always match.
    // Includes empty EPS folders (legitimate: EPS6, SECArch1) and nested nodes
    // at any depth. Graceful if bridge offline.
    let groups: EpsGroup[] = []
    let bridgeOffline = false
    try {
      const nodes = await fetchEpsNodes(true) // nocache — new EPS shows immediately
      const map = new Map<string, EpsGroup>()
      for (const n of nodes) {
        if (n.type !== 'eps') continue
        map.set(String(n.wbsId), {
          epsId:        String(n.wbsId),
          label:        n.name,
          path:         n.path,
          depth:        Number(n.depth) || 1,
          projectCount: Number(n.projectCount) || 0,
          projects:     [],
        })
      }
      for (const n of nodes) {
        if (n.type !== 'project') continue
        for (const anc of (n.idPath || []).slice(0, -1)) {
          const g = map.get(String(anc))
          if (g) g.projects.push(n.name)
        }
      }
      groups = Array.from(map.values()) // already in breadcrumb-path order
    } catch {
      bridgeOffline = true
    }

    return NextResponse.json({ assigned, groups, bridgeOffline })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: 'DB error', detail: msg }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { userId, epsIds } = await req.json()
  if (!userId || !Array.isArray(epsIds)) {
    return NextResponse.json({ error: 'userId and epsIds[] required' }, { status: 400 })
  }

  try {
    await ensureTable()
    await execute('DELETE FROM user_eps_access WHERE user_id = ?', [userId])
    for (const eps of epsIds) {
      await execute(
        'INSERT IGNORE INTO user_eps_access (user_id, eps_id, granted_by) VALUES (?, ?, ?)',
        [userId, String(eps), admin.id]
      )
    }
    return NextResponse.json({ success: true, count: epsIds.length })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: 'DB error', detail: msg }, { status: 500 })
  }
}

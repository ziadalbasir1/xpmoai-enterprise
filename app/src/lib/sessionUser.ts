/**
 * XPMO AI — Session user resolution + per-user workspace scoping.
 *
 * Workspace rule: admins see all snapshots; everyone else sees
 * demo snapshots (is_demo = 1) plus their own uploads (uploaded_by = user id).
 */

import { NextRequest } from 'next/server'
import { decode } from 'next-auth/jwt'
import { query } from '@/lib/db'

export interface SessionUser { id: number; role: string; email: string }

// ── Self-healing schema: runs once per server start ───────────────────────────
// Adds the workspace columns ONLY if they are actually missing. Checking
// information_schema first avoids the "Duplicate column" errors that were
// firing on every cold start, and stops `next build` from writing to the
// production database (the ALTER/UPDATE now run only when a column is absent).
let schemaEnsured = false
export async function ensureWorkspaceSchema(): Promise<void> {
  if (schemaEnsured) return
  schemaEnsured = true
  try {
    const wanted = [
      { table: 'users', column: 'first_access_at', ddl: 'ALTER TABLE users ADD COLUMN first_access_at DATETIME NULL AFTER access_expires_at' },
      { table: 'portfolio_snapshots', column: 'uploaded_by', ddl: 'ALTER TABLE portfolio_snapshots ADD COLUMN uploaded_by INT NULL' },
      { table: 'portfolio_snapshots', column: 'is_demo', ddl: 'ALTER TABLE portfolio_snapshots ADD COLUMN is_demo TINYINT(1) DEFAULT 0' },
    ]

    const existing = await query<{ TABLE_NAME: string; COLUMN_NAME: string }>(
      `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME IN ('users', 'portfolio_snapshots')`
    )
    const have = new Set(existing.map(r => `${r.TABLE_NAME}.${r.COLUMN_NAME}`))
    const missing = wanted.filter(w => !have.has(`${w.table}.${w.column}`))

    // Nothing to do on a normal cold start — return silently, no DB writes.
    if (missing.length === 0) return

    for (const m of missing) {
      try { await query(m.ddl) } catch { /* race: another worker added it first */ }
    }

    // One-time backfill, only when we just introduced the workspace columns.
    await query('UPDATE portfolio_snapshots SET is_demo = 1 WHERE uploaded_by IS NULL AND is_demo = 0')
    await query("UPDATE users SET access_expires_at = NULL WHERE role != 'admin' AND first_access_at IS NULL")
    await query("UPDATE users SET role = 'admin', is_active = 1, access_expires_at = NULL WHERE email = 'info@zalbasireppm.com' AND role != 'admin'")
  } catch {
    // Never let schema bootstrap break a request; allow a retry next call.
    schemaEnsured = false
  }
}

export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  try {
    await ensureWorkspaceSchema()
    const token =
      req.cookies.get('__Secure-next-auth.session-token')?.value ||
      req.cookies.get('__Host-next-auth.session-token')?.value ||
      req.cookies.get('next-auth.session-token')?.value
    if (!token) return null
    const decoded = await decode({ token, secret: process.env.NEXTAUTH_SECRET! })
    if (!decoded?.email) return null
    const users = await query<{ id: number; role: string }>(
      'SELECT id, role FROM users WHERE email = ? AND is_active = 1 LIMIT 1',
      [decoded.email as string]
    )
    if (!users.length) return null
    return { id: users[0].id, role: users[0].role, email: decoded.email as string }
  } catch {
    return null
  }
}

/**
 * SQL fragment limiting snapshot visibility for the current user.
 * Returns '' for admins. `prefix` qualifies columns when the query uses
 * a table alias (e.g. prefix = 'ps.').
 */
export function snapshotScope(
  user: SessionUser,
  prefix = ''
): { clause: string; params: number[] } {
  if (user.role === 'admin') return { clause: '', params: [] }
  return {
    clause: ` AND (${prefix}is_demo = 1 OR ${prefix}uploaded_by = ?)`,
    params: [user.id],
  }
}

/** True if this user may see/manage the given snapshot row. */
export function canSeeSnapshot(
  user: SessionUser,
  snap: { is_demo?: number | null; uploaded_by?: number | null }
): boolean {
  if (user.role === 'admin') return true
  return snap.is_demo === 1 || snap.uploaded_by === user.id
}

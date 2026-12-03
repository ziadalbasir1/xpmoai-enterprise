import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { decode } from 'next-auth/jwt'
import { query, ensureColumns } from '@/lib/db'
import { getDomainRole } from '@/lib/emailUtils'

export const dynamic = 'force-dynamic'

function expectedAdminToken() {
  return createHash('sha256')
    .update((process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025') + ':admin-panel')
    .digest('hex')
}

async function requireAdmin(req: NextRequest): Promise<{ id: number; role: string } | null> {
  // Method 1: standalone admin cookie (always works)
  const adminCookie = req.cookies.get('xpmoai-admin')?.value
  if (adminCookie && adminCookie === expectedAdminToken()) {
    return { id: 0, role: 'admin' }
  }

  // Method 2: NextAuth session (fallback)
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

function twentyFourHoursFromNow(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ')
}
function roleForEmail(email: string): string { return getDomainRole(email)?.role ?? 'viewer' }
// 24h clock starts at FIRST LOGIN (stamped in authOptions) — approval sets no expiry
function expiryForEmail(_email: string): string | null { return null }

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS beta_whitelist (
      id       INT AUTO_INCREMENT PRIMARY KEY,
      email    VARCHAR(255) NOT NULL UNIQUE,
      notes    TEXT,
      added_by INT,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  // Per-login access log — one row per login, logout_at stamped on sign-out
  await query(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id        INT AUTO_INCREMENT PRIMARY KEY,
      user_id   INT NOT NULL,
      login_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      logout_at DATETIME NULL,
      INDEX idx_user (user_id),
      INDEX idx_login (login_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  // Add all v4 columns — idempotent via information_schema check (no failed
  // ALTER attempts / "Duplicate column" log noise when they already exist)
  await ensureColumns([
    { table: 'users', column: 'organization',
      ddl: "ALTER TABLE users ADD COLUMN organization VARCHAR(255) AFTER name" },
    { table: 'users', column: 'registration_status',
      ddl: "ALTER TABLE users ADD COLUMN registration_status ENUM('pending','approved','rejected') DEFAULT 'approved' AFTER organization" },
    { table: 'users', column: 'access_expires_at',
      ddl: "ALTER TABLE users ADD COLUMN access_expires_at DATETIME NULL AFTER registration_status" },
  ])
  try {
    await query("UPDATE users SET registration_status = 'approved' WHERE registration_status IS NULL")
  } catch { /* column may be mid-migration on another worker — retry next call */ }
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  try {
    await ensureTables()
    const whitelist = await query<{ id: number; email: string; notes: string; added_at: string }>(
      'SELECT id, email, notes, added_at FROM beta_whitelist ORDER BY added_at DESC'
    )
    const pending = await query<{ id: number; name: string; email: string; organization: string; created_at: string }>(
      "SELECT id, name, email, created_at FROM users WHERE registration_status = 'pending' ORDER BY created_at DESC"
    )
    const active = await query<{ id: number; name: string; email: string; organization: string; role: string; access_expires_at: string | null; is_active: number }>(
      "SELECT id, name, email, role, access_expires_at, is_active FROM users WHERE registration_status = 'approved' ORDER BY (role = 'admin') DESC, access_expires_at ASC"
    )
    const sessions = await query<{ id: number; user_id: number; name: string; email: string; role: string; login_at: string; logout_at: string | null }>(
      `SELECT s.id, s.user_id, u.name, u.email, u.role, s.login_at, s.logout_at
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
        ORDER BY s.login_at DESC
        LIMIT 200`
    )
    return NextResponse.json({ whitelist, pending, active, sessions })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: 'DB error', detail: msg }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { email, notes } = await req.json()
  if (!email?.trim()) return NextResponse.json({ error: 'Email is required' }, { status: 400 })
  const cleanEmail = email.trim().toLowerCase()
  try {
    await query('INSERT INTO beta_whitelist (email, notes, added_by) VALUES (?, ?, ?)',
      [cleanEmail, notes ?? null, admin.id])
  } catch (err: unknown) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY')
      return NextResponse.json({ error: 'Email already in whitelist.' }, { status: 409 })
    throw err
  }
  await query(
    "UPDATE users SET is_active = 1, registration_status = 'approved', role = ?, access_expires_at = ? WHERE email = ? AND registration_status = 'pending'",
    [roleForEmail(cleanEmail), expiryForEmail(cleanEmail), cleanEmail]
  )
  return NextResponse.json({ success: true })
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { id } = await req.json()
  await query('DELETE FROM beta_whitelist WHERE id = ?', [id])
  return NextResponse.json({ success: true })
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { userId, action, email } = await req.json()
  if (!['approve', 'reject', 'renew'].includes(action))
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  if (action === 'approve') {
    const role = email ? roleForEmail(email) : 'viewer'
    // No expiry yet — the 24h clock starts when the user first logs in
    await query(
      "UPDATE users SET is_active = 1, registration_status = 'approved', role = ?, access_expires_at = NULL WHERE id = ?",
      [role, userId]
    )
  } else if (action === 'renew') {
    // Fresh 24h window starting now
    await query(
      "UPDATE users SET is_active = 1, registration_status = 'approved', access_expires_at = ? WHERE id = ?",
      [twentyFourHoursFromNow(), userId]
    )
  } else {
    await query("UPDATE users SET is_active = 0, registration_status = 'rejected' WHERE id = ?", [userId])
  }
  return NextResponse.json({ success: true })
}

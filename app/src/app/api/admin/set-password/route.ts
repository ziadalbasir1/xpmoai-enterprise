import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import bcrypt from 'bcryptjs'
import { query } from '@/lib/db'
import { getDomainRole } from '@/lib/emailUtils'

export const dynamic = 'force-dynamic'

function expectedAdminToken() {
  return createHash('sha256')
    .update((process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025') + ':admin-panel')
    .digest('hex')
}

async function requireAdmin(req: NextRequest) {
  const cookie = req.cookies.get('xpmoai-admin')?.value
  if (cookie && cookie === expectedAdminToken()) return true
  return false
}

export async function POST(req: NextRequest) {
  if (!await requireAdmin(req))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { email, password } = await req.json()
  if (!email?.trim()) return NextResponse.json({ error: 'Email required' }, { status: 400 })
  if (!password || password.length < 6)
    return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 })

  const cleanEmail = email.trim().toLowerCase()
  const passwordHash = await bcrypt.hash(password, 12)

  // Determine role from domain or default to viewer
  const domainRole = getDomainRole(cleanEmail)
  const role = domainRole?.role ?? 'viewer'
  // 24h evaluation clock starts at FIRST LOGIN (set in authOptions), not here
  const accessExpiry = null

  // Upsert: update if exists, create if not
  const existing = await query<{ id: number }>(
    'SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]
  )

  if (existing.length > 0) {
    await query(
      `UPDATE users SET password_hash = ?, is_active = 1, registration_status = 'approved',
       role = ?, access_expires_at = ?, first_access_at = NULL WHERE email = ?`,
      [passwordHash, role, accessExpiry, cleanEmail]
    )
    return NextResponse.json({ success: true, action: 'updated' })
  } else {
    // Create account using email prefix as name
    const name = cleanEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (ch: string) => ch.toUpperCase())
    await query(
      `INSERT INTO users (name, organization, email, password_hash, role, is_active, registration_status, access_expires_at)
       VALUES (?, ?, ?, ?, ?, 1, 'approved', ?)`,
      [name, 'Beta User', cleanEmail, passwordHash, role, accessExpiry]
    )
    return NextResponse.json({ success: true, action: 'created' })
  }
}

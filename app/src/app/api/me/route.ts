/**
 * XPMO AI — Current User Info
 * GET /api/me → { email, name, role, accessExpiresAt, firstAccessAt }
 * Used by the dashboard for the evaluation countdown + welcome notices.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/sessionUser'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  let accessExpiresAt: string | null = null
  let firstAccessAt: string | null = null
  let name = ''
  try {
    const rows = await query<{ name: string; access_expires_at: string | null; first_access_at: string | null }>(
      'SELECT name, access_expires_at, first_access_at FROM users WHERE id = ? LIMIT 1',
      [user.id]
    )
    if (rows.length) {
      name = rows[0].name
      accessExpiresAt = rows[0].access_expires_at
      firstAccessAt = rows[0].first_access_at
    }
  } catch {
    // first_access_at column may not exist before migration — degrade gracefully
    try {
      const rows = await query<{ name: string; access_expires_at: string | null }>(
        'SELECT name, access_expires_at FROM users WHERE id = ? LIMIT 1',
        [user.id]
      )
      if (rows.length) { name = rows[0].name; accessExpiresAt = rows[0].access_expires_at }
    } catch { /* ignore */ }
  }

  return NextResponse.json({
    email: user.email,
    name,
    role: user.role,
    accessExpiresAt,
    firstAccessAt,
  })
}

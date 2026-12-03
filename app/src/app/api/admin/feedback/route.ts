/**
 * XPMO AI — Admin: view user feedback
 * GET → { feedback: [...] } joined with user name/email/role. Admin-only.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { decode } from 'next-auth/jwt'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function expectedAdminToken() {
  return createHash('sha256')
    .update((process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025') + ':admin-panel')
    .digest('hex')
}

async function requireAdmin(req: NextRequest): Promise<boolean> {
  const adminCookie = req.cookies.get('xpmoai-admin')?.value
  if (adminCookie && adminCookie === expectedAdminToken()) return true
  try {
    const token =
      req.cookies.get('__Secure-next-auth.session-token')?.value ||
      req.cookies.get('__Host-next-auth.session-token')?.value ||
      req.cookies.get('next-auth.session-token')?.value
    if (!token) return false
    const decoded = await decode({ token, secret: process.env.NEXTAUTH_SECRET! })
    if (!decoded?.email) return false
    const users = await query<{ role: string }>(
      'SELECT role FROM users WHERE email = ? LIMIT 1', [decoded.email as string])
    return users[0]?.role === 'admin'
  } catch { return false }
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  try {
    const rows = await query(
      `SELECT f.id, f.user_id, f.overall_rating, f.usability_rating, f.performance_rating,
              f.comments, f.feature_requests, f.issues_found, f.would_recommend,
              f.created_at, f.updated_at,
              u.name, u.email, u.role
       FROM user_feedback f
       LEFT JOIN users u ON u.id = f.user_id
       ORDER BY f.updated_at DESC`
    )
    return NextResponse.json({ feedback: rows })
  } catch (err: unknown) {
    // Table may not exist yet (no feedback submitted) — return empty list
    console.error('[Admin Feedback API]', err)
    return NextResponse.json({ feedback: [] })
  }
}

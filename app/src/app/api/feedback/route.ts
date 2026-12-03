import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { decode } from 'next-auth/jwt'
import { query } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Self-healing: create the feedback table if it doesn't exist (runs once per server start)
let tableEnsured = false
async function ensureFeedbackTable(): Promise<void> {
  if (tableEnsured) return
  tableEnsured = true
  try {
    await query(`CREATE TABLE IF NOT EXISTS user_feedback (
      id                 INT AUTO_INCREMENT PRIMARY KEY,
      user_id            INT NOT NULL,
      overall_rating     INT NULL,
      usability_rating   INT NULL,
      performance_rating INT NULL,
      comments           TEXT,
      feature_requests   TEXT,
      issues_found       TEXT,
      would_recommend    TINYINT(1) NULL,
      created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at         DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  } catch (e) {
    tableEnsured = false // retry next request if creation failed
    console.error('[Feedback API] ensure table:', e)
  }
}

async function getSessionUser() {
  try {
    const cookieStore = await cookies()
    const rawToken =
      cookieStore.get('__Host-next-auth.session-token')?.value ||
      cookieStore.get('__Secure-next-auth.session-token')?.value ||
      cookieStore.get('next-auth.session-token')?.value
    if (!rawToken) return null
    const decoded = await decode({ token: rawToken, secret: process.env.NEXTAUTH_SECRET! })
    if (!decoded?.email) return null
    const users = await query<{ id: number }>(
      'SELECT id FROM users WHERE email = ? LIMIT 1', [decoded.email as string])
    return users[0] ? { id: users[0].id, email: decoded.email as string } : null
  } catch { return null }
}

export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    await ensureFeedbackTable()
    const rows = await query<{ id: number }>('SELECT id FROM user_feedback WHERE user_id = ? LIMIT 1', [user.id])
    return NextResponse.json({ hasSubmitted: rows.length > 0 })
  } catch (err: unknown) {
    console.error('[Feedback API] GET:', err)
    return NextResponse.json({ hasSubmitted: false })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    await ensureFeedbackTable()
    const body = await req.json()
    const { overall_rating, usability_rating, performance_rating,
            comments, feature_requests, issues_found, would_recommend } = body
    await query(
      `INSERT INTO user_feedback
        (user_id, overall_rating, usability_rating, performance_rating,
         comments, feature_requests, issues_found, would_recommend)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         overall_rating = VALUES(overall_rating), usability_rating = VALUES(usability_rating),
         performance_rating = VALUES(performance_rating), comments = VALUES(comments),
         feature_requests = VALUES(feature_requests), issues_found = VALUES(issues_found),
         would_recommend = VALUES(would_recommend), updated_at = NOW()`,
      [user.id, overall_rating ?? null, usability_rating ?? null,
       performance_rating ?? null, comments ?? null,
       feature_requests ?? null, issues_found ?? null,
       would_recommend === null || would_recommend === undefined ? null : (would_recommend ? 1 : 0)]
    )
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    console.error('[Feedback API] POST:', err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: `Could not save feedback: ${msg}` }, { status: 500 })
  }
}

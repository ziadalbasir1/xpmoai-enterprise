/**
 * XPMO AI — Snapshots List API
 * GET: returns snapshots visible to the current user (demo + own; admins see all)
 * DELETE: ?id=N — admins delete anything; others only their own uploads
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, snapshotScope, canSeeSnapshot } from '@/lib/sessionUser'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// group=approved,uploaded → SQL clause for the upload workspace groups
function groupClauseFor(groupParam: string | null, legacyClause: string): { clause: string; explicit: boolean } {
  if (groupParam === null) return { clause: legacyClause, explicit: false }
  const g = groupParam.split(',').map(x => x.trim()).filter(Boolean)
  const wantA = g.includes('approved')
  const wantU = g.includes('uploaded')
  if (wantA && wantU) return { clause: '1=1', explicit: true }
  if (wantU) return { clause: "(approval_status IS NULL OR approval_status != 'approved')", explicit: true }
  if (wantA) return { clause: "approval_status = 'approved'", explicit: true }
  return { clause: '1=0', explicit: true }
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  try {
    const scope = snapshotScope(user)
    const sp = new URL(req.url).searchParams

    // counts=1 → group counts for the EPS selector (Approved / Uploaded)
    if (sp.get('counts') === '1') {
      const [crows]: any = await db.execute(
        `SELECT
           SUM(CASE WHEN approval_status = 'approved' THEN 1 ELSE 0 END) AS approved,
           SUM(CASE WHEN approval_status IS NULL OR approval_status != 'approved' THEN 1 ELSE 0 END) AS uploaded
         FROM portfolio_snapshots WHERE 1=1${scope.clause}`,
        scope.params
      )
      return NextResponse.json({
        approved: Number(crows?.[0]?.approved) || 0,
        uploaded: Number(crows?.[0]?.uploaded) || 0,
      })
    }

    const grp = groupClauseFor(sp.get('group'), '1=1')
    const [rows]: any = await db.execute(
      `SELECT id, file_name, project_id, project_name, data_date,
              planned_start, scheduled_finish, must_finish_date,
              bac, bcwp, bcws, ac, eac, spi, cpi, sv, cv, vac,
              activity_count, complete_count, active_count, not_started_count,
              milestone_count, critical_count, dcma_score, delay_days, delay_status,
              cost_source, cost_pattern, has_actuals, has_costs, has_resources,
              is_baseline, currency, p6_version, created_at,
              approval_status, snapshot_type, rejection_reason,
              parent_snapshot_id, submitted_at, reviewed_at, approved_at,
              submitted_by, reviewed_by, approved_by,
              uploaded_by, is_demo
       FROM portfolio_snapshots
       WHERE ${grp.clause}${scope.clause}
       ORDER BY created_at DESC`,
      scope.params
    )
    return NextResponse.json({ snapshots: rows })
  } catch (err: unknown) {
    console.error('[Snapshots API] GET error:', err)
    return NextResponse.json({ snapshots: [] })
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'No id provided' }, { status: 400 })

    const [rows]: any = await db.execute(
      'SELECT uploaded_by, is_demo FROM portfolio_snapshots WHERE id = ?', [id])
    if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    // Admins delete anything; other users only their own (non-demo) uploads
    if (user.role !== 'admin') {
      if (!canSeeSnapshot(user, rows[0]) || rows[0].is_demo === 1) {
        return NextResponse.json({ error: 'You can only delete your own uploads.' }, { status: 403 })
      }
    }

    await db.execute('DELETE FROM portfolio_snapshots WHERE id = ?', [id])
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    console.error('[Snapshots API] DELETE error:', err)
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 })
  }
}

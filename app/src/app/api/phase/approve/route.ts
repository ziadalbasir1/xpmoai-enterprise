import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/sessionUser'
import { query } from '@/lib/db'
import { computePhaseAggregates, loadPhaseReport } from '@/lib/phaseStore'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
    const body = await req.json().catch(() => null)
    const snapshotId = Number(body?.snapshotId)
    if (!snapshotId) return NextResponse.json({ error: 'snapshotId is required.' }, { status: 400 })
    const report: any = await loadPhaseReport(snapshotId)
    const conflicts = Array.isArray(report?.sourceConflicts) ? report.sourceConflicts : []
    if (conflicts.length) {
      const ids = conflicts.map((c: any) => String(c.taskId))
      const ph = ids.map(() => '?').join(',')
      const pending = await query<any>(`SELECT COUNT(*) n FROM snapshot_phase_classification
        WHERE snapshot_id = ? AND task_id IN (${ph}) AND review_status <> 'corrected'`, [snapshotId, ...ids])
      if (Number(pending[0]?.n) > 0) return NextResponse.json({
        error: `${pending[0].n} proposed code assignments still require a recorded review decision.`
      }, { status: 409 })
    }
    const snap = await query<any>('SELECT project_id FROM portfolio_snapshots WHERE id = ? LIMIT 1', [snapshotId])
    if (!snap.length) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 })
    await computePhaseAggregates(snapshotId, snap[0].project_id || '')
    return NextResponse.json({ success: true, snapshotId,
      result: 'Approved application-side code package created.',
      p6ImportUrl: `/api/export/p6-import?snapshot=${snapshotId}` })
  } catch (e) {
    console.error('[Phase approval]', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Approval failed.' }, { status: 500 })
  }
}

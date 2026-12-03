/**
 * GET /api/phase/rollup?snapshot=N[&refresh=1]
 * Returns phase_rollup + phase_scurve rows for a snapshot. Aggregates are
 * computed on first request or explicit refresh — never implicitly on every
 * page load (config rule §3).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/sessionUser';
import { query } from '@/lib/db';
import { computePhaseAggregates } from '@/lib/phaseStore';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const snapshotId = parseInt(req.nextUrl.searchParams.get('snapshot') ?? '');
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';
  if (!snapshotId) return NextResponse.json({ error: 'snapshot parameter required' }, { status: 400 });

  let rollup = await query<any>(
    "SELECT phase, bac, bcwp, bcws, ac, activity_count, computed_at FROM phase_rollup WHERE scope='snapshot' AND snapshot_id = ?",
    [snapshotId]
  );
  if (refresh || rollup.length === 0) {
    const snap = await query<any>('SELECT project_id FROM portfolio_snapshots WHERE id = ?', [snapshotId]);
    if (!snap.length) return NextResponse.json({ error: 'snapshot not found' }, { status: 404 });
    await computePhaseAggregates(snapshotId, snap[0].project_id ?? '');
    rollup = await query<any>(
      "SELECT phase, bac, bcwp, bcws, ac, activity_count, computed_at FROM phase_rollup WHERE scope='snapshot' AND snapshot_id = ?",
      [snapshotId]
    );
  }
  const scurve = await query<any>(
    "SELECT phase, period_date, bcws_cum, bcwp_cum, remaining_bac FROM phase_scurve WHERE scope='snapshot' AND snapshot_id = ? ORDER BY phase, period_date",
    [snapshotId]
  );
  return NextResponse.json({ snapshotId, rollup, scurve });
}

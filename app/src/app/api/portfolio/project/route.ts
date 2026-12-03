/**
 * XPMO AI — Single Project Detail API
 * File: src/app/api/portfolio/project/route.ts
 * GET: ?snapshot=N returns full project detail
 */

import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getSessionUser, snapshotScope, canSeeSnapshot } from '@/lib/sessionUser';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const snapshotId = searchParams.get('snapshot');
    const scope = snapshotScope(user);

    // Get snapshot — specific or latest visible to this user
    const [snapRows]: any = snapshotId
      ? await db.execute('SELECT * FROM portfolio_snapshots WHERE id = ?', [snapshotId])
      : await db.execute(
          `SELECT * FROM portfolio_snapshots WHERE 1=1${scope.clause} ORDER BY created_at DESC LIMIT 1`,
          scope.params);

    if (!snapRows || snapRows.length === 0) {
      return NextResponse.json(null);
    }
    const snap = snapRows[0];

    // Workspace check — users only see demo data and their own uploads
    if (!canSeeSnapshot(user, snap)) {
      return NextResponse.json({ error: 'You do not have access to this snapshot.' }, { status: 403 });
    }

    // WBS breakdown
    const [wbsRows]: any = await db.execute(
      `SELECT wbs_code, wbs_name, wbs_level, activity_count, bac, bcwp, bcws, ac, eac, spi, cpi
       FROM snapshot_wbs_breakdown WHERE snapshot_id = ? ORDER BY bac DESC`,
      [snap.id]
    );

    // S-curve
    const [scurveRows]: any = await db.execute(
      `SELECT period_date as date, planned_cum as plannedCum, earned_cum as earnedCum, actual_cum as actualCum
       FROM snapshot_scurve WHERE snapshot_id = ? ORDER BY period_date ASC`,
      [snap.id]
    );

    // DCMA
    const [dcmaRows]: any = await db.execute(
      `SELECT check_id, check_name, count_val, total_val, pct_val, threshold_pct, pass_fail, description
       FROM snapshot_dcma WHERE snapshot_id = ? ORDER BY check_id ASC`,
      [snap.id]
    );

    // Insights
    const [insightRows]: any = await db.execute(
      `SELECT * FROM snapshot_insights WHERE snapshot_id = ? LIMIT 1`,
      [snap.id]
    );

    // Activities (top 500 for display — sorted by float ascending for critical first)
    const [actRows]: any = await db.execute(
      `SELECT task_id, task_code, task_name, status, type, phys_pct,
              total_float_hrs, planned_start, planned_finish,
              actual_start, actual_finish, planned_duration,
              remain_duration, bac, ac, bcwp, bcws,
              has_predecessor, has_successor, constraint_type
       FROM snapshot_activities
       WHERE snapshot_id = ?
       ORDER BY
         CASE status WHEN 'TK_Active' THEN 0 WHEN 'TK_NotStart' THEN 1 ELSE 2 END,
         total_float_hrs ASC
       LIMIT 500`,
      [snap.id]
    );

    // DCMA summary for the response
    const dcmaChecks = dcmaRows || [];
    const passes = dcmaChecks.filter((c: any) => c.pass_fail).length;
    const fails  = dcmaChecks.filter((c: any) => !c.pass_fail).length;
    const cpliCheck = dcmaChecks.find((c: any) => c.check_id === 13);
    const cpli  = cpliCheck ? Number(cpliCheck.count_val) / 100 : 1.0;

    return NextResponse.json({
      snapshot: snap,
      kpis: {
        bac:              Number(snap.bac),
        bcwp:             Number(snap.bcwp),
        bcws:             Number(snap.bcws),
        ac:               Number(snap.ac),
        eac:              Number(snap.eac),
        spi:              Number(snap.spi),
        cpi:              Number(snap.cpi),
        sv:               Number(snap.sv),
        cv:               Number(snap.cv),
        vac:              Number(snap.vac),
        activity_count:   Number(snap.activity_count),
        complete_count:   Number(snap.complete_count),
        active_count:     Number(snap.active_count),
        not_started_count: Number(snap.not_started_count),
        milestone_count:  Number(snap.milestone_count),
        critical_count:   Number(snap.critical_count),
        percent_complete: Number(snap.percent_complete),
      },
      wbsBreakdown: wbsRows,
      scurve: (scurveRows as any[]).map((s: any) => ({
        date:       new Date(s.date).toISOString().slice(0, 10),
        plannedCum: Number(s.plannedCum),
        earnedCum:  Number(s.earnedCum),
        actualCum:  Number(s.actualCum),
      })),
      dcma: {
        score:    Number(snap.dcma_score),
        passes,
        fails,
        cpli,
        checks:   dcmaChecks,
        totalActivities: Number(snap.activity_count),
      },
      insights: insightRows?.[0] || null,
      activities: actRows,
    });

  } catch (err: unknown) {
    console.error('[Project API] Error:', err);
    return NextResponse.json(null, { status: 500 });
  }
}

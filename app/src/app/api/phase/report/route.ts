/**
 * GET /api/phase/report?snapshot=N
 * Returns the stored Phase Classification (recognition) report for a snapshot,
 * plus current review counters from the classification rows (corrections may
 * have changed them since the report was stored).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/sessionUser';
import { query } from '@/lib/db';
import { loadPhaseReport } from '@/lib/phaseStore';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const snapshotId = parseInt(req.nextUrl.searchParams.get('snapshot') ?? '');
  if (!snapshotId) return NextResponse.json({ error: 'snapshot parameter required' }, { status: 400 });

  const report = await loadPhaseReport(snapshotId);
  if (!report) {
    return NextResponse.json({ available: false, snapshotId });
  }

  // Older stored reports pre-date project-title type evidence. Upgrade the
  // response non-destructively so they benefit immediately when reopened.
  if (report.projectTypeDetected === 'UNKNOWN') {
    try {
      const snapshots = await query<any>(
        'SELECT project_name, project_id FROM portfolio_snapshots WHERE id = ? LIMIT 1', [snapshotId]
      );
      const title = `${snapshots[0]?.project_name ?? ''} ${snapshots[0]?.project_id ?? ''}`.toLowerCase();
      if (/earth\s*works?|excavat|grading|cut\s*(?:and|&)\s*fill/.test(title)) {
        report.projectTypeDetected = 'EARTHWORKS';
      }
    } catch { /* non-fatal compatibility enrichment */ }
  }
  // Convert legacy code-vs-WBS disagreements into governed correction
  // proposals. WBS is authoritative, but the proposed write must be reviewed.
  const legacyConflicts = Array.isArray(report.sourceConflicts) ? report.sourceConflicts as any[] : [];
  let correctionCandidates: any[] = [];
  if (legacyConflicts.length) {
    try {
      const ids = legacyConflicts.map(c => String(c.taskId)).filter(Boolean);
      const placeholders = ids.map(() => '?').join(',');
      const rows = placeholders ? await query<any>(
        `SELECT task_id, task_code, task_name, wbs_path, bac, phase, discipline, dtype, review_status
           FROM snapshot_phase_classification
          WHERE snapshot_id = ? AND task_id IN (${placeholders})`, [snapshotId, ...ids]
      ) : [];
      const byId = new Map(rows.map(r => [String(r.task_id), r]));
      correctionCandidates = legacyConflicts.flatMap(c => {
        const row = byId.get(String(c.taskId));
        if (!row) return [];
        return [{ taskId: String(c.taskId), taskCode: row.task_code || c.taskCode,
          taskName: row.task_name, wbsPath: row.wbs_path, bac: Number(row.bac) || 0,
          currentPhase: c.codePhase, proposedPhase: c.wbsPhase,
          discipline: row.discipline || '', dtype: row.dtype || '', decisionStatus: row.review_status,
          reason: `WBS ${row.wbs_path || ''} governs the lifecycle phase` }];
      });
    } catch { /* report remains usable if enrichment fails */ }
  }
  report.sourceConflicts = [];

  let reviewOpen = 0, corrected = 0;
  try {
    const rows = await query<any>(
      `SELECT review_status, COUNT(*) AS n
         FROM snapshot_phase_classification
        WHERE snapshot_id = ? GROUP BY review_status`,
      [snapshotId]
    );
    for (const r of rows) {
      if (r.review_status === 'review') reviewOpen = Number(r.n);
      if (r.review_status === 'corrected') corrected = Number(r.n);
    }
  } catch { /* non-fatal */ }

  return NextResponse.json({ available: true, snapshotId, report: { ...report, correctionCandidates }, reviewOpen, corrected });
}

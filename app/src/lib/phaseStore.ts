/**
 * XPMO AI — Phase Intelligence store layer
 * File: src/lib/phaseStore.ts
 *
 * DB read/write for the Phase Intelligence module. All configuration
 * (dictionaries, thresholds) is read from system_config with the generated
 * code seeds as fallback, so the module works before the migration runs.
 * Aggregates (phase_rollup / phase_scurve) are computed here on approval or
 * explicit refresh — never on page load.
 */
import db, { query, execute } from './db';
import {
  ClassifierResult, ClassifierOverrides, PhaseDictionaries, Phase, Discipline, DType,
  normalizeName,
} from './wbsPhaseClassifier';
import { DEFAULT_PHASE_DICTIONARIES } from './phaseDictionaries';

// ─── Config / dictionaries ──────────────────────────────────────────────────

const DICT_KEYS: Record<keyof PhaseDictionaries, string> = {
  wbsPhase:      'wbs_phase_keywords',
  activityPhase: 'activity_phase_keywords',
  discipline:    'discipline_keywords',
  dtype:         'dtype_keywords',
  phaseVal:      'phase_value_map',
};

export async function getConfigValue(key: string): Promise<string | null> {
  try {
    const rows = await query<{ config_value: string } & Record<string, unknown>>(
      'SELECT config_value FROM system_config WHERE config_key = ?', [key]
    );
    return rows.length ? rows[0].config_value : null;
  } catch {
    return null; // table may not exist yet — callers fall back to defaults
  }
}

/** Load dictionaries from system_config; fall back to generated seeds. */
export async function loadPhaseDictionaries(): Promise<PhaseDictionaries> {
  const dicts: PhaseDictionaries = { ...DEFAULT_PHASE_DICTIONARIES };
  for (const [prop, key] of Object.entries(DICT_KEYS) as [keyof PhaseDictionaries, string][]) {
    const raw = await getConfigValue(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) (dicts as any)[prop] = parsed;
      } catch { /* keep fallback */ }
    }
  }
  return dicts;
}

// ─── Overrides ──────────────────────────────────────────────────────────────

export async function loadOverrides(projectCode: string): Promise<ClassifierOverrides> {
  const overrides: ClassifierOverrides = {
    wbsPhase: new Map(), activityPhase: new Map(),
    activityDiscipline: new Map(), activityDtype: new Map(),
  };
  try {
    const wbsRows = await query<any>(
      'SELECT norm_name, phase FROM wbs_phase_overrides WHERE project_code = ?', [projectCode]
    );
    for (const r of wbsRows) overrides.wbsPhase!.set(r.norm_name, r.phase as Phase);

    const actRows = await query<any>(
      'SELECT norm_name, phase, discipline, dtype FROM activity_phase_overrides WHERE project_code = ?',
      [projectCode]
    );
    for (const r of actRows) {
      if (r.phase)      overrides.activityPhase!.set(r.norm_name, r.phase as Phase);
      if (r.discipline) overrides.activityDiscipline!.set(r.norm_name, r.discipline as Discipline);
      if (r.dtype)      overrides.activityDtype!.set(r.norm_name, r.dtype as DType);
    }
  } catch { /* tables may not exist yet */ }
  return overrides;
}

export interface CorrectionInput {
  projectCode: string;
  kind: 'wbs' | 'activity';
  /** Raw (un-normalized) WBS or activity name the correction applies to. */
  name: string;
  phase?: Phase;
  discipline?: Discipline;
  dtype?: DType;
  userId?: number;
  /** When set, matching rows of this snapshot are updated in place. */
  snapshotId?: number;
}

/** Persist a human correction and re-apply it to the stored classification. */
export async function saveCorrection(c: CorrectionInput): Promise<{ updatedRows: number }> {
  const norm = normalizeName(c.name);
  if (c.kind === 'wbs') {
    await execute(
      `INSERT INTO wbs_phase_overrides (project_code, norm_name, phase, created_by)
       VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE phase = VALUES(phase), created_by = VALUES(created_by)`,
      [c.projectCode, norm, c.phase ?? 'OTH', c.userId ?? null]
    );
  } else {
    await execute(
      `INSERT INTO activity_phase_overrides (project_code, norm_name, phase, discipline, dtype, created_by)
       VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE
         phase = COALESCE(VALUES(phase), phase),
         discipline = COALESCE(VALUES(discipline), discipline),
         dtype = COALESCE(VALUES(dtype), dtype),
         created_by = VALUES(created_by)`,
      [c.projectCode, norm, c.phase ?? null, c.discipline ?? null, c.dtype ?? null, c.userId ?? null]
    );
  }

  let updatedRows = 0;
  if (c.snapshotId) {
    const sets: string[] = ["source = 'override'", 'confidence = 100', "review_status = 'corrected'"];
    const vals: (string | number)[] = [];
    if (c.phase)      { sets.push('phase = ?');      vals.push(c.phase); }
    if (c.discipline) { sets.push('discipline = ?'); vals.push(c.discipline); }
    if (c.dtype !== undefined) { sets.push('dtype = ?'); vals.push(c.dtype); }
    if (c.kind === 'activity') {
      const res = await execute(
        `UPDATE snapshot_phase_classification SET ${sets.join(', ')}
         WHERE snapshot_id = ? AND LOWER(task_name) = LOWER(?)`,
        [...vals, c.snapshotId, c.name]
      );
      updatedRows = res.affectedRows;
    } else {
      // WBS correction: re-point every activity inheriting from that node name
      const res = await execute(
        `UPDATE snapshot_phase_classification SET ${sets.join(', ')}
         WHERE snapshot_id = ? AND source IN ('wbs_inherited','review_queue') AND wbs_path LIKE ?`,
        [...vals, c.snapshotId, `%${c.name}%`]
      );
      updatedRows = res.affectedRows;
    }
  }
  return { updatedRows };
}

// ─── Classification persistence ─────────────────────────────────────────────

/** Store a full classification result for a snapshot (replaces prior rows). */
export async function storeClassification(
  snapshotId: number,
  result: ClassifierResult
): Promise<void> {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM snapshot_phase_classification WHERE snapshot_id = ?', [snapshotId]);

    // wbs_path per wbsId from the result's WBS list
    const nameById = new Map(result.wbs.map(w => [w.wbsId, w.name] as [string, string]));

    const rows = result.activities.map(a => [
      snapshotId, a.taskId, a.taskCode,
      (a.taskName || '').slice(0, 500),
      a.wbsId,
      (nameById.get(a.wbsId) || '').slice(0, 1000),
      a.phase, a.discipline, a.dtype || '',
      a.source, a.confidence, (a.evidence || '').slice(0, 255),
      a.source === 'review_queue' ? 'review' : a.source === 'override' ? 'corrected' : 'ok',
      a.bac,
    ]);
    // chunked bulk insert (large schedules)
    for (let i = 0; i < rows.length; i += 1000) {
      await conn.query(
        `INSERT INTO snapshot_phase_classification
          (snapshot_id, task_id, task_code, task_name, wbs_id, wbs_path,
           phase, discipline, dtype, source, confidence, evidence, review_status, bac)
         VALUES ?`,
        [rows.slice(i, i + 1000)]
      );
    }

    // Level anomalies → additional quality flag on the existing insights row
    // (additive JSON append; no schema or behaviour change for other modules).
    const anomalies = result.report.levelAnomalies;
    if (anomalies.length) {
      const flag = `Phase Intelligence: ${anomalies.length} WBS level anomal${anomalies.length === 1 ? 'y' : 'ies'} ` +
        `(expected phase at L4+ or phase missing) — see the Phase Classification Report.`;
      const [ins]: any = await conn.execute(
        'SELECT quality_flags FROM snapshot_insights WHERE snapshot_id = ? LIMIT 1', [snapshotId]
      );
      if (Array.isArray(ins) && ins.length) {
        let flags: string[] = [];
        try {
          const raw = ins[0].quality_flags;
          flags = typeof raw === 'string' ? JSON.parse(raw) : (raw ?? []);
        } catch { flags = []; }
        if (!flags.includes(flag)) {
          flags.push(flag);
          await conn.execute(
            'UPDATE snapshot_insights SET quality_flags = ? WHERE snapshot_id = ?',
            [JSON.stringify(flags), snapshotId]
          );
        }
      }
    }

    // Persist the full recognition report for later reads (directory panel)
    await conn.execute(
      `INSERT INTO snapshot_phase_report (snapshot_id, report) VALUES (?,?)
       ON DUPLICATE KEY UPDATE report = VALUES(report)`,
      [snapshotId, JSON.stringify(result.report)]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Load the stored recognition report for a snapshot (null when absent). */
export async function loadPhaseReport(snapshotId: number): Promise<Record<string, unknown> | null> {
  try {
    const rows = await query<any>(
      'SELECT report FROM snapshot_phase_report WHERE snapshot_id = ?', [snapshotId]
    );
    if (!rows.length) return null;
    const raw = rows[0].report;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

// ─── Aggregates (computed on approval / explicit refresh) ───────────────────

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

/** Linear day-weighted monthly spread of a value across a date window. */
function spreadMonthly(value: number, start: string | Date | null, finish: string | Date | null, acc: Map<string, number>): void {
  if (!value || !start) return;
  const s = new Date(start);
  const f = finish ? new Date(finish) : s;
  if (isNaN(s.getTime()) || isNaN(f.getTime())) return;
  const totalMs = Math.max(f.getTime() - s.getTime(), 1);
  let cur = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1));
  while (cur.getTime() <= f.getTime()) {
    const next = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
    const winStart = Math.max(s.getTime(), cur.getTime());
    const winEnd = Math.min(f.getTime(), next.getTime());
    const share = Math.max(winEnd - winStart, 0) / totalMs;
    if (share > 0) {
      const k = monthKey(cur);
      acc.set(k, (acc.get(k) ?? 0) + value * share);
    }
    cur = next;
  }
}

/**
 * Recompute phase_rollup + phase_scurve for a snapshot from the stored
 * classification joined with snapshot_activities EVM values.
 */
export async function computePhaseAggregates(snapshotId: number, projectCode: string): Promise<void> {
  const rows = await query<any>(
    `SELECT c.phase, a.bac, a.bcwp, a.bcws, a.ac,
            a.planned_start, a.planned_finish, a.actual_start, a.actual_finish
       FROM snapshot_phase_classification c
       JOIN snapshot_activities a
         ON a.snapshot_id = c.snapshot_id
        AND (CONVERT(a.task_id USING utf8mb4) COLLATE utf8mb4_unicode_ci) = c.task_id
      WHERE c.snapshot_id = ?`,
    [snapshotId]
  );

  const byPhase = new Map<string, { bac: number; bcwp: number; bcws: number; ac: number; n: number;
    planAcc: Map<string, number>; earnAcc: Map<string, number> }>();
  for (const r of rows) {
    if (!byPhase.has(r.phase)) {
      byPhase.set(r.phase, { bac: 0, bcwp: 0, bcws: 0, ac: 0, n: 0, planAcc: new Map(), earnAcc: new Map() });
    }
    const p = byPhase.get(r.phase)!;
    const bac = Number(r.bac) || 0, bcwp = Number(r.bcwp) || 0;
    p.bac += bac; p.bcwp += bcwp; p.bcws += Number(r.bcws) || 0; p.ac += Number(r.ac) || 0; p.n++;
    spreadMonthly(bac, r.planned_start, r.planned_finish, p.planAcc);
    spreadMonthly(bcwp, r.actual_start ?? r.planned_start, r.actual_finish ?? r.planned_finish, p.earnAcc);
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute("DELETE FROM phase_rollup  WHERE scope='snapshot' AND snapshot_id = ?", [snapshotId]);
    await conn.execute("DELETE FROM phase_scurve  WHERE scope='snapshot' AND snapshot_id = ?", [snapshotId]);

    const rollupRows: any[] = [];
    const scurveRows: any[] = [];
    byPhase.forEach((p, phase) => {
      rollupRows.push(['snapshot', snapshotId, projectCode, phase, p.bac, p.bcwp, p.bcws, p.ac, p.n]);
      const months = Array.from(new Set([...p.planAcc.keys(), ...p.earnAcc.keys()])).sort();
      let planCum = 0, earnCum = 0;
      for (const m of months) {
        planCum += p.planAcc.get(m) ?? 0;
        earnCum += p.earnAcc.get(m) ?? 0;
        scurveRows.push(['snapshot', snapshotId, projectCode, phase, m,
          Math.round(planCum * 100) / 100,
          Math.round(earnCum * 100) / 100,
          Math.round((p.bac - earnCum) * 100) / 100]);
      }
    });
    if (rollupRows.length) {
      await conn.query(
        `INSERT INTO phase_rollup (scope, snapshot_id, project_code, phase, bac, bcwp, bcws, ac, activity_count)
         VALUES ?`, [rollupRows]);
    }
    if (scurveRows.length) {
      await conn.query(
        `INSERT INTO phase_scurve (scope, snapshot_id, project_code, phase, period_date, bcws_cum, bcwp_cum, remaining_bac)
         VALUES ?`, [scurveRows]);
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

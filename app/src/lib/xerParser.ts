/**
 * XPMO AI — XER Parser v2
 * File: src/lib/xerParser.ts
 *
 * Fixes in v2:
 *   - Project name: reads proj_short_name + WBS project node name (not empty proj_url)
 *   - WBS rollup: groups at Level 2 (phases) not Level 0 (root)
 *   - Baseline detection: checks actual presence of actuals/costs, not SPI/CPI
 *   - DCMA 14-point checks computed from parsed data
 *   - Schedule insights computed locally (no external AI)
 *   - Currency: USD default
 *   - Cost pattern detection: real / placeholder ($1/unit) / none
 */

import {
  parseCalendar, fallbackCalendar, spreadActivityCost, P6Calendar,
} from './scurveSpread';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface ParsedXER {
  project:    ProjectMeta;
  wbsTree:    WBSNode[];
  activities: Activity[];
  evm:        EVMSummary;
  wbsEVM:     WBSEVMRow[];
  scurveData: SCurvePoint[];
  dcma:       DCMAResult;
  insights:   ScheduleInsights;
  warnings:   string[];
}

export interface ProjectMeta {
  id:               string;
  name:             string;
  dataDate:         string;
  plannedStart:     string;
  scheduledFinish:  string;
  mustFinishDate:   string;
  delayDays:        number;
  p6Version:        string;
  exportDate:       string;
  currency:         string;
}

export interface WBSNode {
  wbsId:    string;
  code:     string;
  name:     string;
  parentId: string | null;
  level:    number;
}

export interface Activity {
  taskId:          string;
  clndrId:         string;
  taskCode:        string;
  taskName:        string;
  wbsId:           string;
  status:          string;
  type:            string;
  physPct:         number;
  plannedStart:    string;
  plannedFinish:   string;
  actualStart:     string;
  actualFinish:    string;
  earlyStart:      string;
  earlyFinish:     string;
  lateStart:       string;
  lateFinish:      string;
  totalFloat:      number;
  plannedDuration: number;
  actualDuration:  number;
  remainDuration:  number;
  constraintType:  string;
  constraintDate:  string;
  hasPredecessor:  boolean;
  hasSuccessor:    boolean;
  bac:   number;
  ac:    number;
  rc:    number;
  bcwp:  number;
  bcws:  number;
}

export interface EVMSummary {
  bac:              number;
  bcwp:             number;
  bcws:             number;
  ac:               number;
  eac:              number;
  spi:              number;
  cpi:              number;
  sv:               number;
  cv:               number;
  vac:              number;
  projectCount:     number;
  activityCount:    number;
  completeCount:    number;
  activeCount:      number;
  notStartedCount:  number;
  milestoneCount:   number;
  criticalCount:    number;
  costSource:       'TASKRSRC' | 'TASK_EXPENSE' | 'PROJWBS' | 'MIXED' | 'NONE';
  costPattern:      'real' | 'placeholder' | 'none';
  hasActuals:       boolean;
  hasCosts:         boolean;
  hasResources:     boolean;
  isBaseline:       boolean;
}

export interface WBSEVMRow {
  wbsCode:       string;
  wbsName:       string;
  level:         number;
  activityCount: number;
  bac:           number;
  bcwp:          number;
  bcws:          number;
  ac:            number;
  eac:           number;
  spi:           number;
  cpi:           number;
}

export interface SCurvePoint {
  date:        string;
  plannedCum:  number;
  earnedCum:   number;
  actualCum:   number;
}

// ─── DCMA 14-Point ─────────────────────────────────────────────────────────

export interface DCMACheck {
  id:          number;
  name:        string;
  count:       number;
  total:       number;
  pct:         number;
  threshold:   number;  // % threshold for pass
  pass:        boolean;
  description: string;
}

export interface DCMAResult {
  checks:       DCMACheck[];
  score:        number;   // 0–100 overall pass rate
  passes:       number;
  fails:        number;
  cpli:         number;
  totalActivities: number;
}

// ─── Schedule Insights ─────────────────────────────────────────────────────

export interface ScheduleInsights {
  fileType:        'baseline' | 'live' | 'early';
  hasActuals:      boolean;
  hasCosts:        boolean;
  hasResources:    boolean;
  costPattern:     'real' | 'placeholder' | 'none';
  delayDays:       number;
  delayStatus:     'on-time' | 'at-risk' | 'delayed' | 'unknown';
  evmNarrative:    string;
  criticalChain:   string;
  riskFlags:       string[];
  qualityFlags:    string[];
  recommendation:  string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function parseXERTables(content: string): Record<string, { fields: string[]; rows: Record<string, string>[] }> {
  const tables: Record<string, { fields: string[]; rows: Record<string, string>[] }> = {};
  let currentTable = '';
  let currentFields: string[] = [];
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    if (line.startsWith('%T\t')) {
      currentTable = line.slice(3).trim();
      tables[currentTable] = { fields: [], rows: [] };
      currentFields = [];
    } else if (line.startsWith('%F\t') && currentTable) {
      currentFields = line.slice(3).split('\t');
      tables[currentTable].fields = currentFields;
    } else if (line.startsWith('%R\t') && currentTable && currentFields.length) {
      const vals = line.slice(3).split('\t');
      const row: Record<string, string> = {};
      currentFields.forEach((fi, i) => { row[fi] = vals[i] ?? ''; });
      tables[currentTable].rows.push(row);
    }
  }
  return tables;
}

function parseDate(val: string | undefined): string {
  if (!val || val.trim() === '') return '';
  const d = new Date(val.replace(' ', 'T'));
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function f(val: string | undefined): number {
  if (!val || val.trim() === '') return 0;
  const n = parseFloat(val);
  return isNaN(n) ? 0 : n;
}

function daysBetween(a: string, b: string): number {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

function pct(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
}

// ─── Main Parser ───────────────────────────────────────────────────────────

export function parseXER(content: string): ParsedXER {
  const warnings: string[] = [];
  const tables = parseXERTables(content);

  // ── 1. Header ───────────────────────────────────────────────────────────
  const headerLine = content.split('\n')[0] ?? '';
  const headerParts = headerLine.split('\t');
  const p6Version = headerParts[1] ?? 'unknown';
  const exportDate = parseDate(headerParts[2] ?? '');

  if (!tables['PROJECT'] || tables['PROJECT'].rows.length === 0) {
    throw new Error('XER file is missing the PROJECT table — file may be corrupt.');
  }

  const proj = tables['PROJECT'].rows[0];
  const dataDate       = parseDate(proj['last_recalc_date']);
  const plannedStart   = parseDate(proj['plan_start_date']);
  const scheduledFinish = parseDate(proj['scd_end_date']);
  const mustFinishDate = parseDate(proj['must_fin_date']);
  const delayDays      = mustFinishDate && scheduledFinish
    ? daysBetween(mustFinishDate, scheduledFinish) : 0;

  // ── FIX 1: Project name — use proj_short_name, NOT proj_url (often empty)
  // Also look for the WBS project node whose wbs_short_name matches proj_short_name
  const wbsRows = tables['PROJWBS']?.rows ?? [];
  const projShortName = proj['proj_short_name'] ?? '';

  // Find the project-level WBS node (proj_node_flag = 'Y' or parent matches project)
  const projWbsNode = wbsRows.find(w =>
    w['proj_node_flag'] === 'Y' && w['parent_wbs_id'] !== ''
  ) ?? wbsRows.find(w => w['wbs_short_name'] === projShortName);

  const projectName = projWbsNode?.['wbs_name']
    || proj['proj_short_name']
    || 'Unknown Project';

  // ── 2. WBS Tree ─────────────────────────────────────────────────────────
  const wbsMap = new Map<string, WBSNode>();
  for (const w of wbsRows) {
    wbsMap.set(w['wbs_id'], {
      wbsId:    w['wbs_id'],
      code:     w['wbs_short_name'] ?? '',
      name:     w['wbs_name'] ?? '',
      parentId: w['parent_wbs_id'] || null,
      level:    0,
    });
  }

  // Compute levels iteratively (avoid recursion depth issues on large files)
  function getLevel(id: string): number {
    let level = 0;
    let current = wbsMap.get(id);
    const visited = new Set<string>();
    while (current && current.parentId && !visited.has(current.wbsId)) {
      visited.add(current.wbsId);
      level++;
      current = wbsMap.get(current.parentId);
    }
    return level;
  }
  wbsMap.forEach((node, id) => { node.level = getLevel(id); });

  const wbsTree = Array.from(wbsMap.values());

  // ── 3. Predecessor/Successor sets for DCMA ──────────────────────────────
  const taskPredRows = tables['TASKPRED']?.rows ?? [];
  const hasPred = new Set<string>();
  const hasSucc = new Set<string>();
  for (const r of taskPredRows) {
    hasPred.add(r['task_id']);
    hasSucc.add(r['pred_task_id']);
  }

  // ── 4. Cost extraction from TASKRSRC ────────────────────────────────────
  const taskBac = new Map<string, number>();
  const taskAC  = new Map<string, number>();
  const taskRC  = new Map<string, number>();
  const taskrsrcRows = tables['TASKRSRC']?.rows ?? [];
  let taskrsrcHasCosts = false;
  let costRateSum = 0;
  let rateCount = 0;

  for (const ra of taskrsrcRows) {
    const tid = ra['task_id'];
    if (!tid) continue;
    const bac = f(ra['target_cost']);
    const ac  = f(ra['act_reg_cost']) + f(ra['act_ot_cost']);
    const rc  = f(ra['remain_cost']);
    taskBac.set(tid, (taskBac.get(tid) ?? 0) + bac);
    taskAC.set(tid,  (taskAC.get(tid)  ?? 0) + ac);
    taskRC.set(tid,  (taskRC.get(tid)  ?? 0) + rc);
    if (bac > 0) taskrsrcHasCosts = true;
    const rate = f(ra['cost_per_qty']);
    if (rate > 0) { costRateSum += rate; rateCount++; }
  }

  // Detect placeholder rates ($1/unit) — per skill §4 Pattern B
  const avgRate = rateCount > 0 ? costRateSum / rateCount : 0;
  const isPlaceholderRate = rateCount > 0 && Math.abs(avgRate - 1.0) < 0.01;

  // ── 5. Activities ────────────────────────────────────────────────────────
  const taskRows = tables['TASK']?.rows ?? [];
  const activities: Activity[] = [];
  let taskExpHasCosts = false;
  let anyActuals = false;
  let anyProgress = false;

  for (const t of taskRows) {
    const tid = t['task_id'];
    const expBac = f(t['target_expense_cost']);
    const expAC  = f(t['act_expense_cost']);
    const expRC  = f(t['remain_expense_cost']);
    if (expBac > 0) taskExpHasCosts = true;

    const bac = (taskBac.get(tid) ?? 0) + expBac;
    const ac  = (taskAC.get(tid)  ?? 0) + expAC;
    const rc  = (taskRC.get(tid)  ?? 0) + expRC;
    const physPct = f(t['phys_complete_pct']);
    const status  = t['status_code'] ?? 'TK_NotStart';
    const pd = f(t['target_drtn_hr_cnt']);
    const ad = f(t['act_drtn_hr_cnt']);

    // ── FIX 3: Detect actuals from actual data presence, not SPI/CPI
    const actualStart  = parseDate(t['act_start_date']);
    const actualFinish = parseDate(t['act_end_date']);
    if (actualStart || actualFinish) anyActuals = true;
    if (physPct > 0 || status === 'TK_Complete' || status === 'TK_Active') {
      if (physPct > 0 || actualStart) anyProgress = true;
    }

    let bcwp = (physPct / 100) * bac;
    // Planned Value (BCWS): time-phase BAC between planned dates up to the data
    // date — the standard PV formula. (P6's own SPI uses the assigned baseline,
    // which is NOT exported in the XER, so PV must be derived from plan dates.)
    const pvStart  = parseDate(t['target_start_date']);
    const pvFinish = parseDate(t['target_end_date']);
    let bcws = 0;
    if (dataDate && pvStart && pvFinish && pvFinish > pvStart) {
      if (dataDate >= pvFinish) {
        bcws = bac;
      } else if (dataDate > pvStart) {
        const totalMs   = new Date(pvFinish).getTime() - new Date(pvStart).getTime();
        const elapsedMs = new Date(dataDate).getTime() - new Date(pvStart).getTime();
        bcws = totalMs > 0 ? (elapsedMs / totalMs) * bac : 0;
      }
    } else if (status === 'TK_Complete') {
      bcws = bac;
    } else if (status === 'TK_Active' && pd > 0) {
      bcws = Math.min(ad / pd, 1.0) * bac;
    }

    activities.push({
      taskId:          tid,
      clndrId:         t['clndr_id'] ?? '',
      taskCode:        t['task_code'] ?? '',
      taskName:        t['task_name'] ?? '',
      wbsId:           t['wbs_id'] ?? '',
      status,
      type:            t['task_type'] ?? '',
      physPct,
      plannedStart:    parseDate(t['target_start_date']),
      plannedFinish:   parseDate(t['target_end_date']),
      actualStart,
      actualFinish,
      earlyStart:      parseDate(t['early_start_date']),
      earlyFinish:     parseDate(t['early_end_date']),
      lateStart:       parseDate(t['late_start_date']),
      lateFinish:      parseDate(t['late_end_date']),
      totalFloat:      f(t['total_float_hr_cnt']),
      plannedDuration: pd,
      actualDuration:  ad,
      remainDuration:  f(t['remain_drtn_hr_cnt']),
      constraintType:  t['cstr_type'] ?? '',
      constraintDate:  parseDate(t['cstr_date']),
      hasPredecessor:  hasPred.has(tid),
      hasSuccessor:    hasSucc.has(tid),
      bac, ac, rc, bcwp, bcws,
    });
  }

  // ── 6. Cost source & baseline detection ─────────────────────────────────
  let costSource: EVMSummary['costSource'] = 'NONE';
  if (taskrsrcHasCosts && taskExpHasCosts) costSource = 'MIXED';
  else if (taskrsrcHasCosts) costSource = 'TASKRSRC';
  else if (taskExpHasCosts)  costSource = 'TASK_EXPENSE';
  else {
    costSource = 'PROJWBS';
    // PROJWBS fallback — distribute equally
    const wbsBac = new Map<string, number>();
    for (const w of wbsRows) {
      const v = f(w['orig_cost']);
      if (v > 0) wbsBac.set(w['wbs_id'], v);
    }
    const wbsActCount = new Map<string, number>();
    for (const act of activities) {
      wbsActCount.set(act.wbsId, (wbsActCount.get(act.wbsId) ?? 0) + 1);
    }
    for (const act of activities) {
      const total = wbsBac.get(act.wbsId) ?? 0;
      const count = wbsActCount.get(act.wbsId) ?? 1;
      if (total > 0) {
        act.bac  = total / count;
        act.bcwp = (act.physPct / 100) * act.bac;
        act.bcws = 0;
        if (dataDate && act.plannedStart && act.plannedFinish && act.plannedFinish > act.plannedStart) {
          if (dataDate >= act.plannedFinish) {
            act.bcws = act.bac;
          } else if (dataDate > act.plannedStart) {
            const totalMs   = new Date(act.plannedFinish).getTime() - new Date(act.plannedStart).getTime();
            const elapsedMs = new Date(dataDate).getTime() - new Date(act.plannedStart).getTime();
            act.bcws = totalMs > 0 ? (elapsedMs / totalMs) * act.bac : 0;
          }
        } else if (act.status === 'TK_Complete') act.bcws = act.bac;
        else if (act.status === 'TK_Active' && act.plannedDuration > 0)
          act.bcws = Math.min(act.actualDuration / act.plannedDuration, 1.0) * act.bac;
      }
    }
  }

  const hasResources = taskrsrcRows.length > 0;
  const hasCosts     = taskrsrcHasCosts || taskExpHasCosts;
  const hasActuals   = anyActuals;
  const costPattern: EVMSummary['costPattern'] =
    !hasCosts ? 'none' : isPlaceholderRate ? 'placeholder' : 'real';

  // Baseline: no actuals AND no progress — per your correction
  const isBaseline = !hasActuals && !anyProgress;

  if (isBaseline) {
    warnings.push(
      `No actual dates or progress found — this appears to be a pure baseline schedule. ` +
      `EVM metrics will show zero. Schedule insights and DCMA checks are still valid.`
    );
  }

  if (isPlaceholderRate && hasCosts) {
    warnings.push(
      `Resource cost rate is $1.00/unit — BAC represents labour hours, not USD. ` +
      `Real cost data is likely tracked in a separate cost control system.`
    );
  }

  // ── 7. EVM Summary ──────────────────────────────────────────────────────
  const evmActivities = activities.filter(a => a.type !== 'TT_LOE' && a.type !== 'TT_WBS');
  const milestones    = activities.filter(a => a.type === 'TT_Mile' || a.type === 'TT_FinMile');
  const criticalActs  = evmActivities.filter(a => a.totalFloat === 0 && a.status !== 'TK_Complete');

  let totalBAC=0, totalBCWP=0, totalBCWS=0, totalAC=0, totalRC=0;
  let completeCount=0, activeCount=0, notStartedCount=0;

  for (const a of evmActivities) {
    totalBAC  += a.bac;
    totalBCWP += a.bcwp;
    totalBCWS += a.bcws;
    totalAC   += a.ac;
    totalRC   += a.rc;
    if (a.status === 'TK_Complete') completeCount++;
    else if (a.status === 'TK_Active') activeCount++;
    else notStartedCount++;
  }

  const totalEAC = totalAC + totalRC;
  const spi = totalBCWS > 0 ? totalBCWP / totalBCWS : 0;
  const cpi = totalAC   > 0 ? totalBCWP / totalAC   : 0;
  const projectCount = tables['PROJECT']?.rows.length ?? 1;

  const evm: EVMSummary = {
    bac: totalBAC, bcwp: totalBCWP, bcws: totalBCWS, ac: totalAC, eac: totalEAC,
    spi: Math.round(spi * 1000) / 1000,
    cpi: Math.round(cpi * 1000) / 1000,
    sv: totalBCWP - totalBCWS,
    cv: totalBCWP - totalAC,
    vac: totalBAC - totalEAC,
    projectCount, activityCount: evmActivities.length,
    completeCount, activeCount, notStartedCount,
    milestoneCount: milestones.length,
    criticalCount:  criticalActs.length,
    costSource, costPattern, hasActuals, hasCosts, hasResources, isBaseline,
  };

  // ── FIX 2: WBS EVM rollup at Level 2 (phases), not Level 0 (root) ──────
  // Per skill §3: Level 0 = root container, Level 1 = project node,
  // Level 2 = phases/disciplines — this is where the project story lives
  function getL2WBS(wbsId: string): WBSNode | null {
    let node = wbsMap.get(wbsId);
    if (!node) return null;
    // Walk up until we reach level 2 (or as high as available above 0)
    while (node && node.level > 2 && node.parentId) {
      node = wbsMap.get(node.parentId);
    }
    // If the project only has 1 level, return what we have
    return node ?? null;
  }

  const wbsEVMMap = new Map<string, {
    node: WBSNode; bac: number; bcwp: number; bcws: number; ac: number; rc: number; count: number;
  }>();

  for (const a of evmActivities) {
    const l2 = getL2WBS(a.wbsId);
    if (!l2) continue;
    const key = l2.wbsId;
    if (!wbsEVMMap.has(key)) {
      wbsEVMMap.set(key, { node: l2, bac: 0, bcwp: 0, bcws: 0, ac: 0, rc: 0, count: 0 });
    }
    const row = wbsEVMMap.get(key)!;
    row.bac   += a.bac;
    row.bcwp  += a.bcwp;
    row.bcws  += a.bcws;
    row.ac    += a.ac;
    row.rc    += a.rc;
    row.count += 1;
  }

  const wbsEVM: WBSEVMRow[] = Array.from(wbsEVMMap.values())
    .sort((a, b) => b.bac - a.bac)
    .map(r => ({
      wbsCode:       r.node.code,
      wbsName:       r.node.name,
      level:         r.node.level,
      activityCount: r.count,
      bac:           r.bac,
      bcwp:          r.bcwp,
      bcws:          r.bcws,
      ac:            r.ac,
      eac:           r.ac + r.rc,
      spi:           r.bcws > 0 ? Math.round((r.bcwp / r.bcws) * 1000) / 1000 : 0,
      cpi:           r.ac   > 0 ? Math.round((r.bcwp / r.ac)   * 1000) / 1000 : 0,
    }));

  // ── 8. S-Curve ──────────────────────────────────────────────────────────
  // ── 8. S-Curve — working-day cost spread (replicates P6 time-phasing) ─────
  // Each activity's cost is distributed across the months it spans, weighted by
  // the working days (per its own calendar) in each month — instead of being
  // lumped onto a single date. Planned spreads over the planned window; earned
  // and actual spread over the actual window (→ data date for in-progress).
  const calMap = new Map<string, P6Calendar>();
  for (const c of (tables['CALENDAR']?.rows ?? [])) {
    const cp = parseCalendar(c['clndr_data']);
    const hasWork = cp.ok && cp.work.some(Boolean);
    calMap.set(c['clndr_id'], hasWork ? cp : fallbackCalendar());
  }
  const fbCal = fallbackCalendar();

  const plannedAcc = new Map<string, number>();
  const earnedAcc  = new Map<string, number>();
  const actualAcc  = new Map<string, number>();
  for (const a of evmActivities) {
    const cal = calMap.get(a.clndrId) ?? fbCal;
    if (a.bac > 0) {
      spreadActivityCost(a.bac, a.plannedStart, a.plannedFinish || a.plannedStart, cal, plannedAcc);
    }
    const eStart  = a.actualStart  || a.plannedStart;
    const eFinish = a.actualFinish || dataDate || a.plannedFinish || a.plannedStart || a.actualStart;
    if (a.bcwp > 0) spreadActivityCost(a.bcwp, eStart, eFinish, cal, earnedAcc);
    if (a.ac   > 0) spreadActivityCost(a.ac,   eStart, eFinish, cal, actualAcc);
  }
  const allMonths = new Set<string>([
    ...plannedAcc.keys(), ...earnedAcc.keys(), ...actualAcc.keys(),
  ]);
  const sortedMonths = Array.from(allMonths).sort();
  let cumPlanned = 0, cumEarned = 0, cumActual = 0;
  const scurveData: SCurvePoint[] = sortedMonths.map(m => {
    cumPlanned += plannedAcc.get(m) || 0;
    cumEarned  += earnedAcc.get(m)  || 0;
    cumActual  += actualAcc.get(m)  || 0;
    return {
      date:       `${m}-01`,
      plannedCum: Math.round(cumPlanned * 100) / 100,
      earnedCum:  Math.round(cumEarned  * 100) / 100,
      actualCum:  Math.round(cumActual  * 100) / 100,
    };
  });

  // ── 9. DCMA 14-Point ─────────────────────────────────────────────────────
  const dcma = computeDCMA(activities, taskPredRows, dataDate, plannedStart, scheduledFinish, mustFinishDate);

  // ── 10. Schedule Insights (local, no external AI) ────────────────────────
  const insights = computeInsights(
    evm, dcma, activities, wbsEVM,
    dataDate, plannedStart, scheduledFinish, mustFinishDate,
    delayDays
  );

  const project: ProjectMeta = {
    id:              projShortName,
    name:            projectName,
    dataDate,
    plannedStart,
    scheduledFinish,
    mustFinishDate,
    delayDays,
    p6Version,
    exportDate,
    currency:        'USD',
  };

  return { project, wbsTree, activities, evm, wbsEVM, scurveData, dcma, insights, warnings };
}

// ─── DCMA 14-Point Engine ──────────────────────────────────────────────────

function computeDCMA(
  activities: Activity[],
  taskPredRows: Record<string, string>[],
  dataDate: string,
  plannedStart: string,
  scheduledFinish: string,
  mustFinishDate: string
): DCMAResult {
  const workActs = activities.filter(a =>
    a.type !== 'TT_Mile' && a.type !== 'TT_FinMile' &&
    a.type !== 'TT_WBS'  && a.type !== 'TT_LOE'
  );
  const total = workActs.length;
  const totalRel = taskPredRows.length;

  // Check 1: Missing Logic — activities with no predecessor OR no successor
  const missingLogic = workActs.filter(a =>
    a.status !== 'TK_Complete' && (!a.hasPredecessor || !a.hasSuccessor)
  ).length;

  // Check 2: Leads — negative lags
  const leads = taskPredRows.filter(r => f(r['lag_hr_cnt']) < 0).length;

  // Check 3: Lags — positive lags
  const lags = taskPredRows.filter(r => f(r['lag_hr_cnt']) > 0).length;

  // Check 4: Non-FS relationships
  const nonFS = taskPredRows.filter(r =>
    r['pred_type'] && r['pred_type'] !== 'PR_FS'
  ).length;

  // Check 5: Hard constraints
  const hardConstraints = workActs.filter(a =>
    a.constraintType && a.constraintType !== '' &&
    a.constraintType !== 'CS_ALAP' && a.constraintType !== 'CS_ASAP'
  ).length;

  // Check 6: High float > 44 working days (352 hours @ 8h/day)
  const highFloat = workActs.filter(a =>
    a.status !== 'TK_Complete' && a.totalFloat > 352
  ).length;

  // Check 7: Negative float
  const negativeFloat = workActs.filter(a =>
    a.status !== 'TK_Complete' && a.totalFloat < 0
  ).length;

  // Check 8: High duration > 44 working days (352 hours)
  const highDuration = workActs.filter(a =>
    a.plannedDuration > 352
  ).length;

  // Check 9: Invalid dates — actual finish before actual start
  const invalidDates = activities.filter(a =>
    a.actualStart && a.actualFinish && a.actualFinish < a.actualStart
  ).length;

  // Check 10: No resources — non-milestone work activities without resource assignments
  const noResources = workActs.filter(a => a.bac === 0 && a.ac === 0).length;

  // Check 11: Missed tasks — In Progress but no actual start date
  const missedTasks = workActs.filter(a =>
    a.status === 'TK_Active' && !a.actualStart
  ).length;

  // Check 12: Critical activities — should be 10–15% of total
  const criticalCount = workActs.filter(a =>
    a.totalFloat === 0 && a.status !== 'TK_Complete'
  ).length;
  const criticalPct = pct(criticalCount, total);
  // DCMA says 10–15% is healthy; we pass if within 5–25%
  const criticalPass = criticalPct >= 5 && criticalPct <= 25;

  // Check 13: CPLI — Critical Path Length Index
  // CPLI = (BL finish - Data Date) / (EF of project - Data Date)
  // ≥ 0.95 is healthy
  let cpli = 1.0;
  if (mustFinishDate && scheduledFinish && dataDate) {
    const bl = daysBetween(dataDate, mustFinishDate);
    const ef = daysBetween(dataDate, scheduledFinish);
    cpli = ef > 0 ? Math.round((bl / ef) * 1000) / 1000 : 1.0;
  }

  // Check 14: Baseline — must finish date exists
  const hasBaseline = !!mustFinishDate;

  const checks: DCMACheck[] = [
    { id: 1,  name: 'Missing Logic',        count: missingLogic,    total, pct: pct(missingLogic, total),     threshold: 5,   pass: pct(missingLogic, total) < 5,     description: 'Activities with no predecessor or successor' },
    { id: 2,  name: 'Leads',                count: leads,           total: totalRel, pct: pct(leads, totalRel), threshold: 5, pass: pct(leads, totalRel) < 5,          description: 'Relationships with negative lag (overlap)' },
    { id: 3,  name: 'Lags',                 count: lags,            total: totalRel, pct: pct(lags, totalRel),  threshold: 5, pass: pct(lags, totalRel) < 5,           description: 'Relationships with positive lag' },
    { id: 4,  name: 'Non-FS Relationships', count: nonFS,           total: totalRel, pct: pct(nonFS, totalRel), threshold: 5, pass: pct(nonFS, totalRel) < 5,          description: 'Relationships that are not Finish-to-Start' },
    { id: 5,  name: 'Hard Constraints',     count: hardConstraints, total, pct: pct(hardConstraints, total),   threshold: 5,  pass: pct(hardConstraints, total) < 5,   description: 'Activities with date constraints applied' },
    { id: 6,  name: 'High Float',           count: highFloat,       total, pct: pct(highFloat, total),         threshold: 5,  pass: pct(highFloat, total) < 5,         description: 'Activities with total float > 44 working days' },
    { id: 7,  name: 'Negative Float',       count: negativeFloat,   total, pct: pct(negativeFloat, total),     threshold: 0,  pass: negativeFloat === 0,               description: 'Activities with negative total float (behind constraint)' },
    { id: 8,  name: 'High Duration',        count: highDuration,    total, pct: pct(highDuration, total),      threshold: 5,  pass: pct(highDuration, total) < 5,      description: 'Activities with duration > 44 working days' },
    { id: 9,  name: 'Invalid Dates',        count: invalidDates,    total, pct: pct(invalidDates, total),      threshold: 0,  pass: invalidDates === 0,                description: 'Activities with actual finish before actual start' },
    { id: 10, name: 'No Resources',         count: noResources,     total, pct: pct(noResources, total),       threshold: 10, pass: pct(noResources, total) < 10,      description: 'Work activities with no resource or cost loading' },
    { id: 11, name: 'Missed Tasks',         count: missedTasks,     total, pct: pct(missedTasks, total),       threshold: 0,  pass: missedTasks === 0,                 description: 'In-progress activities with no actual start date' },
    { id: 12, name: 'Critical Path',        count: criticalCount,   total, pct: criticalPct,                   threshold: 15, pass: criticalPass,                      description: 'Critical activities (TF=0) should be 10–15% of total' },
    { id: 13, name: 'CPLI',                 count: Math.round(cpli * 100), total: 100, pct: Math.round(cpli * 100), threshold: 95, pass: cpli >= 0.95,                description: 'Critical Path Length Index ≥ 0.95 required' },
    { id: 14, name: 'Baseline',             count: hasBaseline ? 1 : 0, total: 1, pct: hasBaseline ? 100 : 0, threshold: 100, pass: hasBaseline,                     description: 'Must Finish Date (baseline constraint) is defined' },
  ];

  const passes = checks.filter(c => c.pass).length;
  const fails  = checks.filter(c => !c.pass).length;
  const score  = Math.round((passes / checks.length) * 100);

  return { checks, score, passes, fails, cpli, totalActivities: total };
}

// ─── Local Schedule Insights Engine ────────────────────────────────────────

function computeInsights(
  evm: EVMSummary,
  dcma: DCMAResult,
  activities: Activity[],
  wbsEVM: WBSEVMRow[],
  dataDate: string,
  plannedStart: string,
  scheduledFinish: string,
  mustFinishDate: string,
  delayDays: number
): ScheduleInsights {
  const riskFlags:    string[] = [];
  const qualityFlags: string[] = [];

  // File type detection — per skill §1.2
  let fileType: ScheduleInsights['fileType'] = 'unknown' as any;
  if (evm.isBaseline) {
    fileType = 'baseline';
  } else if (dataDate && plannedStart && dataDate < plannedStart) {
    fileType = 'early';
  } else {
    fileType = 'live';
  }

  // Delay status
  let delayStatus: ScheduleInsights['delayStatus'] = 'unknown';
  if (mustFinishDate && scheduledFinish) {
    if (delayDays <= 0)       delayStatus = 'on-time';
    else if (delayDays <= 30) delayStatus = 'at-risk';
    else                      delayStatus = 'delayed';
  }

  // Risk flags — per skill §2 Q2, Q4
  if (delayDays > 0)
    riskFlags.push(`Schedule is ${delayDays} days beyond Must Finish Date — contractual breach risk.`);
  if (evm.criticalCount > 0 && evm.activityCount > 0) {
    const critPct = (evm.criticalCount / evm.activityCount * 100).toFixed(1);
    riskFlags.push(`${evm.criticalCount} critical activities (${critPct}%) — any slip cascades to project finish.`);
  }
  const negFloatActs = activities.filter(a => a.totalFloat < 0 && a.status !== 'TK_Complete');
  if (negFloatActs.length > 0)
    riskFlags.push(`${negFloatActs.length} activities have negative float — schedule is already behind its constraint dates.`);
  if (evm.spi < 0.75 && !evm.isBaseline)
    riskFlags.push(`SPI ${evm.spi.toFixed(3)} — serious schedule underperformance. Recovery plan required.`);
  if (evm.cpi < 0.9 && !evm.isBaseline && evm.hasCosts)
    riskFlags.push(`CPI ${evm.cpi.toFixed(3)} — cost overrun detected. Investigate by WBS section.`);

  // Quality flags — per skill §6
  if (dcma.checks[0].pct > 5)
    qualityFlags.push(`${dcma.checks[0].count} activities (${dcma.checks[0].pct}%) have missing logic — open ends distort float.`);
  if (dcma.checks[1].count > 0)
    qualityFlags.push(`${dcma.checks[1].count} leads (negative lags) — may mask real schedule compression.`);
  if (dcma.checks[4].pct > 5)
    qualityFlags.push(`${dcma.checks[4].count} hard constraints applied — can create artificial float and hide true criticality.`);
  if (dcma.checks[7].pct > 5)
    qualityFlags.push(`${dcma.checks[7].count} activities exceed 44 working days — consider decomposing for better control.`);
  if (evm.costPattern === 'placeholder')
    qualityFlags.push(`Cost rates are $1.00/unit — BAC represents labour hours, not USD. Real costs tracked elsewhere.`);
  if (!evm.hasResources)
    qualityFlags.push(`No resources loaded — schedule-only file. Cost and EVM analysis not possible.`);

  // EVM narrative — per skill §8 narrative template
  let evmNarrative = '';
  if (evm.isBaseline) {
    evmNarrative = `This is a baseline schedule with no recorded actuals. ` +
      `BAC is ${evm.hasCosts ? `USD ${(evm.bac/1e6).toFixed(2)}M` : 'not loaded'}. ` +
      `${evm.activityCount} activities planned across ${wbsEVM.length} WBS sections. ` +
      `DCMA score: ${dcma.score}/100 (${dcma.passes} of 14 checks pass).`;
  } else if (!evm.hasCosts) {
    evmNarrative = `Schedule-only file — no cost loading. ` +
      `${evm.completeCount} of ${evm.activityCount} activities complete ` +
      `(${((evm.completeCount/Math.max(evm.activityCount,1))*100).toFixed(1)}%). ` +
      `${evm.activeCount} in progress, ${evm.notStartedCount} not started.`;
  } else {
    const spiLabel = evm.spi >= 1.0 ? 'ahead of schedule' : evm.spi >= 0.85 ? 'minor delay' : evm.spi >= 0.75 ? 'significant delay' : 'serious underperformance';
    const cpiLabel = evm.cpi >= 1.0 ? 'under budget' : evm.cpi >= 0.95 ? 'slight overrun' : 'cost overrun';
    evmNarrative = `SPI ${evm.spi.toFixed(3)} (${spiLabel}), CPI ${evm.cpi.toFixed(3)} (${cpiLabel}). ` +
      `BCWP USD ${(evm.bcwp/1e6).toFixed(2)}M earned of USD ${(evm.bac/1e6).toFixed(2)}M planned. ` +
      `EAC USD ${(evm.eac/1e6).toFixed(2)}M vs BAC USD ${(evm.bac/1e6).toFixed(2)}M ` +
      `(VAC ${evm.vac >= 0 ? '+' : ''}USD ${(evm.vac/1e6).toFixed(2)}M).`;
  }

  // Critical chain — top near-critical activities sorted by float
  const nearCritical = activities
    .filter(a => a.status !== 'TK_Complete' && a.totalFloat >= 0 && a.totalFloat <= 80)
    .sort((a, b) => a.totalFloat - b.totalFloat)
    .slice(0, 3);
  const criticalChain = nearCritical.length > 0
    ? nearCritical.map(a => `${a.taskCode} "${a.taskName}" (TF=${(a.totalFloat/8).toFixed(1)}d)`).join(' → ')
    : 'No near-critical activities identified.';

  // Recommendation
  let recommendation = '';
  if (evm.isBaseline) {
    recommendation = `Baseline is ready for progress tracking. ` +
      (dcma.score < 70 ? `Address ${dcma.fails} DCMA failures before using as control baseline. ` : `DCMA quality is acceptable. `) +
      (delayDays > 0 ? `Note: planned finish already exceeds MFD by ${delayDays} days — negotiate new MFD or compress schedule.` : '');
  } else if (riskFlags.length === 0) {
    recommendation = `Project is performing within acceptable thresholds. Continue monitoring critical path and maintain weekly progress updates.`;
  } else {
    recommendation = `Immediate action required on ${riskFlags.length} risk flag${riskFlags.length > 1 ? 's' : ''}. ` +
      (negFloatActs.length > 0 ? `Priority: resolve negative float on ${negFloatActs.length} activities. ` : '') +
      (evm.spi < 0.85 && !evm.isBaseline ? `Develop schedule recovery plan targeting SPI ≥ 0.90 within 4 weeks. ` : '');
  }

  return {
    fileType, hasActuals: evm.hasActuals, hasCosts: evm.hasCosts,
    hasResources: evm.hasResources, costPattern: evm.costPattern,
    delayDays, delayStatus, evmNarrative, criticalChain,
    riskFlags, qualityFlags, recommendation,
  };
}

// ─── Snapshot Payload ──────────────────────────────────────────────────────

export function toSnapshotPayload(parsed: ParsedXER, fileName: string) {
  const { project, evm, wbsEVM, scurveData, dcma, insights, warnings, activities } = parsed;

  return {
    project: {
      projectId:       project.id,
      projectName:     project.name,
      dataDate:        project.dataDate,
      plannedStart:    project.plannedStart,
      scheduledFinish: project.scheduledFinish,
      mustFinishDate:  project.mustFinishDate,
      delayDays:       project.delayDays,
      sourceFile:      fileName,
      p6Version:       project.p6Version,
      currency:        project.currency,
    },
    kpis: {
      bac:             evm.bac,
      bcwp:            evm.bcwp,
      bcws:            evm.bcws,
      ac:              evm.ac,
      eac:             evm.eac,
      spi:             evm.spi,
      cpi:             evm.cpi,
      sv:              evm.sv,
      cv:              evm.cv,
      vac:             evm.vac,
      projectCount:    evm.projectCount,
      activityCount:   evm.activityCount,
      completeCount:   evm.completeCount,
      activeCount:     evm.activeCount,
      notStartedCount: evm.notStartedCount,
      milestoneCount:  evm.milestoneCount,
      criticalCount:   evm.criticalCount,
      costSource:      evm.costSource,
      costPattern:     evm.costPattern,
      hasActuals:      evm.hasActuals,
      hasCosts:        evm.hasCosts,
      hasResources:    evm.hasResources,
      isBaseline:      evm.isBaseline,
      percentComplete: evm.bac > 0 ? Math.round((evm.bcwp / evm.bac) * 10000) / 100 : 0,
    },
    wbsBreakdown: wbsEVM,
    scurve:       scurveData,
    dcma,
    insights,
    activities:   activities.slice(0, 5000), // cap for very large files
    warnings,
  };
}

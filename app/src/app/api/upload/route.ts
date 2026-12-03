/**
 * XPMO AI — Upload Route v4
 * File: src/app/api/upload/route.ts
 *
 * Supports: .xer, .xml, .zip (containing .xer/.xml files)
 * Saves original file to /uploads/pending/ on server
 * Adds approval workflow fields to snapshot record
 */

import { NextRequest, NextResponse } from 'next/server';
import { parseXER, toSnapshotPayload, ParsedXER } from '@/lib/xerParser';
// Phase Intelligence (additive — §5.1): classification runs after parsing and
// never blocks the upload; failures degrade to a null phase report.
import { classifyXER, classifySchedule, ClassificationReport } from '@/lib/wbsPhaseClassifier';
import { loadPhaseDictionaries, loadOverrides, storeClassification } from '@/lib/phaseStore';
import db from '@/lib/db';
import fs from 'fs';
import path from 'path';
import { getSessionUser } from '@/lib/sessionUser';

export const runtime = 'nodejs';
export const maxDuration = 120;

const UPLOAD_BASE = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');

function ensureUploadDirs() {
  for (const d of ['pending', 'under_review', 'approved', 'rejected', 'updates']) {
    const p = path.join(UPLOAD_BASE, d);
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  }
}

function saveFileToDisk(buffer: Buffer, originalName: string, folder: string): string {
  ensureUploadDirs();
  const ts       = Date.now();
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = path.join(UPLOAD_BASE, folder, `${ts}_${safeName}`);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return NextResponse.json({ error: 'Not authenticated. Please sign in.' }, { status: 401 });
    // Workspace ownership: admin uploads are demo/sample data visible to everyone;
    // other users' uploads are private to their own workspace.
    const uploadedBy = user.id;
    const isDemo = user.role === 'admin' ? 1 : 0;

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'No file provided.' }, { status: 400 });

    // Snapshot type: baseline (default) or update
    const snapshotType    = (formData.get('snapshot_type') as string) || 'baseline';
    const parentId        = formData.get('parent_snapshot_id') as string | null;

    const fileName = file.name.toLowerCase();
    const buffer   = await file.arrayBuffer();

    // Save original file to pending folder
    const buf = Buffer.from(buffer);
    const folder = snapshotType === 'update' ? 'updates' : 'pending';
    let savedFilePath: string | null = null;
    try { savedFilePath = saveFileToDisk(buf, file.name, folder); } catch (e) {
      console.warn('[Upload] Could not save file to disk:', e);
    }

    // Route by file type
    if (fileName.endsWith('.xer')) {
      const result = await processXER(buf, file.name, snapshotType, parentId, savedFilePath, uploadedBy, isDemo);
      return NextResponse.json(result);
    }

    if (fileName.endsWith('.xml')) {
      const result = await processXML(buf, file.name, snapshotType, parentId, savedFilePath, uploadedBy, isDemo);
      return NextResponse.json(result);
    }

    if (fileName.endsWith('.zip')) {
      const results = await processZIP(buf, file.name, snapshotType, uploadedBy, isDemo);
      return NextResponse.json({ zip: true, files: results, total: results.length });
    }

    return NextResponse.json(
      { error: 'Unsupported file type. Please upload .xer, .xml, or .zip' },
      { status: 400 }
    );

  } catch (err: unknown) {
    console.error('[Upload API] Error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Server error: ${msg}` }, { status: 500 });
  }
}

// ─── Phase Intelligence classification (additive post-parse step) ──────────

function trimPhaseReport(report: ClassificationReport) {
  return {
    ...report,
    fuzzyMatches: report.fuzzyMatches.slice(0, 50),
    unmatched: report.unmatched.slice(0, 50),
    nameConflicts: report.nameConflicts.slice(0, 50),
    levelAnomalies: report.levelAnomalies.slice(0, 50),
    sourceConflicts: report.sourceConflicts.slice(0, 50),
  };
}

async function runPhaseClassification(
  snapshotId: number,
  projectCode: string,
  src: { xerContent?: string; parsed?: ParsedXER }
): Promise<ReturnType<typeof trimPhaseReport> | null> {
  try {
    const dicts = await loadPhaseDictionaries();
    const overrides = await loadOverrides(projectCode);
    let result = null;
    if (src.xerContent) {
      result = classifyXER(src.xerContent, dicts, { overrides });
    } else if (src.parsed) {
      result = classifySchedule({
        projectCode,
        wbsNodes: src.parsed.wbsTree.map(w => ({ wbsId: w.wbsId, parentId: w.parentId, name: w.name })),
        activities: src.parsed.activities.map(a => ({
          taskId: a.taskId, taskCode: a.taskCode, taskName: a.taskName,
          wbsId: a.wbsId, taskType: a.type, bac: a.bac,
        })),
        codeTypes: [], codeValues: [], codeAssignments: [],
        overrides,
      }, dicts);
    }
    if (!result) return null;
    await storeClassification(snapshotId, result);
    return trimPhaseReport(result.report);
  } catch (e) {
    console.warn('[Phase] classification failed (non-fatal):', e);
    return null;
  }
}

// ─── XER Processing ─────────────────────────────────────────────────────────

/**
 * Decode an XER file buffer with proper encoding detection.
 * P6 exports XER as Windows-1252 by default, but newer versions / Unicode
 * locales export UTF-8 (with BOM) or UTF-16 LE/BE. The old code decoded
 * everything as Windows-1252, which broke the ERMHDR check for those files.
 */
function decodeXERBuffer(buffer: Buffer): string {
  // UTF-16 LE BOM (FF FE)
  if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
    return new TextDecoder('utf-16le').decode(buffer.subarray(2));
  }
  // UTF-16 BE BOM (FE FF) — byte-swap to LE, then decode
  if (buffer.length >= 2 && buffer[0] === 0xFE && buffer[1] === 0xFF) {
    const body = buffer.subarray(2);
    const swapped = Buffer.allocUnsafe(body.length - (body.length % 2));
    for (let i = 0; i + 1 < body.length; i += 2) {
      swapped[i] = body[i + 1];
      swapped[i + 1] = body[i];
    }
    return new TextDecoder('utf-16le').decode(swapped);
  }
  // UTF-8 BOM (EF BB BF)
  if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer.subarray(3));
  }
  // Heuristic: many NUL bytes in the first 1KB → UTF-16LE without BOM
  const sample = buffer.subarray(0, Math.min(buffer.length, 1024));
  let nuls = 0;
  for (let i = 0; i < sample.length; i++) if (sample[i] === 0) nuls++;
  if (nuls > sample.length * 0.2) {
    return new TextDecoder('utf-16le').decode(buffer);
  }
  // Default: Windows-1252 (classic P6 export)
  return new TextDecoder('windows-1252').decode(buffer);
}

async function processXER(
  buffer: Buffer, fileName: string,
  snapshotType = 'baseline', parentId: string | null = null, filePath: string | null = null,
  uploadedBy: number | null = null, isDemo = 0
) {
  const content = decodeXERBuffer(buffer);

  // Strip any BOM remnant / leading whitespace, then locate the ERMHDR header
  let trimmed = content.replace(/^\uFEFF/, '').trimStart();
  if (!trimmed.startsWith('ERMHDR')) {
    // Tolerate stray leading characters before the header (some exports/editors add them)
    const idx = trimmed.indexOf('ERMHDR');
    if (idx > 0 && idx < 200) {
      trimmed = trimmed.slice(idx);
    } else {
      throw new Error('File does not appear to be a valid P6 XER export (missing ERMHDR header).');
    }
  }

  const parsed  = parseXER(trimmed);
  const payload = toSnapshotPayload(parsed, fileName);
  const snapshotId = await storeSnapshot(payload, [], snapshotType, parentId, filePath, uploadedBy, isDemo);
  const phase = await runPhaseClassification(snapshotId, payload.project.projectId, { xerContent: trimmed });

  return {
    success:       true,
    fileType:      'xer',
    snapshotId,
    phase,
    projectName:   payload.project.projectName,
    dataDate:      payload.project.dataDate,
    isBaseline:    payload.kpis.isBaseline,
    hasActuals:    payload.kpis.hasActuals,
    hasCosts:      payload.kpis.hasCosts,
    costPattern:   payload.kpis.costPattern,
    dcmaScore:     payload.dcma.score,
    activityCount: payload.kpis.activityCount,
    riskCount:     0,
    warnings:      payload.warnings,
    insights: {
      fileType:       payload.insights.fileType,
      delayStatus:    payload.insights.delayStatus,
      delayDays:      payload.insights.delayDays,
      evmNarrative:   payload.insights.evmNarrative,
      recommendation: payload.insights.recommendation,
      riskFlags:      payload.insights.riskFlags,
    },
  };
}

// ─── XML Processing ──────────────────────────────────────────────────────────

async function processXML(
  buffer: Buffer, fileName: string,
  snapshotType = 'baseline', parentId: string | null = null, filePath: string | null = null,
  uploadedBy: number | null = null, isDemo = 0
) {
  const content = new TextDecoder('utf-8', { fatal: false }).decode(buffer);

  if (!content.includes('APIBusinessObjects') && !content.includes('Project')) {
    throw new Error('File does not appear to be a valid P6 XML export.');
  }

  const { parseXML } = await import('@/lib/xmlParser');
  const parsed  = parseXML(content);
  const payload = toSnapshotPayload(parsed, fileName);
  const snapshotId = await storeSnapshot(payload, (parsed as any).risks || [], snapshotType, parentId, filePath, uploadedBy, isDemo);
  const phase = await runPhaseClassification(snapshotId, payload.project.projectId, { parsed });

  return {
    success:       true,
    fileType:      'xml',
    snapshotId,
    phase,
    projectName:   payload.project.projectName,
    dataDate:      payload.project.dataDate,
    isBaseline:    payload.kpis.isBaseline,
    hasActuals:    payload.kpis.hasActuals,
    hasCosts:      payload.kpis.hasCosts,
    costPattern:   payload.kpis.costPattern,
    dcmaScore:     payload.dcma.score,
    activityCount: payload.kpis.activityCount,
    riskCount:     ((parsed as any).risks || []).length,
    warnings:      payload.warnings,
    insights: {
      fileType:       payload.insights.fileType,
      delayStatus:    payload.insights.delayStatus,
      delayDays:      payload.insights.delayDays,
      evmNarrative:   payload.insights.evmNarrative,
      recommendation: payload.insights.recommendation,
      riskFlags:      payload.insights.riskFlags,
    },
  };
}

// ─── ZIP Processing ──────────────────────────────────────────────────────────

async function processZIP(buffer: Buffer, zipName: string, snapshotType = 'baseline', uploadedBy: number | null = null, isDemo = 0) {
  const AdmZip = (await import('adm-zip')).default;
  const zip    = new AdmZip(buffer);
  const entries = zip.getEntries();
  const results = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const entryName = entry.entryName.toLowerCase();

    try {
      if (entryName.endsWith('.xer')) {
        const entryBuffer = entry.getData();
        const fp = saveFileToDisk(entryBuffer, entry.name, snapshotType === 'update' ? 'updates' : 'pending');
        const result = await processXER(entryBuffer, entry.name, snapshotType, null, fp, uploadedBy, isDemo);
        results.push({ file: entry.name, ...result });
      } else if (entryName.endsWith('.xml')) {
        const entryBuffer = entry.getData();
        const fp = saveFileToDisk(entryBuffer, entry.name, snapshotType === 'update' ? 'updates' : 'pending');
        const result = await processXML(entryBuffer, entry.name, snapshotType, null, fp, uploadedBy, isDemo);
        results.push({ file: entry.name, ...result });
      }
      // Skip other file types inside ZIP
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      results.push({ file: entry.name, success: false, error: msg });
    }
  }

  if (results.length === 0) {
    throw new Error('ZIP file contains no valid .xer or .xml files.');
  }

  return results;
}

// ─── DB Storage ──────────────────────────────────────────────────────────────

async function storeSnapshot(
  payload: ReturnType<typeof toSnapshotPayload>,
  risks: any[] = [],
  snapshotType = 'baseline',
  parentId: string | null = null,
  filePath: string | null = null,
  uploadedBy: number | null = null,
  isDemo = 0
): Promise<number> {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [result]: any = await conn.execute(
      `INSERT INTO portfolio_snapshots (
        file_name, project_count, project_id, project_name, data_date,
        planned_start, scheduled_finish, must_finish_date, delay_days,
        delay_status, p6_version, currency, cost_source, cost_pattern,
        has_actuals, has_costs, has_resources, is_baseline,
        bac, bcwp, bcws, ac, eac, spi, cpi, sv, cv, vac,
        percent_complete, activity_count, complete_count, active_count,
        not_started_count, milestone_count, critical_count, dcma_score,
        warnings, approval_status, snapshot_type, file_path, parent_snapshot_id,
        uploaded_by, is_demo,
        submitted_at, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
      [
        payload.project.sourceFile,
        payload.kpis.projectCount,
        payload.project.projectId,
        payload.project.projectName,
        payload.project.dataDate        || null,
        payload.project.plannedStart    || null,
        payload.project.scheduledFinish || null,
        payload.project.mustFinishDate  || null,
        payload.project.delayDays,
        payload.insights.delayStatus,
        payload.project.p6Version,
        payload.project.currency,
        payload.kpis.costSource,
        payload.kpis.costPattern,
        payload.kpis.hasActuals   ? 1 : 0,
        payload.kpis.hasCosts     ? 1 : 0,
        payload.kpis.hasResources ? 1 : 0,
        payload.kpis.isBaseline   ? 1 : 0,
        payload.kpis.bac,   payload.kpis.bcwp,  payload.kpis.bcws,
        payload.kpis.ac,    payload.kpis.eac,
        payload.kpis.spi,   payload.kpis.cpi,
        payload.kpis.sv,    payload.kpis.cv,    payload.kpis.vac,
        payload.kpis.percentComplete,
        payload.kpis.activityCount,  payload.kpis.completeCount,
        payload.kpis.activeCount,    payload.kpis.notStartedCount,
        payload.kpis.milestoneCount, payload.kpis.criticalCount,
        payload.dcma.score,
        JSON.stringify(payload.warnings),
        'pending_review',
        snapshotType,
        filePath,
        parentId ? parseInt(parentId) : null,
        uploadedBy,
        isDemo,
      ]
    );
    const snapshotId: number = result.insertId;

    // WBS breakdown
    if (payload.wbsBreakdown.length > 0) {
      await conn.query(
        `INSERT INTO snapshot_wbs_breakdown
          (snapshot_id, wbs_code, wbs_name, wbs_level, activity_count,
           bac, bcwp, bcws, ac, eac, spi, cpi) VALUES ?`,
        [payload.wbsBreakdown.map(w => [
          snapshotId, w.wbsCode, w.wbsName, w.level, w.activityCount,
          w.bac, w.bcwp, w.bcws, w.ac, w.eac, w.spi, w.cpi,
        ])]
      );
    }

    // S-curve
    if (payload.scurve.length > 0) {
      await conn.query(
        `INSERT INTO snapshot_scurve
          (snapshot_id, period_date, planned_cum, earned_cum, actual_cum) VALUES ?`,
        [payload.scurve.map(s => [snapshotId, s.date, s.plannedCum, s.earnedCum, s.actualCum])]
      );
    }

    // Ensure DCMA and Insights tables exist (self-healing on first use)
    await conn.execute(`CREATE TABLE IF NOT EXISTS snapshot_dcma (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      snapshot_id   INT NOT NULL,
      check_id      INT,
      check_name    VARCHAR(100),
      count_val     INT DEFAULT 0,
      total_val     INT DEFAULT 0,
      pct_val       DECIMAL(6,2) DEFAULT 0,
      threshold_pct DECIMAL(6,2) DEFAULT 0,
      pass_fail     TINYINT(1) DEFAULT 0,
      description   TEXT,
      INDEX idx_snapshot (snapshot_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    await conn.execute(`CREATE TABLE IF NOT EXISTS snapshot_insights (
      id             INT AUTO_INCREMENT PRIMARY KEY,
      snapshot_id    INT NOT NULL,
      file_type      VARCHAR(50),
      has_actuals    TINYINT(1) DEFAULT 0,
      has_costs      TINYINT(1) DEFAULT 0,
      has_resources  TINYINT(1) DEFAULT 0,
      cost_pattern   VARCHAR(50),
      delay_days     INT DEFAULT 0,
      delay_status   VARCHAR(50),
      cpli           DECIMAL(8,4) DEFAULT 0,
      dcma_passes    INT DEFAULT 0,
      dcma_fails     INT DEFAULT 0,
      evm_narrative  TEXT,
      critical_chain TEXT,
      risk_flags     JSON,
      quality_flags  JSON,
      recommendation TEXT,
      INDEX idx_snapshot (snapshot_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    // DCMA
    if (payload.dcma.checks.length > 0) {
      await conn.query(
        `INSERT INTO snapshot_dcma
          (snapshot_id, check_id, check_name, count_val, total_val,
           pct_val, threshold_pct, pass_fail, description) VALUES ?`,
        [payload.dcma.checks.map(c => [
          snapshotId, c.id, c.name, c.count, c.total,
          c.pct, c.threshold, c.pass ? 1 : 0, c.description,
        ])]
      );
    }

    // Insights
    await conn.execute(
      `INSERT INTO snapshot_insights
        (snapshot_id, file_type, has_actuals, has_costs, has_resources, cost_pattern,
         delay_days, delay_status, cpli, dcma_passes, dcma_fails,
         evm_narrative, critical_chain, risk_flags, quality_flags, recommendation)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        snapshotId,
        payload.insights.fileType,
        payload.insights.hasActuals   ? 1 : 0,
        payload.insights.hasCosts     ? 1 : 0,
        payload.insights.hasResources ? 1 : 0,
        payload.insights.costPattern,
        payload.insights.delayDays,
        payload.insights.delayStatus,
        payload.dcma.cpli,
        payload.dcma.passes,
        payload.dcma.fails,
        payload.insights.evmNarrative,
        payload.insights.criticalChain,
        JSON.stringify(payload.insights.riskFlags),
        JSON.stringify(payload.insights.qualityFlags),
        payload.insights.recommendation,
      ]
    );

    // Activities
    const acts = payload.activities.slice(0, 5000);
    if (acts.length > 0) {
      await conn.query(
        `INSERT INTO snapshot_activities
          (snapshot_id, task_id, task_code, task_name, wbs_id, status, type,
           phys_pct, total_float_hrs, planned_start, planned_finish,
           actual_start, actual_finish, early_finish,
           planned_duration, remain_duration, constraint_type,
           has_predecessor, has_successor, bac, ac, bcwp, bcws) VALUES ?`,
        [acts.map((a: any) => [
          snapshotId, a.taskId, a.taskCode, a.taskName, a.wbsId, a.status, a.type,
          a.physPct, a.totalFloat,
          a.plannedStart  || null, a.plannedFinish || null,
          a.actualStart   || null, a.actualFinish  || null,
          a.earlyFinish   || null,
          a.plannedDuration, a.remainDuration, a.constraintType || null,
          a.hasPredecessor ? 1 : 0, a.hasSuccessor ? 1 : 0,
          a.bac, a.ac, a.bcwp, a.bcws,
        ])]
      );
    }

    // Risks (XML only)
    if (risks.length > 0) {
      // Check if risks table exists, create if not
      await conn.execute(`CREATE TABLE IF NOT EXISTS snapshot_risks (
        id               INT AUTO_INCREMENT PRIMARY KEY,
        snapshot_id      INT NOT NULL,
        risk_id          VARCHAR(50),
        name             VARCHAR(500),
        type             VARCHAR(50),
        status           VARCHAR(50),
        probability      DECIMAL(6,4) DEFAULT 0,
        impact_cost      DECIMAL(18,2) DEFAULT 0,
        impact_schedule  DECIMAL(10,2) DEFAULT 0,
        cause            TEXT,
        effect           TEXT,
        linked_activities JSON,
        FOREIGN KEY (snapshot_id) REFERENCES portfolio_snapshots(id) ON DELETE CASCADE,
        INDEX idx_snapshot (snapshot_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

      await conn.query(
        `INSERT INTO snapshot_risks
          (snapshot_id, risk_id, name, type, status, probability,
           impact_cost, impact_schedule, cause, effect, linked_activities) VALUES ?`,
        [risks.map((r: any) => [
          snapshotId, r.riskId, r.name, r.type, r.status,
          r.probability, r.impactCost, r.impactSchedule,
          r.cause, r.effect, JSON.stringify(r.linkedActivities),
        ])]
      );
    }

    await conn.commit();
    return snapshotId;

  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

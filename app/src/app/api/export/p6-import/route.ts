/**
 * XPMO AI — P6 Activities Spreadsheet-Import Sheet (Fix Pack item 4)
 * GET /api/export/p6-import?snapshot=N
 *
 * Generates an .xlsx in the EXACT validated P6 Activities spreadsheet-import
 * format (round-trip validated against 2BL-UP1-5-Activities_FILLED.xlsx):
 *   - Sheet "TASK": row 1 = P6 internal field names, row 2 = display captions,
 *     data from row 3. Code cells carry the short code value only.
 *   - Sheet "USERDATA": P6 template settings block (verbatim).
 * P6 matches rows by Activity ID against the existing 0zXPMO Global code
 * types — no new code types, no "*" duplicates.
 *
 * v2 DICTIONARY (2026-07-11): emits 0zXPMO_PHASE / 0zXPMO_DISC / 0zXPMO_TYPE
 * v2 values (P-50-CON, D-15-CIV, T-25-DWG…) via src/lib/xpmoCodesV2.ts.
 * The v1 types (DTYPE, EXEC, STRUCT and v1 short values) were deleted from
 * EPPM and are no longer exported.
 *
 * Download policy: only the uploader and admins. Every download is audited
 * in download_logs.
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, canSeeSnapshot } from '@/lib/sessionUser'
import { toV2Phase, toV2Disc, toV2Type } from '@/lib/xpmoCodesV2'

export const runtime = 'nodejs'
export const maxDuration = 60

// P6 template USERDATA settings block — copied verbatim from the validated
// P6 spreadsheet export template. Do not edit.
const USERDATA_SETTINGS =
  'DurationQtyType=QT_Day\nShowAsPercentage=0\nSmallScaleQtyType=QT_Day\nDateFormat=d/mm/yyyy\nCurrencyFormat=US Dollar\n'

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

    const snapshotId = new URL(req.url).searchParams.get('snapshot')
    if (!snapshotId) return NextResponse.json({ error: 'snapshot param required' }, { status: 400 })

    const [snapRows]: any = await db.execute(
      'SELECT id, project_id, data_date, uploaded_by, is_demo FROM portfolio_snapshots WHERE id = ?',
      [snapshotId]
    )
    if (!snapRows?.length) return NextResponse.json({ error: 'Snapshot not found' }, { status: 404 })
    const snap = snapRows[0]

    if (!canSeeSnapshot(user, snap)) {
      return NextResponse.json({ error: 'You do not have access to this snapshot.' }, { status: 403 })
    }
    // Download policy: only the uploader and admins
    if (user.role !== 'admin' && snap.uploaded_by !== user.id) {
      return NextResponse.json(
        { error: 'Only the uploader or an admin can download this file.' }, { status: 403 })
    }

    // Classified activities — exec column exists post-v6; fall back if not
    let rows: any[]
    try {
      const [r]: any = await db.execute(
        `SELECT task_code, phase, discipline, dtype, exec, source
         FROM snapshot_phase_classification
         WHERE snapshot_id = ? ORDER BY task_code ASC`,
        [snapshotId]
      )
      rows = r || []
    } catch {
      const [r]: any = await db.execute(
        `SELECT task_code, phase, discipline, dtype, '' AS exec, source
         FROM snapshot_phase_classification
         WHERE snapshot_id = ? ORDER BY task_code ASC`,
        [snapshotId]
      )
      rows = r || []
    }

    // Only activities with a real classification (review-queue rows carry
    // default values, not classifications — empty rows confuse the import)
    const classified = rows.filter((a: any) => a.source && a.source !== 'review_queue' && a.task_code)
    if (!classified.length) {
      return NextResponse.json(
        { error: 'No classified activities for this snapshot. Run "Recalculate DCMA & Insights" first.' },
        { status: 404 }
      )
    }

    // ── Build workbook (exceljs — never the xlsx package) ─────────────────
    const ExcelJS = (await import('exceljs')).default
    const wb = new ExcelJS.Workbook()

    const task = wb.addWorksheet('TASK')
    // Row 1: P6 internal field names — MUST match the P6 template exactly
    task.addRow([
      'task_code',
      'actv_code_0zxpmo_disc_id',
      'actv_code_0zxpmo_phase_id',
      'actv_code_0zxpmo_type_id',
      'delete_record_flag',
    ])
    // Row 2: display captions — MUST match the P6 template exactly
    task.addRow([
      'Activity ID',
      '0zXPMO_DISC',
      '0zXPMO_PHASE',
      '0zXPMO_TYPE',
      'Delete This Row',
    ])
    for (const a of classified) {
      task.addRow([
        a.task_code,
        toV2Disc(a.discipline),
        toV2Phase(a.phase),
        toV2Type(a.dtype),
        '',
      ])
    }

    const ud = wb.addWorksheet('USERDATA')
    ud.addRow(['user_data'])
    ud.addRow(['UserSettings Do Not Edit'])
    ud.addRow([USERDATA_SETTINGS])

    const buffer = Buffer.from(await wb.xlsx.writeBuffer())

    // Download audit (non-fatal if download_logs doesn't exist yet)
    try {
      await db.execute(
        'INSERT INTO download_logs (snapshot_id, user_id, user_email, file_type) VALUES (?,?,?,?)',
        [snapshotId, user.id, user.email, 'p6_import']
      )
    } catch { /* migration not run yet */ }

    const projId = String(snap.project_id || 'PROJECT').replace(/[^a-zA-Z0-9._-]/g, '_')
    const dataDate = snap.data_date
      ? new Date(snap.data_date).toISOString().slice(0, 10)
      : 'nodate'
    const filename = `${projId}_XPMO_Codes_${dataDate}.xlsx`

    return new NextResponse(buffer as any, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.length),
      },
    })
  } catch (err: unknown) {
    console.error('[P6 Import Sheet API]', err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: `Export failed: ${msg}` }, { status: 500 })
  }
}

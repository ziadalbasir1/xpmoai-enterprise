import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/sessionUser'
import { query } from '@/lib/db'
import { loadPhaseReport, saveCorrection } from '@/lib/phaseStore'
import { PHASES, DISCIPLINES, DTYPES } from '@/lib/wbsPhaseClassifier'

export const runtime = 'nodejs'

async function proposals(snapshotId: number) {
  const report: any = await loadPhaseReport(snapshotId)
  const conflicts = Array.isArray(report?.sourceConflicts) ? report.sourceConflicts : []
  const conflictById = new Map(conflicts.map((c: any) => [String(c.taskId), c]))
  const rows = await query<any>(`SELECT task_id, task_code, task_name, wbs_path, bac, phase, discipline, dtype,
      review_status, source, confidence, evidence
    FROM snapshot_phase_classification
    WHERE snapshot_id = ?
    ORDER BY task_code, task_id`, [snapshotId])

  // The review workbook is the governed register for every activity, not only
  // code-vs-WBS conflicts. Otherwise a correctly classified schedule exports
  // an empty workbook and gives the reviewer nothing to approve.
  return rows.map((row: any) => {
    const conflict: any = conflictById.get(String(row.task_id))
    return {
      ...row,
      currentPhase: conflict?.codePhase || row.phase || '',
      proposedPhase: conflict?.wbsPhase || row.phase || '',
      reason: conflict
        ? `Existing activity code conflicts with WBS; WBS ${row.wbs_path || ''} governs`
        : row.evidence || `Classified from WBS ${row.wbs_path || ''}`,
    }
  })
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
    const snapshotId = Number(req.nextUrl.searchParams.get('snapshot'))
    if (!snapshotId) return NextResponse.json({ error: 'snapshot is required.' }, { status: 400 })
    const rows = await proposals(snapshotId)
    const ExcelJS = (await import('exceljs')).default
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('CODE_REVIEW')
    ws.addRow(['Decision','Activity ID','Activity Name','WBS Evidence','Existing Phase','Proposed Phase','Approved Phase','Discipline','Type','BAC','Reason'])
    for (const r of rows) ws.addRow(['APPROVE',r.task_code,r.task_name,r.wbs_path,r.currentPhase,r.proposedPhase,r.proposedPhase,r.discipline,r.dtype,Number(r.bac)||0,r.reason])
    ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = 'A1:K1'
    ws.columns.forEach((c, i) => { c.width = [14,20,42,45,16,16,16,14,12,16,42][i] })
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E2841' } }
    for (let n = 2; n <= ws.rowCount; n++) {
      ws.getCell(`A${n}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"APPROVE,CHANGE,KEEP"'] }
      ws.getCell(`G${n}`).dataValidation = { type: 'list', allowBlank: false, formulae: [`"${PHASES.join(',')}"`] }
      ws.getCell(`H${n}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${DISCIPLINES.join(',')}"`] }
      ws.getCell(`I${n}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${DTYPES.join(',')}"`] }
    }
    ws.getColumn(10).numFmt = '#,##0.00'
    const buffer = Buffer.from(await wb.xlsx.writeBuffer())
    return new NextResponse(buffer as any, { headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Snapshot_${snapshotId}_Activity_Code_Review.xlsx"`,
    }})
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Export failed.' }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
    const form = await req.formData(); const snapshotId = Number(form.get('snapshotId')); const file = form.get('file') as File | null
    if (!snapshotId || !file) return NextResponse.json({ error: 'snapshotId and reviewed Excel are required.' }, { status: 400 })
    const snap = await query<any>('SELECT project_id FROM portfolio_snapshots WHERE id = ? LIMIT 1', [snapshotId])
    if (!snap.length) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 })
    const valid = new Map((await proposals(snapshotId)).map((r: any) => [String(r.task_code), r]))
    const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as any); const ws = wb.getWorksheet('CODE_REVIEW') || wb.worksheets[0]
    if (!ws) return NextResponse.json({ error: 'CODE_REVIEW sheet not found.' }, { status: 400 })
    let applied = 0; const errors: string[] = []
    ws.eachRow((row, n) => {
      if (n === 1) return
      const decision = String(row.getCell(1).text || '').trim().toUpperCase(); const code = String(row.getCell(2).text || '').trim()
      if (!code || !decision) return
      const source: any = valid.get(code); if (!source) { errors.push(`${code}: not in the proposal register`); return }
      if (!['APPROVE','CHANGE','KEEP'].includes(decision)) { errors.push(`${code}: decision must be APPROVE, CHANGE or KEEP`); return }
      const phase = decision === 'KEEP' ? source.currentPhase : String(row.getCell(7).text || source.proposedPhase).trim().toUpperCase()
      const discipline = String(row.getCell(8).text || source.discipline || '').trim().toUpperCase()
      const dtype = String(row.getCell(9).text || source.dtype || '').trim().toUpperCase()
      if (!(PHASES as readonly string[]).includes(phase)) { errors.push(`${code}: invalid phase ${phase}`); return }
      if (discipline && !(DISCIPLINES as readonly string[]).includes(discipline)) { errors.push(`${code}: invalid discipline ${discipline}`); return }
      if (dtype && !(DTYPES as readonly string[]).includes(dtype)) { errors.push(`${code}: invalid type ${dtype}`); return }
      ;(row as any).__decision = { source, phase, discipline, dtype }; applied++
    })
    if (errors.length) return NextResponse.json({ error: 'Validation failed.', errors: errors.slice(0, 100) }, { status: 400 })
    for (let n = 2; n <= ws.rowCount; n++) {
      const d = (ws.getRow(n) as any).__decision; if (!d) continue
      await saveCorrection({ projectCode: snap[0].project_id || '', kind: 'activity', name: d.source.task_name,
        phase: d.phase, discipline: d.discipline || undefined, dtype: d.dtype || undefined, userId: user.id, snapshotId })
    }
    return NextResponse.json({ success: true, applied, message: `${applied} reviewed decisions validated and recorded.` })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Import failed.' }, { status: 500 }) }
}

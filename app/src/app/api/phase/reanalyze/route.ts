import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getSessionUser, canSeeSnapshot } from '@/lib/sessionUser'
import { query } from '@/lib/db'
import { classifyXER } from '@/lib/wbsPhaseClassifier'
import { loadOverrides, loadPhaseDictionaries, storeClassification } from '@/lib/phaseStore'

export const runtime = 'nodejs'
export const maxDuration = 120

function decode(buffer: Buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer.subarray(2))
  if (buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) return new TextDecoder('utf-8').decode(buffer.subarray(3))
  return new TextDecoder('windows-1252').decode(buffer)
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
    const body = await req.json().catch(() => null); const snapshotId = Number(body?.snapshotId)
    if (!snapshotId) return NextResponse.json({ error: 'snapshotId is required.' }, { status: 400 })
    const rows = await query<any>('SELECT id, project_id, file_path, uploaded_by, is_demo FROM portfolio_snapshots WHERE id = ? LIMIT 1', [snapshotId])
    if (!rows.length) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 })
    const snap = rows[0]; if (!canSeeSnapshot(user, snap)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    if (!snap.file_path || !String(snap.file_path).toLowerCase().endsWith('.xer')) return NextResponse.json({ error: 'The original XER is not available for this snapshot.' }, { status: 409 })
    const allowedRoot = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'))
    const target = path.resolve(String(snap.file_path))
    if (!(target === allowedRoot || target.startsWith(allowedRoot + path.sep)) || !fs.existsSync(target)) return NextResponse.json({ error: 'Stored XER path is unavailable.' }, { status: 404 })
    const dicts = await loadPhaseDictionaries(); const overrides = await loadOverrides(snap.project_id || '')
    const result = classifyXER(decode(fs.readFileSync(target)), dicts, { overrides })
    await storeClassification(snapshotId, result)
    return NextResponse.json({ success: true, snapshotId, projectType: result.report.projectTypeDetected,
      activities: result.report.totalActivities, proposals: result.report.sourceConflicts.length,
      message: 'WBS phase and Earthworks discipline analysis rebuilt.' })
  } catch (e) {
    console.error('[Phase reanalysis]', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Reanalysis failed.' }, { status: 500 })
  }
}

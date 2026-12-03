/**
 * XPMO AI — Baseline Approval API
 * POST /api/portfolio/approve
 * Body: { id, action: 'review'|'approve'|'reject', rejection_reason? }
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import fs from 'fs'
import path from 'path'

export const runtime = 'nodejs'

const UPLOAD_BASE = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

function ensureDirs() {
  for (const d of ['pending', 'under_review', 'approved', 'rejected', 'updates']) {
    const p = path.join(UPLOAD_BASE, d)
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true })
  }
}

function moveFile(oldPath: string | null, newFolder: string): string | null {
  if (!oldPath || !fs.existsSync(oldPath)) return oldPath
  const filename = path.basename(oldPath)
  const newPath  = path.join(UPLOAD_BASE, newFolder, filename)
  try { fs.renameSync(oldPath, newPath) } catch { fs.copyFileSync(oldPath, newPath) }
  return newPath
}

export async function POST(req: NextRequest) {
  try {
    ensureDirs()
    const { id, action, rejection_reason } = await req.json()
    if (!id || !action) return NextResponse.json({ error: 'Missing id or action' }, { status: 400 })

    const [rows]: any = await db.execute(
      'SELECT id, file_path, approval_status FROM portfolio_snapshots WHERE id = ?', [id]
    )
    if (!rows || rows.length === 0) return NextResponse.json({ error: 'Snapshot not found' }, { status: 404 })
    const snap = rows[0]

    let newStatus: string
    let newFilePath = snap.file_path

    if (action === 'review') {
      newStatus   = 'under_review'
      newFilePath = moveFile(snap.file_path, 'under_review')
      await db.execute(
        'UPDATE portfolio_snapshots SET approval_status = ?, file_path = ?, reviewed_at = NOW() WHERE id = ?',
        [newStatus, newFilePath, id]
      )

    } else if (action === 'approve') {
      newStatus   = 'approved'
      newFilePath = moveFile(snap.file_path, 'approved')
      await db.execute(
        `UPDATE portfolio_snapshots SET approval_status = ?, file_path = ?, approved_at = NOW() WHERE id = ?`,
        [newStatus, newFilePath, id]
      )

    } else if (action === 'reject') {
      newStatus   = 'rejected'
      newFilePath = moveFile(snap.file_path, 'rejected')
      await db.execute(
        `UPDATE portfolio_snapshots SET approval_status = ?, file_path = ?, rejection_reason = ? WHERE id = ?`,
        [newStatus, newFilePath, rejection_reason || '', id]
      )

    } else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }

    return NextResponse.json({ success: true, status: newStatus })
  } catch (err: unknown) {
    console.error('[Approve API]', err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

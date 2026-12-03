/**
 * XPMO AI — Authenticated File Download
 * GET /api/files/[id] — downloads the original XER/XML file for a snapshot
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import fs from 'fs'
import { getSessionUser, canSeeSnapshot } from '@/lib/sessionUser'

export const runtime = 'nodejs'

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

    const [rows]: any = await db.execute(
      'SELECT file_name, file_path, uploaded_by, is_demo FROM portfolio_snapshots WHERE id = ?',
      [params.id]
    )
    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    if (!canSeeSnapshot(user, rows[0])) {
      return NextResponse.json({ error: 'You do not have access to this file.' }, { status: 403 })
    }

    const { file_name, file_path } = rows[0]

    if (!file_path || !fs.existsSync(file_path)) {
      return NextResponse.json({ error: 'File not available on server' }, { status: 404 })
    }

    const buffer = fs.readFileSync(file_path)
    return new NextResponse(buffer, {
      headers: {
        'Content-Type':        'application/octet-stream',
        'Content-Disposition': `attachment; filename="${file_name}"`,
        'Content-Length':      String(buffer.length),
      },
    })
  } catch (err: unknown) {
    console.error('[File Download API]', err)
    return NextResponse.json({ error: 'Download failed' }, { status: 500 })
  }
}

/**
 * XPMO AI — Weekly P6 EV Update
 *
 * POST: accepts the P6 Projects-view EV export (xlsx/xls/csv/tsv) and applies
 * P6's OWN calculated EV values (BCWS/BCWP/AC/EAC/SPI/CPI/SV/CV/VAC) to all
 * matching snapshots by Project ID. This replaces the parser's approximations
 * with the exact numbers P6 shows.
 *
 * GET: { lastUpdate } — when EV data was last refreshed (for the weekly reminder).
 *
 * Matching rules: header texts per the standard export (match on text, not
 * column position). Rows with an empty "Project Baseline" cell are EPS nodes
 * and are skipped. Admins update all matched snapshots; other users only
 * their own uploads.
 *
 * Spreadsheet parsing uses exceljs (xlsx had an unfixable CVE). exceljs reads
 * .xlsx (zip-based) workbooks; a legacy binary .xls that fails to load returns
 * a clear "re-save as .xlsx or CSV" error instead of garbage.
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { query, ensureColumns } from '@/lib/db'
import { getSessionUser } from '@/lib/sessionUser'

export const runtime = 'nodejs'
export const maxDuration = 60

// Idempotent: checks information_schema and only ALTERs when a column is
// actually missing — no failed ALTER attempts / "Duplicate column" log noise
// on cold starts. Never throws; retries next call if the check itself failed.
let evColsEnsured = false
async function ensureEvCols() {
  if (evColsEnsured) return
  evColsEnsured = await ensureColumns([
    { table: 'portfolio_snapshots', column: 'ev_source',
      ddl: 'ALTER TABLE portfolio_snapshots ADD COLUMN ev_source VARCHAR(20) NULL' },
    { table: 'portfolio_snapshots', column: 'ev_updated_at',
      ddl: 'ALTER TABLE portfolio_snapshots ADD COLUMN ev_updated_at DATETIME NULL' },
  ])
}

function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null
  let s = String(v).trim()
  if (!s || s === '-') return null
  let neg = false
  if (s.startsWith('(') && s.endsWith(')')) { neg = true; s = s.slice(1, -1) }
  s = s.replace(/[$%\s,]/g, '')
  if (!s) return null
  const n = parseFloat(s)
  if (isNaN(n)) return null
  return neg ? -n : n
}

/** Minimal CSV/TSV line splitter with quote support. */
function splitLine(line: string, delim: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ } else inQ = false
      } else cur += ch
    } else if (ch === '"') inQ = true
    else if (ch === delim) { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}

/** exceljs cell value → plain display string (mirrors xlsx raw:false defval:'' output). */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (Array.isArray(o.richText)) {
      return (o.richText as Array<{ text?: string }>).map(t => t.text ?? '').join('')
    }
    if (o.result !== undefined) return cellText(o.result) // formula cell → computed result
    if (o.text !== undefined) return String(o.text)       // hyperlink cell
    if (o.error !== undefined) return ''                  // error cell (#N/A etc.)
    return ''
  }
  return String(v)
}

async function fileToRows(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase()
  const buf = Buffer.from(await file.arrayBuffer())

  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    try {
      const ExcelJS = (await import('exceljs')).default
      const wb = new ExcelJS.Workbook()
      // exceljs typings predate Node 20's Buffer<ArrayBuffer> generic — cast to its declared param type
      await wb.xlsx.load(buf as unknown as Parameters<typeof wb.xlsx.load>[0])
      const ws = wb.worksheets[0]
      if (!ws) return []
      const colCount = ws.columnCount
      const aoa: string[][] = []
      ws.eachRow({ includeEmpty: true }, (row) => {
        const out: string[] = []
        for (let c = 1; c <= colCount; c++) {
          out.push(cellText(row.getCell(c).value))
        }
        aoa.push(out)
      })
      return aoa
    } catch {
      throw new Error(
        'Could not read this Excel file. If it is a legacy binary .xls export, ' +
        'please re-save it as .xlsx (or export as CSV) and upload again.'
      )
    }
  }

  // CSV / TSV / TXT — auto-detect delimiter
  const text = buf.toString('utf-8').replace(/^﻿/, '')
  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0)
  const delim = (lines[0] || '').includes('\t') ? '\t' : ','
  return lines.map(l => splitLine(l, delim))
}

// Header text → field key (matched case-insensitively, exact text)
const HEADER_MAP: Record<string, string> = {
  'project id':                    'projectId',
  'project name':                  'projectName',
  'project baseline':              'baseline',
  'actual cost':                   'ac',
  'budget at completion':          'bac',
  'cost performance index':        'cpi',
  'cost variance':                 'cv',
  'earned value cost':             'bcwp',
  'estimate at completion cost':   'eac',
  'planned value cost':            'bcws',
  'schedule performance index':    'spi',
  'schedule variance':             'sv',
  'variance at completion':        'vac',
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  await ensureEvCols()
  try {
    const [rows]: any = await db.execute(
      'SELECT MAX(ev_updated_at) AS lastUpdate FROM portfolio_snapshots')
    return NextResponse.json({ lastUpdate: rows?.[0]?.lastUpdate ?? null })
  } catch {
    return NextResponse.json({ lastUpdate: null })
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated. Please sign in.' }, { status: 401 })
  await ensureEvCols()

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) return NextResponse.json({ error: 'No file provided.' }, { status: 400 })

    const rows = await fileToRows(file)
    if (rows.length < 2) return NextResponse.json({ error: 'File appears to be empty.' }, { status: 400 })

    // Locate the header row (the one containing "Project ID")
    let headerIdx = -1
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
      if (rows[i].some(c => c.trim().toLowerCase() === 'project id')) { headerIdx = i; break }
    }
    if (headerIdx === -1) {
      return NextResponse.json({ error: 'Could not find a "Project ID" column — is this the P6 Projects EV export?' }, { status: 400 })
    }

    const colIdx: Record<string, number> = {}
    rows[headerIdx].forEach((h, i) => {
      const key = HEADER_MAP[h.trim().toLowerCase()]
      if (key !== undefined && colIdx[key] === undefined) colIdx[key] = i
    })
    if (colIdx.projectId === undefined || (colIdx.bcwp === undefined && colIdx.spi === undefined)) {
      return NextResponse.json({ error: 'Export is missing EV columns (Earned Value Cost / SPI).' }, { status: 400 })
    }

    // Build Project ID → EV metrics map (project rows only: baseline cell non-empty)
    const cell = (r: string[], k: string) => (colIdx[k] !== undefined ? r[colIdx[k]] ?? '' : '')
    const evMap = new Map<string, Record<string, number | null>>()
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i]
      const pid = String(cell(r, 'projectId') || '').trim()
      if (!pid) continue
      const baseline = String(cell(r, 'baseline') || '').trim()
      if (!baseline) continue // EPS node row — skip
      evMap.set(pid.toLowerCase(), {
        ac:   parseNum(cell(r, 'ac')),
        bac:  parseNum(cell(r, 'bac')),
        cpi:  parseNum(cell(r, 'cpi')),
        cv:   parseNum(cell(r, 'cv')),
        bcwp: parseNum(cell(r, 'bcwp')),
        eac:  parseNum(cell(r, 'eac')),
        bcws: parseNum(cell(r, 'bcws')),
        spi:  parseNum(cell(r, 'spi')),
        sv:   parseNum(cell(r, 'sv')),
        vac:  parseNum(cell(r, 'vac')),
      })
    }
    if (evMap.size === 0) {
      return NextResponse.json({ error: 'No project rows found in the export.' }, { status: 400 })
    }

    // Match against snapshots (workspace rules: admin = all, others = own uploads)
    const [snapRows]: any = await db.execute(
      'SELECT id, project_id, uploaded_by FROM portfolio_snapshots')
    const updated: string[] = []
    for (const s of snapRows || []) {
      const pid = String(s.project_id || '').trim().toLowerCase()
      if (!pid || !evMap.has(pid)) continue
      if (user.role !== 'admin' && s.uploaded_by !== user.id) continue
      const m = evMap.get(pid)!
      const pct = m.bcwp !== null && m.bac !== null && m.bac > 0 ? (m.bcwp / m.bac) * 100 : null
      await db.execute(
        `UPDATE portfolio_snapshots SET
           bcws = COALESCE(?, bcws),  bcwp = COALESCE(?, bcwp),
           ac   = COALESCE(?, ac),    eac  = COALESCE(?, eac),
           bac  = COALESCE(?, bac),
           spi  = COALESCE(?, spi),   cpi  = COALESCE(?, cpi),
           sv   = COALESCE(?, sv),    cv   = COALESCE(?, cv),
           vac  = COALESCE(?, vac),
           percent_complete = COALESCE(?, percent_complete),
           ev_source = 'p6-export', ev_updated_at = NOW()
         WHERE id = ?`,
        [m.bcws, m.bcwp, m.ac, m.eac, m.bac, m.spi, m.cpi, m.sv, m.cv, m.vac, pct, s.id]
      )
      updated.push(String(s.project_id))
    }

    const matchedIds = new Set(updated.map(u => u.toLowerCase()))
    const unmatched = Array.from(evMap.keys()).filter(k => !matchedIds.has(k))

    return NextResponse.json({
      success: true,
      projectsInFile: evMap.size,
      snapshotsUpdated: updated.length,
      updated,
      unmatchedInFile: unmatched.length,
    })
  } catch (err: unknown) {
    console.error('[EV Update API]', err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: `EV update failed: ${msg}` }, { status: 500 })
  }
}

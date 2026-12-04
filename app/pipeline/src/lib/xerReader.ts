/**
 * xerReader — tab-delimited XER → in-memory table map (spec §6.1).
 *
 * Faithfulness rules (round-trip gate §10.1):
 *  - Unknown tables/fields are preserved verbatim (pass-through).
 *  - Cell strings are never trimmed/normalised; rows may carry fewer cells
 *    than fields (P6 drops trailing empties) — we keep exactly what was read.
 *  - Encoding quirks per p6-file-understanding skill: utf-8 / utf-8-BOM for
 *    modern exports, latin-1 for v17-era files. latin1 is byte-lossless in
 *    Node, so write-back reproduces the original bytes exactly.
 *  - Line endings and the final %E terminator are recorded and reproduced.
 */
import * as fs from 'fs'
import { XerFile, XerTable, RowView } from '../types'

function decode(buf: Buffer): { text: string; encoding: 'utf8' | 'latin1'; hadBom: boolean } {
  let hadBom = false
  let body = buf
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    hadBom = true
    body = buf.subarray(3)
  }
  // Strict UTF-8 validation: TextDecoder with fatal throws on invalid sequences.
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(body)
    return { text, encoding: 'utf8', hadBom }
  } catch {
    // latin1 maps every byte 1:1 to U+0000..U+00FF — lossless round trip.
    return { text: body.toString('latin1'), encoding: 'latin1', hadBom }
  }
}

export function parseXer(buf: Buffer): XerFile {
  const { text, encoding, hadBom } = decode(buf)

  // Detect dominant EOL (spec expects CRLF; preserve whatever is there).
  const crlf = (text.match(/\r\n/g) || []).length
  const lfOnly = (text.match(/(?<!\r)\n/g) || []).length
  const eol = crlf >= lfOnly ? '\r\n' : '\n'

  const trailingNewline = text.endsWith('\n')
  const lines = text.split(/\r\n|\n/)
  if (trailingNewline) lines.pop() // split artifact: '' after final newline

  const file: XerFile = {
    ermhdr: [],
    tables: [],
    byName: new Map(),
    encoding,
    hadBom,
    eol,
    hadTerminator: false,
    trailingNewline,
  }

  let current: XerTable | null = null

  for (const line of lines) {
    if (line.startsWith('ERMHDR\t')) {
      file.ermhdr = line.split('\t').slice(1)
    } else if (line.startsWith('%T\t')) {
      current = { name: line.slice(3), fields: [], rows: [] }
      file.tables.push(current)
      file.byName.set(current.name, current)
    } else if (line.startsWith('%F\t')) {
      if (!current) throw new Error('XER structure error: %F before any %T')
      current.fields = line.slice(3).split('\t')
    } else if (line.startsWith('%R\t')) {
      if (!current) throw new Error('XER structure error: %R before any %T')
      current.rows.push(line.slice(3).split('\t'))
    } else if (line.startsWith('%E')) {
      file.hadTerminator = true
    } else if (line === '') {
      // tolerated blank line (none observed in fixtures; ignored on read,
      // regenerated files simply won't contain it — caught by round-trip
      // test if a source file ever has one mid-file)
    } else {
      throw new Error(`XER parse error: unrecognised line prefix: ${line.slice(0, 40)}`)
    }
  }

  if (!file.ermhdr.length) throw new Error('Not an XER file: missing ERMHDR')
  return file
}

export function readXer(filePath: string): XerFile {
  return parseXer(fs.readFileSync(filePath))
}

/** Field-name → index map for a table (computed once per table). */
export function fieldIndex(table: XerTable): Map<string, number> {
  const m = new Map<string, number>()
  table.fields.forEach((f, i) => m.set(f, i))
  return m
}

/** Read one cell by field name ('' when the row is shorter than the index). */
export function cell(table: XerTable, row: string[], field: string, idx?: Map<string, number>): string {
  const i = (idx ?? fieldIndex(table)).get(field)
  if (i === undefined) return ''
  return row[i] ?? ''
}

/** Set one cell by field name, padding the row when P6 trimmed trailing empties. */
export function setCell(table: XerTable, row: string[], field: string, value: string, idx?: Map<string, number>): void {
  const i = (idx ?? fieldIndex(table)).get(field)
  if (i === undefined) throw new Error(`Field ${field} not present on table ${table.name}`)
  while (row.length <= i) row.push('')
  row[i] = value
}

/** Row as name→value object (for read-mostly analysis code). */
export function rowView(table: XerTable, row: string[], idx?: Map<string, number>): RowView {
  const m = idx ?? fieldIndex(table)
  const out: RowView = {}
  for (const [f, i] of m) out[f] = row[i] ?? ''
  return out
}

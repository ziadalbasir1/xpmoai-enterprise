/**
 * xerWriter — in-memory tables → valid XER text (spec §6.1).
 *
 * Byte-faithful: same table order, same field order, same cell strings,
 * original encoding/BOM/EOL, ERMHDR preserved (export date updated only
 * when explicitly requested). The writer REGENERATES every line from the
 * parsed structure — it never echoes source text — so the §10.1 round-trip
 * test genuinely validates the reader+writer pair.
 */
import * as fs from 'fs'
import { XerFile } from '../types'

export interface WriteOptions {
  /** Replace the ERMHDR export-date cell (index 1) with this value. */
  exportDate?: string
}

export function serializeXer(file: XerFile, opts: WriteOptions = {}): Buffer {
  const eol = file.eol
  const parts: string[] = []

  const ermhdr = [...file.ermhdr]
  if (opts.exportDate !== undefined && ermhdr.length > 1) ermhdr[1] = opts.exportDate
  parts.push('ERMHDR\t' + ermhdr.join('\t'))

  for (const t of file.tables) {
    parts.push('%T\t' + t.name)
    parts.push('%F\t' + t.fields.join('\t'))
    for (const r of t.rows) parts.push('%R\t' + r.join('\t'))
  }

  if (file.hadTerminator) parts.push('%E')

  let text = parts.join(eol)
  if (file.trailingNewline) text += eol

  const body =
    file.encoding === 'utf8' ? Buffer.from(text, 'utf8') : Buffer.from(text, 'latin1')
  if (file.hadBom) return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body])
  return body
}

export function writeXer(filePath: string, file: XerFile, opts: WriteOptions = {}): void {
  // Nothing partial on failure (spec §6.6): write to temp, rename on success.
  const tmp = filePath + '.tmp'
  fs.writeFileSync(tmp, serializeXer(file, opts))
  fs.renameSync(tmp, filePath)
}

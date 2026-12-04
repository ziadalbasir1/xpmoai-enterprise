/**
 * XPMO AI Pipeline — shared types.
 */

/** One parsed %T table: field order preserved, rows are raw string cells. */
export interface XerTable {
  name: string
  fields: string[]
  /** Raw cell strings exactly as read; index-aligned with fields (rows may be shorter). */
  rows: string[][]
}

/** A fully parsed XER file, faithful enough to re-emit byte-identically. */
export interface XerFile {
  /** ERMHDR cells (without the leading 'ERMHDR' token). */
  ermhdr: string[]
  /** Tables in original file order. */
  tables: XerTable[]
  /** Fast lookup by table name (same object references as tables[]). */
  byName: Map<string, XerTable>
  /** 'utf8' (optionally BOM) or 'latin1' — write back with the same. */
  encoding: 'utf8' | 'latin1'
  hadBom: boolean
  /** Dominant line ending in source ('\r\n' per spec; preserved as found). */
  eol: string
  /** True when the file ended with the %E terminator line. */
  hadTerminator: boolean
  /** True when source ended with a trailing newline after the last line. */
  trailingNewline: boolean
}

/** Convenience row view: field-name → cell value. */
export type RowView = Record<string, string>

export type ProjectRole =
  | 'CLEAN_BASELINE'
  | 'AGED_BASELINE'
  | 'PROGRESSED'
  | 'RECOVERY'
  | 'STUB'

export interface ProjectStats {
  projId: number
  projShortName: string
  activityCount: number
  planStart: string | null
  lastRecalc: string | null
  minDate: string | null
  maxDate: string | null
  hasActualDates: boolean
  actualUnits: number
  actualCost: number
  physCompleteAvg: number
  physCompleteMax: number
  codeTypes: { type: string; values: number }[]
  resourceLoaded: boolean
  costRealism: 'real' | 'placeholder' | 'none'
}

export interface FamilyMember {
  projId: number
  projShortName: string
  role: ProjectRole
  primaryBaseline: boolean
}

export interface Family {
  familyId: string
  members: FamilyMember[]
  offsetDays: number
}

export interface ManifestRow {
  family_id: string
  proj_id: string
  new_proj_id: string
  role: ProjectRole
  primary_baseline: 'Y' | 'N'
  sector: string
  offset_days: number
  calendars_found: string
  wbs_conformance_pct: number
  id_pattern_detected: string
  id_pattern_coverage_pct: number
  existing_code_types: string
  crosswalk_status: 'auto' | 'review'
  predicted_tier_coverage: string
  compression_factor: number
  include: 'Y' | 'N'
  notes: string
}

export type Tier = 'T1' | 'T2' | 'T3' | 'T4' | 'T5'

export interface CodeAssignment {
  taskId: string
  codeType: string        // e.g. 0zXPMO_PHASE
  value: string           // e.g. CON
  tier: Tier
  confidence: number      // 0..1
}

/**
 * XPMO AI — 0zXPMO Global Activity Code Dictionary v2
 * File: src/lib/xpmoCodesV2.ts
 *
 * Source of truth: EPPM admin export 2026-07-11 (see XPMO_Code_Dictionary_v2.md
 * in repo root). The v1 dictionary (ENG/CON short codes + STRUCT composites)
 * was DELETED from EPPM on 2026-07-11 — never emit v1 values to P6 again.
 *
 * The internal classifier (wbsPhaseClassifier.ts) still uses v1 short values
 * (ENG, CIV, DWG…) as its canonical internal vocabulary; this module maps
 * those internals to the v2 code values at the P6 export boundary.
 *
 * v2 types in EPPM (8): 0zXPMO_PHASE (18), DISC (18), BOQ (21), TYPE (24),
 * LEVEL (42), ZONE (23), REGION (29), CITY (61). The classifier currently
 * produces PHASE / DISC / TYPE only; BOQ/LEVEL/ZONE/REGION/CITY are assigned
 * outside the app (Cowork workflow) and are NOT exported from here.
 */

// ─── v1 internal → v2 code value maps ───────────────────────────────────────

/** Classifier phase (v1 internal) → 0zXPMO_PHASE v2 value. OTH → '' (no code). */
export const PHASE_V1_TO_V2: Record<string, string> = {
  ENG: 'P-30-ENG', // Detailed Engineering & Design
  PRC: 'P-40-PRC', // Procurement & Supply
  CON: 'P-50-CON', // Construction / Execution
  COM: 'P-60-COM', // Commissioning & Start-up
  PMG: 'P-90-PMG', // Project Management (spanning)
  CLO: 'P-70-CLO', // Close-out
  OTH: '',
}

/** Classifier discipline (v1 internal) → 0zXPMO_DISC v2 value. */
export const DISC_V1_TO_V2: Record<string, string> = {
  CIV: 'D-15-CIV', // Civil
  STR: 'D-20-STR', // Structural
  MEC: 'D-30-MEC', // Mechanical
  PIP: 'D-30-MEC', // v2 has no piping discipline — mechanical pipework per D-30 description
  UTL: 'D-60-UTL', // Dry Utilities / External Services
  ELE: 'D-45-ELE', // Electrical
  INS: 'D-50-ICT', // Instrumentation, Control & Telecom
  ARC: 'D-25-ARC', // Architectural
  HSE: 'D-75-HSE', // HSE / Temporary Works
  GEN: 'D-05-GEN', // General / Project-wide
}

/** Classifier dtype (v1 internal) → 0zXPMO_TYPE v2 value. '' → '' (no code). */
export const DTYPE_V1_TO_TYPE_V2: Record<string, string> = {
  DWG:  'T-25-DWG', // Drawing / Model
  CALC: 'T-20-CAL', // Calculation / Analysis
  SPEC: 'T-30-SPC', // Specification / Datasheet
  SUB:  'T-35-SUB', // Submittal / Approval
  FAB:  'T-50-FAB', // Fabrication / Manufacture
  DLV:  'T-60-DLV', // Delivery / Shipment
  INST: 'T-80-INS', // Installation / Erection
  TEST: 'T-90-TST', // Testing / Pre-commissioning
  HND:  'T-96-HND', // Handover / Documentation
}

// ─── v2 value whitelists (export validation — never emit a value not here) ──

export const V2_PHASE_VALUES = new Set([
  'P-05-OPP', 'P-10-PFS', 'P-15-FS', 'P-20-INI', 'P-25-FEED', 'P-30-ENG',
  'P-35-TEN', 'P-40-PRC', 'P-45-MOB', 'P-50-CON', 'P-55-PCM', 'P-60-COM',
  'P-65-HND', 'P-70-CLO', 'P-75-OPS', 'P-80-DEC', 'P-90-PMG', 'P-95-MST',
])

export const V2_DISC_VALUES = new Set([
  'D-05-GEN', 'D-10-SUR', 'D-15-CIV', 'D-20-STR', 'D-25-ARC', 'D-30-MEC',
  'D-35-WAT', 'D-40-FIR', 'D-45-ELE', 'D-50-ICT', 'D-55-PRO', 'D-60-UTL',
  'D-65-LSC', 'D-70-ENV', 'D-75-HSE', 'D-80-QAQ', 'D-85-COM', 'D-90-INT',
])

export const V2_TYPE_VALUES = new Set([
  'T-05-MOB', 'T-10-SUR', 'T-15-STD', 'T-20-CAL', 'T-25-DWG', 'T-30-SPC',
  'T-35-SUB', 'T-40-TEN', 'T-45-PO', 'T-50-FAB', 'T-55-FAT', 'T-60-DLV',
  'T-65-EXC', 'T-70-CST', 'T-75-BLD', 'T-80-INS', 'T-85-FIN', 'T-88-TRM',
  'T-90-TST', 'T-92-COM', 'T-94-INSP', 'T-96-HND', 'T-98-MST', 'T-99-MGT',
])

// ─── Mapping helpers ────────────────────────────────────────────────────────

function mapOrBlank(map: Record<string, string>, whitelist: Set<string>, v1: string | null | undefined): string {
  const v2 = map[(v1 || '').toUpperCase()] || ''
  return whitelist.has(v2) ? v2 : ''
}

/** v1 phase → v2 0zXPMO_PHASE value ('' when unmapped/OTH). */
export const toV2Phase = (v1?: string | null) => mapOrBlank(PHASE_V1_TO_V2, V2_PHASE_VALUES, v1)

/** v1 discipline → v2 0zXPMO_DISC value ('' when unmapped). */
export const toV2Disc = (v1?: string | null) => mapOrBlank(DISC_V1_TO_V2, V2_DISC_VALUES, v1)

/** v1 dtype → v2 0zXPMO_TYPE value ('' when unmapped/blank). */
export const toV2Type = (v1?: string | null) => mapOrBlank(DTYPE_V1_TO_TYPE_V2, V2_TYPE_VALUES, v1)

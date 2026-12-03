/**
 * XPMO AI — Phase Intelligence Classification Engine
 * File: src/lib/wbsPhaseClassifier.ts
 *
 * The SINGLE classification engine shared by the upload path and the live
 * bridge path. Classifies every WBS node and activity of a P6 schedule into
 * the XPMO unified standard (Phase / Discipline / Deliverable Type).
 *
 * Deterministic only: existing-code detection + keyword dictionaries +
 * fuzzy (token-set ratio) + human overrides. NO external AI/LLM calls — ever.
 *
 * Precedence per activity (first hit wins):
 *   0. override        (conf 100) — human correction from overrides tables
 *   1. existing_code   (conf 100) — phase-like activity code already assigned
 *   2. wbs_inherited   (conf 95)  — authoritative lifecycle WBS ancestor
 *   3. name_match      (conf 85)  — activity-name keyword match
 *   4. fuzzy           (conf = token-set ratio score, >= 80; always flagged)
 *   5. review_queue    (conf 0)   — phase OTH, listed for human review
 */

// ─── Standard value sets ────────────────────────────────────────────────────

export const PHASES = ['ENG', 'PRC', 'CON', 'COM', 'PMG', 'CLO', 'OTH'] as const;
export type Phase = typeof PHASES[number];

export const DISCIPLINES = ['CIV', 'STR', 'MEC', 'PIP', 'UTL', 'ELE', 'INS', 'ARC', 'HSE', 'GEN'] as const;
export type Discipline = typeof DISCIPLINES[number];

export const DTYPES = ['DWG', 'CALC', 'SPEC', 'SUB', 'FAB', 'DLV', 'INST', 'TEST', 'HND'] as const;
export type DType = typeof DTYPES[number] | '';

export type ClassificationSource =
  | 'override' | 'existing_code' | 'wbs_inherited' | 'name_match' | 'fuzzy' | 'review_queue';

// ─── Dictionary types ───────────────────────────────────────────────────────

/** How a dictionary token matches inside a normalized name. */
export type MatchMode =
  | 'word'    // strict word boundary both sides (short tokens: eng, po, mc, kv, hse, ifc…)
  | 'prefix'  // word starts with token, any suffix (excavat → excavation/excavate)
  | 'phrase'; // default: word boundary, last word tolerates a suffix (drawing → drawings)

/** One dictionary entry: a keyword/phrase mapped to a target value. */
export interface DictEntry<V extends string = string> {
  /** Keyword or phrase, pre-normalized (lowercase, single spaces). */
  token: string;
  value: V;
  mode?: MatchMode;
}

export interface PhaseDictionaries {
  /** WBS-name keywords → Phase */
  wbsPhase: DictEntry<Phase>[];
  /** Activity-name keywords → Phase */
  activityPhase: DictEntry<Phase>[];
  /** Name keywords → Discipline */
  discipline: DictEntry<Discipline>[];
  /** Name keywords → Deliverable Type */
  dtype: DictEntry<Exclude<DType, ''>>[];
  /** Code VALUE names/short-names → Phase (phase-like type detection + existing_code mapping) */
  phaseVal: DictEntry<Phase>[];
}

// ─── Input / output types ───────────────────────────────────────────────────

export interface WBSInput {
  wbsId: string;
  parentId: string | null;
  name: string;
  /** Level in tree; if 0/undefined it is recomputed internally. */
  level?: number;
}

export interface ActivityInput {
  taskId: string;
  taskCode: string;
  taskName: string;
  wbsId: string;
  /** P6 task_type, e.g. TT_Task, TT_Mile, TT_FinMile, TT_LOE, TT_WBS */
  taskType: string;
  /** BAC = sum(TASKRSRC.target_cost) + TASK.target_expense_cost */
  bac: number;
}

export interface CodeTypeInput {
  typeId: string;
  typeName: string;
  /** e.g. AS_Global / AS_Project (actv_code_type_scope) */
  scope: string;
}

export interface CodeValueInput {
  valueId: string;
  typeId: string;
  shortName: string;
  name: string;
}

export interface CodeAssignInput {
  taskId: string;
  valueId: string;
}

/** Human overrides: normalized name → forced value (per project). */
export interface ClassifierOverrides {
  wbsPhase?: Map<string, Phase>;
  activityPhase?: Map<string, Phase>;
  activityDiscipline?: Map<string, Discipline>;
  activityDtype?: Map<string, DType>;
}

export type ProjectTypeHint = 'UGC' | 'OHTL' | 'SS' | 'BLDG' | 'INFRA' | 'EARTHWORKS' | 'WATER' | 'UNKNOWN';

export interface ClassifierInput {
  projectCode: string;
  wbsNodes: WBSInput[];
  activities: ActivityInput[];
  codeTypes: CodeTypeInput[];
  codeValues: CodeValueInput[];
  codeAssignments: CodeAssignInput[];
  /** Building-context rule etc. Defaults to UNKNOWN. */
  projectType?: ProjectTypeHint;
  overrides?: ClassifierOverrides;
}

// ─── Result types ───────────────────────────────────────────────────────────

export interface WBSClassification {
  wbsId: string;
  name: string;
  level: number;
  phase: Phase | null;
  /** wbsId of the ancestor (or self) whose keyword match claimed this node. */
  claimedBy: string | null;
  matchedToken: string | null;
  /** True when this node itself matched (it claims its subtree). */
  isClaimRoot: boolean;
}

export interface ActivityClassification {
  taskId: string;
  taskCode: string;
  taskName: string;
  wbsId: string;
  bac: number;
  phase: Phase;
  discipline: Discipline;
  dtype: DType;
  source: ClassificationSource;
  confidence: number;
  /** Token / code value / fuzzy target that produced the phase. */
  evidence: string;
  /** Set when code-derived phase disagrees with WBS-derived phase. */
  conflict?: { codePhase: Phase; wbsPhase: Phase };
}

export interface PhaseLikeTypeReport {
  typeId: string;
  typeName: string;
  scope: string;
  accepted: boolean;
  reason: string;
  valueCount: number;
  mappedCount: number;
  distinctPhases: Phase[];
}

export interface NameConflict {
  id: string;            // wbsId or taskId
  kind: 'wbs' | 'activity';
  name: string;
  chosen: Phase;
  chosenToken: string;
  rejected: { phase: Phase; token: string; position: number }[];
}

export interface LevelAnomaly {
  wbsId: string;
  name: string;
  level: number;
  phase: Phase;
  issue: 'phase_at_deep_level' | 'phase_missing';
}

export interface FuzzyMatchRecord {
  taskId: string;
  taskCode: string;
  taskName: string;
  target: string;
  score: number;
  phase: Phase;
  bac: number;
}

export interface UnmatchedRecord {
  taskId: string;
  taskCode: string;
  taskName: string;
  wbsPath: string;
  bac: number;
}

export interface PhaseSplitRow {
  phase: Phase;
  bac: number;
  bacPct: number;
  activityCount: number;
  countPct: number;
}

export interface DisciplineSplitRow {
  discipline: Discipline;
  bac: number;
  bacPct: number;
  activityCount: number;
}

export interface SourceSplitRow {
  source: ClassificationSource;
  activityCount: number;
  bac: number;
  bacPct: number;
}

export interface ClassificationReport {
  projectCode: string;
  totalActivities: number;
  totalBAC: number;
  /** BAC-weighted % of activities with a phase other than review_queue OTH. */
  coverageBacPct: number;
  coverageCountPct: number;
  coverageBand: 'green' | 'amber' | 'red';
  primarySource: ClassificationSource;
  sourceSplit: SourceSplitRow[];
  phaseSplit: PhaseSplitRow[];
  disciplineSplit: DisciplineSplitRow[];
  phaseLikeTypes: PhaseLikeTypeReport[];
  fuzzyMatches: FuzzyMatchRecord[];
  unmatched: UnmatchedRecord[];      // review queue, BAC desc
  nameConflicts: NameConflict[];
  levelAnomalies: LevelAnomaly[];
  /** Activities where existing-code phase disagrees with WBS-inherited phase. */
  sourceConflicts: { taskId: string; taskCode: string; codePhase: Phase; wbsPhase: Phase }[];
  reviewCount: number;
  projectTypeDetected: ProjectTypeHint;
}

export interface ClassifierResult {
  wbs: WBSClassification[];
  activities: ActivityClassification[];
  report: ClassificationReport;
}

// ─── Normalization ──────────────────────────────────────────────────────────

/** Lowercase; & - _ / → space; strip punctuation; collapse whitespace. */
export function normalizeName(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[&\-_/]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Escape a string for use inside a RegExp. */
function reEscape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const tokenRegexCache = new Map<string, RegExp>();

/** Regex for a normalized token according to its match mode. */
function tokenRegex(token: string, mode: MatchMode): RegExp {
  const key = mode + '\u0000' + token;
  let re = tokenRegexCache.get(key);
  if (!re) {
    const body = reEscape(token).replace(/\s+/g, '\\s+');
    if (mode === 'word')        re = new RegExp(`(?:^|\\s)${body}(?=\\s|$)`, 'u');
    else if (mode === 'prefix') re = new RegExp(`(?:^|\\s)${body}`, 'u');
    else                        re = new RegExp(`(?:^|\\s)${body}[\\p{L}\\p{N}]{0,3}(?=\\s|$)`, 'u');
    tokenRegexCache.set(key, re);
  }
  return re;
}

export interface KeywordHit<V extends string> {
  value: V;
  token: string;
  position: number;
}

/**
 * Find all dictionary hits in a normalized name, sorted by keyword position,
 * then by longer token first (more specific wins on ties).
 */
export function matchKeywords<V extends string>(normName: string, dict: DictEntry<V>[]): KeywordHit<V>[] {
  if (!normName) return [];
  const hits: KeywordHit<V>[] = [];
  for (const entry of dict) {
    const m = tokenRegex(entry.token, entry.mode ?? 'phrase').exec(normName);
    if (m) {
      // position of the token itself (skip the leading separator if present)
      const offset = m[0].length - m[0].trimStart().length;
      hits.push({ value: entry.value, token: entry.token, position: m.index + offset });
    }
  }
  hits.sort((a, b) => a.position - b.position || b.token.length - a.token.length);
  return hits;
}

// ─── Fuzzy matching (token-set ratio, fuzzywuzzy-compatible) ────────────────

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  let curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

function simRatio(a: string, b: string): number {
  if (!a.length && !b.length) return 100;
  const dist = levenshtein(a, b);
  return Math.round((1 - dist / Math.max(a.length, b.length)) * 100);
}

/** Token-set ratio (0–100) between two normalized strings. */
export function tokenSetRatio(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter(Boolean));
  const tb = new Set(b.split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  const inter: string[] = [];
  const diffA: string[] = [];
  const diffB: string[] = [];
  for (const t of Array.from(ta).sort()) (tb.has(t) ? inter : diffA).push(t);
  for (const t of Array.from(tb).sort()) if (!ta.has(t)) diffB.push(t);
  const s0 = inter.join(' ');
  const s1 = (s0 + ' ' + diffA.join(' ')).trim();
  const s2 = (s0 + ' ' + diffB.join(' ')).trim();
  return Math.max(simRatio(s0, s1), simRatio(s0, s2), simRatio(s1, s2));
}

// ─── Phase-like code TYPE detection ────────────────────────────────────────

const BANNED_PHASE_SIGNALS = new Set(['general']);

/** Map one code value (short name or full name) to a Phase via the phaseVal dictionary. */
function mapValueToPhase(shortName: string, name: string, dicts: PhaseDictionaries): Phase | null {
  const ns = normalizeName(shortName);
  const nn = normalizeName(name);
  if (BANNED_PHASE_SIGNALS.has(ns) || BANNED_PHASE_SIGNALS.has(nn)) return null;
  // Exact match on the whole value first, then keyword containment.
  for (const e of dicts.phaseVal) {
    if (ns === e.token || nn === e.token) return e.value;
  }
  const hits = matchKeywords(nn || ns, dicts.phaseVal);
  const valid = hits.filter(h => !BANNED_PHASE_SIGNALS.has(h.token));
  return valid.length ? valid[0].value : null;
}

/** Strip the XER-import duplicate marker: `Name *` ≡ `Name`. */
function logicalTypeName(typeName: string): string {
  return (typeName || '').replace(/\s*\*\s*$/, '').trim();
}

interface PhaseLikeDetection {
  reports: PhaseLikeTypeReport[];
  /** valueId → Phase for every value of every ACCEPTED type. */
  valuePhase: Map<string, Phase>;
}

/**
 * A code type qualifies as phase-like iff:
 *  - ≥50% of its VALUES map through the phase dictionary, AND
 *  - those values map to ≥2 distinct phases.
 * Values are matched, not the type name. `Name` and `Name *` are the same
 * logical type (dedupe, prefer project scope).
 */
export function detectPhaseLikeTypes(
  codeTypes: CodeTypeInput[],
  codeValues: CodeValueInput[],
  dicts: PhaseDictionaries
): PhaseLikeDetection {
  // Dedupe logical types: prefer project scope over global.
  const byLogical = new Map<string, CodeTypeInput[]>();
  for (const t of codeTypes) {
    const key = logicalTypeName(t.typeName).toLowerCase();
    if (!byLogical.has(key)) byLogical.set(key, []);
    byLogical.get(key)!.push(t);
  }

  const preferred = new Set<string>();
  byLogical.forEach(group => {
    const proj = group.find(t => /project/i.test(t.scope));
    preferred.add((proj ?? group[0]).typeId);
  });

  const valuesByType = new Map<string, CodeValueInput[]>();
  for (const v of codeValues) {
    if (!valuesByType.has(v.typeId)) valuesByType.set(v.typeId, []);
    valuesByType.get(v.typeId)!.push(v);
  }

  const reports: PhaseLikeTypeReport[] = [];
  const valuePhase = new Map<string, Phase>();

  for (const t of codeTypes) {
    const vals = valuesByType.get(t.typeId) ?? [];
    const mapped: { v: CodeValueInput; phase: Phase }[] = [];
    for (const v of vals) {
      const p = mapValueToPhase(v.shortName, v.name, dicts);
      if (p) mapped.push({ v, phase: p });
    }
    const distinct = Array.from(new Set(mapped.map(m => m.phase)));
    const dupSkipped = !preferred.has(t.typeId);
    const enoughMapped = vals.length > 0 && mapped.length / vals.length >= 0.5;
    const enoughPhases = distinct.length >= 2;
    const accepted = !dupSkipped && enoughMapped && enoughPhases;

    reports.push({
      typeId: t.typeId,
      typeName: t.typeName,
      scope: t.scope,
      accepted,
      reason: dupSkipped
        ? 'duplicate of same logical type (Name *) — project-scope copy preferred'
        : !enoughMapped
          ? `only ${mapped.length}/${vals.length} values map to phases (<50%)`
          : !enoughPhases
            ? `values map to ${distinct.length} distinct phase(s) (<2) — not a phase axis`
            : `qualified: ${mapped.length}/${vals.length} values map to ${distinct.length} phases`,
      valueCount: vals.length,
      mappedCount: mapped.length,
      distinctPhases: distinct,
    });

    if (accepted) for (const m of mapped) valuePhase.set(m.v.valueId, m.phase);
  }

  return { reports, valuePhase };
}

// ─── Project type detection ────────────────────────────────────────────────

const BLDG_SIGNALS = ['floor', 'building', 'villa', 'annex', 'block work', 'blockwork', 'masonry', 'finishes', 'joinery', 'plaster', 'skeleton'];
const EARTHWORK_SIGNALS = ['earthwork', 'earthworks', 'excavation', 'grading', 'cut and fill', 'site preparation'];
const PREFIX_TYPE: { re: RegExp; t: ProjectTypeHint }[] = [
  { re: /^a\.ug/i, t: 'UGC' },
  { re: /^a\.oh/i, t: 'OHTL' },
  { re: /^a\.ss/i, t: 'SS' },
];

export function detectProjectType(input: ClassifierInput): ProjectTypeHint {
  if (input.projectType && input.projectType !== 'UNKNOWN') return input.projectType;
  // 1. Activity-ID / WBS prefix match
  for (const a of input.activities.slice(0, 200)) {
    for (const p of PREFIX_TYPE) if (p.re.test(a.taskCode)) return p.t;
  }
  // 2. Content match: building vocabulary across WBS names + code values
  const corpus = [
    normalizeName(input.projectCode),
    ...input.wbsNodes.map(w => normalizeName(w.name)),
    ...input.codeValues.map(v => normalizeName(v.name)),
  ].join(' | ');
  if (EARTHWORK_SIGNALS.some(s => corpus.includes(s))) return 'EARTHWORKS';
  let bldgHits = 0;
  for (const s of BLDG_SIGNALS) if (corpus.includes(s)) bldgHits++;
  if (bldgHits >= 3) return 'BLDG';
  return 'UNKNOWN';
}

// ─── WBS tree classification ────────────────────────────────────────────────

interface WBSWalkResult {
  classifications: Map<string, WBSClassification>;
  conflicts: NameConflict[];
  anomalies: LevelAnomaly[];
}

/**
 * Recognise compact phase markers only when they are explicit WBS structure
 * evidence: a terminal WBS-code segment or a parenthetical suffix in the WBS
 * name. This avoids treating ordinary two-letter words as phase codes.
 */
function explicitWbsPhase(node: WBSInput): { phase: Phase; token: string } | null {
  const markerMap: Record<string, Phase> = {
    MS: 'OTH', PF: 'PMG', TE: 'ENG', PR: 'PRC', CN: 'CON', HO: 'CLO',
    ENG: 'ENG', PRC: 'PRC', CON: 'CON', COM: 'COM', PMG: 'PMG', CLO: 'CLO',
  };
  const nameMarker = node.name.match(/\(([A-Za-z]{2,3})\)\s*$/)?.[1]?.toUpperCase();
  const codeMarker = node.wbsId.match(/(?:^|[.\-_])([A-Za-z]{2,3})\s*$/)?.[1]?.toUpperCase();
  const marker = nameMarker && markerMap[nameMarker] ? nameMarker
    : codeMarker && markerMap[codeMarker] ? codeMarker : null;
  return marker ? { phase: markerMap[marker], token: `WBS marker ${marker}` } : null;
}

/**
 * Walk the tree top-down. The SHALLOWEST matching ancestor claims its entire
 * subtree — descendants are never re-classified (no double counting).
 * Multi-phase conflicts inside one name: earliest keyword position wins.
 */
export function classifyWBS(
  wbsNodes: WBSInput[],
  dicts: PhaseDictionaries,
  overrides?: Map<string, Phase>
): WBSWalkResult {
  const byId = new Map<string, WBSInput>();
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const n of wbsNodes) byId.set(n.wbsId, n);
  for (const n of wbsNodes) {
    if (n.parentId && byId.has(n.parentId)) {
      if (!children.has(n.parentId)) children.set(n.parentId, []);
      children.get(n.parentId)!.push(n.wbsId);
    } else {
      roots.push(n.wbsId);
    }
  }

  const classifications = new Map<string, WBSClassification>();
  const conflicts: NameConflict[] = [];
  const anomalies: LevelAnomaly[] = [];

  // BFS from roots so levels are known and parents processed first.
  const queue: { id: string; level: number; inherited: WBSClassification | null }[] =
    roots.map(id => ({ id, level: 0, inherited: null }));

  while (queue.length) {
    const { id, level, inherited } = queue.shift()!;
    const node = byId.get(id)!;
    const norm = normalizeName(node.name);

    let cls: WBSClassification;
    if (inherited) {
      // Subtree already claimed — never re-classify.
      cls = {
        wbsId: id, name: node.name, level,
        phase: inherited.phase, claimedBy: inherited.claimedBy,
        matchedToken: inherited.matchedToken, isClaimRoot: false,
      };
    } else {
      let phase: Phase | null = null;
      let token: string | null = null;
      const forced = overrides?.get(norm);
      if (forced) {
        phase = forced; token = '(override)';
      } else {
        const explicit = level > 0 ? explicitWbsPhase(node) : null;
        if (explicit) {
          phase = explicit.phase;
          token = explicit.token;
        }
        // Level 0 is the project title/root, not a lifecycle bucket. It is
        // useful for project-type detection but must never claim every phase.
        if (!phase && level > 0) {
        const hits = matchKeywords(norm, dicts.wbsPhase);
        if (hits.length) {
          phase = hits[0].value;
          token = hits[0].token;
          const others = hits.filter(h => h.value !== hits[0].value);
          if (others.length) {
            conflicts.push({
              id, kind: 'wbs', name: node.name,
              chosen: hits[0].value, chosenToken: hits[0].token,
              rejected: others.map(o => ({ phase: o.value, token: o.token, position: o.position })),
            });
          }
        }
        }
      }
      cls = {
        wbsId: id, name: node.name, level,
        phase, claimedBy: phase ? id : null,
        matchedToken: token, isClaimRoot: phase !== null,
      };
      if (phase && level >= 4) {
        anomalies.push({ wbsId: id, name: node.name, level, phase, issue: 'phase_at_deep_level' });
      }
    }

    classifications.set(id, cls);
    const kids = children.get(id) ?? [];
    for (const k of kids) {
      queue.push({ id: k, level: level + 1, inherited: cls.phase ? cls : null });
    }
  }

  return { classifications, conflicts, anomalies };
}

// ─── Activity DISC / DTYPE resolution ───────────────────────────────────────

const MILESTONE_TYPES = new Set(['TT_Mile', 'TT_FinMile']);

/** WBS names that are generic buckets, banned as discipline-fallback signals. */
const WBS_FALLBACK_STOPWORDS = new Set(['equipment', 'general', 'others', 'miscellaneous', 'misc']);

/** Chainage/station WBS labels ("0+000 to 16+500 (CS, DN 800)") carry no
 * discipline info of their own — the PARENT node describes the system. */
function isChainageLabel(rawName: string): boolean {
  return /\d+\+\d{2,}/.test(rawName);
}

function resolveDiscipline(
  normAct: string,
  wbsChain: { raw: string; norm: string }[],
  dicts: PhaseDictionaries,
  projectType: ProjectTypeHint,
  override?: Discipline
): Discipline {
  if (override) return override;
  let hits = matchKeywords(normAct, dicts.discipline);
  if (!hits.length && wbsChain.length && !WBS_FALLBACK_STOPWORDS.has(wbsChain[0].norm)) {
    // Fall back to the activity's OWN WBS node name only — walking the whole
    // ancestor chain over-classifies (validated against the four dry-run files).
    // Bare generic bucket names ("Equipment", "General"…) are not discipline signals.
    hits = matchKeywords(wbsChain[0].norm, dicts.discipline);
    // Chainage-label nodes defer to their parent (pipeline sections etc.).
    if (!hits.length && isChainageLabel(wbsChain[0].raw) && wbsChain.length > 1) {
      hits = matchKeywords(wbsChain[1].norm, dicts.discipline);
    }
  }
  let disc: Discipline = hits.length ? hits[0].value : 'GEN';
  // Building-context rule (§4.4, calibrated on the MQH dry-run file):
  //  - sewer/drainage in a building is plumbing → MEC;
  //  - BARE pipe/pipes (a terse name that says nothing else, <=3 words) → MEC;
  //  - pipe mentions inside longer system names (conduits, boxes, fittings…)
  //    keep their UTL classification — they are NOT bare signals.
  if (projectType === 'BLDG' && disc === 'UTL' && hits.length) {
    const tok = hits[0].token;
    // Sewer piping rough-in / buried systems are plumbing scope → MEC;
    // fixture/final-fix sewer items and non-bare pipe mentions stay UTL.
    if (tok === 'sewer' && /(?:^|\s)(?:pipes?|underground)(?=\s|$)/.test(normAct)) disc = 'MEC';
    else if (/^pipes?$/.test(tok) && normAct.split(' ').length <= 3) disc = 'MEC';
  }
  // Earthworks is civil by default. Specific activity/WBS evidence (electrical,
  // mechanical, utilities, etc.) still wins when it exists.
  if (projectType === 'EARTHWORKS' && !hits.length) disc = 'CIV';
  return disc;
}

function resolveDtype(
  normAct: string,
  wbsChain: { raw: string; norm: string }[],
  taskType: string,
  dicts: PhaseDictionaries,
  override?: DType
): DType {
  if (override !== undefined && override !== null && override !== ('' as DType)) return override;
  let hits = matchKeywords(normAct, dicts.dtype);
  if (!hits.length && wbsChain.length) {
    hits = matchKeywords(wbsChain[0].norm, dicts.dtype);
  }
  if (hits.length) return hits[0].value;
  if (MILESTONE_TYPES.has(taskType)) return 'HND';
  return '';
}

// ─── Main entry point ───────────────────────────────────────────────────────

export function classifySchedule(input: ClassifierInput, dicts: PhaseDictionaries): ClassifierResult {
  const projectType = detectProjectType(input);

  // 1. Phase-like code type detection + per-value phase map
  const detection = detectPhaseLikeTypes(input.codeTypes, input.codeValues, dicts);

  // Preference among accepted types: project scope first, then higher mapped
  // ratio, then more distinct phases. Used when one task carries assignments
  // from several accepted types.
  const acceptedRank = new Map<string, number>();
  detection.reports
    .filter(r => r.accepted)
    .sort((a, b) => {
      const pa = /project/i.test(a.scope) ? 0 : 1;
      const pb = /project/i.test(b.scope) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const ra = a.valueCount ? a.mappedCount / a.valueCount : 0;
      const rb = b.valueCount ? b.mappedCount / b.valueCount : 0;
      if (rb !== ra) return rb - ra;
      return b.distinctPhases.length - a.distinctPhases.length;
    })
    .forEach((r, i) => acceptedRank.set(r.typeId, i));

  const valueType = new Map<string, string>();   // valueId → typeId
  for (const v of input.codeValues) valueType.set(v.valueId, v.typeId);
  const valueName = new Map<string, string>();
  for (const v of input.codeValues) valueName.set(v.valueId, v.name || v.shortName);

  // Per-task best (lowest-rank) accepted-code phase
  const taskCodePhase = new Map<string, { phase: Phase; rank: number; evidence: string }>();
  for (const asg of input.codeAssignments) {
    const phase = detection.valuePhase.get(asg.valueId);
    if (!phase) continue;
    const typeId = valueType.get(asg.valueId);
    const rank = typeId !== undefined ? acceptedRank.get(typeId) : undefined;
    if (rank === undefined) continue;
    const prev = taskCodePhase.get(asg.taskId);
    if (!prev || rank < prev.rank) {
      taskCodePhase.set(asg.taskId, { phase, rank, evidence: valueName.get(asg.valueId) ?? asg.valueId });
    }
  }

  // 2. WBS classification
  const wbsWalk = classifyWBS(input.wbsNodes, dicts, input.overrides?.wbsPhase);

  // WBS name chain (self → root) per wbsId, for DISC/DTYPE fallback + paths
  const wbsById = new Map<string, WBSInput>();
  for (const n of input.wbsNodes) wbsById.set(n.wbsId, n);
  function wbsChain(wbsId: string): WBSInput[] {
    const chain: WBSInput[] = [];
    let cur = wbsById.get(wbsId);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.wbsId)) {
      seen.add(cur.wbsId);
      chain.push(cur);
      cur = cur.parentId ? wbsById.get(cur.parentId) : undefined;
    }
    return chain;
  }

  // 3. Per-activity classification (precedence chain)
  const activities: ActivityClassification[] = [];
  const conflicts = [...wbsWalk.conflicts];
  const fuzzyMatches: FuzzyMatchRecord[] = [];
  const sourceConflicts: ClassificationReport['sourceConflicts'] = [];

  // Fuzzy corpus: activity-phase dictionary tokens with >= 2 words or >= 6 chars
  const fuzzyCorpus = dicts.activityPhase.filter(e => e.token.length >= 6 || e.token.includes(' '));

  for (const act of input.activities) {
    const normAct = normalizeName(act.taskName);
    const chain = wbsChain(act.wbsId);
    const discChain = chain.map(w => ({ raw: w.name, norm: normalizeName(w.name) }));
    const wbsCls = wbsWalk.classifications.get(act.wbsId);
    const wbsPhase = wbsCls?.phase ?? null;

    let phase: Phase | null = null;
    let source: ClassificationSource = 'review_queue';
    let confidence = 0;
    let evidence = '';

    const forced = input.overrides?.activityPhase?.get(normAct);
    const codeHit = taskCodePhase.get(act.taskId);

    if (forced) {
      phase = forced; source = 'override'; confidence = 100; evidence = '(override)';
    } else if (wbsPhase) {
      // A clear lifecycle WBS is the governing schedule structure. Existing
      // activity-code values under that branch are inputs to correct, not a
      // competing phase classification.
      phase = wbsPhase; source = 'wbs_inherited'; confidence = 95;
      evidence = wbsCls?.matchedToken ?? '';
    } else if (codeHit) {
      phase = codeHit.phase; source = 'existing_code'; confidence = 100; evidence = codeHit.evidence;
    } else {
      const hits = matchKeywords(normAct, dicts.activityPhase);
      if (hits.length) {
        phase = hits[0].value; source = 'name_match'; confidence = 85; evidence = hits[0].token;
        const others = hits.filter(h => h.value !== hits[0].value);
        if (others.length) {
          conflicts.push({
            id: act.taskId, kind: 'activity', name: act.taskName,
            chosen: hits[0].value, chosenToken: hits[0].token,
            rejected: others.map(o => ({ phase: o.value, token: o.token, position: o.position })),
          });
        }
      } else if (normAct.length >= 8 || normAct.split(' ').length >= 2) {
        // Fuzzy — token-set ratio >= 80; always flagged, never silent.
        // Guarded: single terse tokens ("Start") stay in the review queue.
        let best: { target: string; score: number; phase: Phase } | null = null;
        for (const e of fuzzyCorpus) {
          const score = tokenSetRatio(normAct, e.token);
          if (score >= 80 && (!best || score > best.score)) {
            best = { target: e.token, score, phase: e.value };
          }
        }
        if (best) {
          phase = best.phase; source = 'fuzzy'; confidence = best.score; evidence = best.target;
          fuzzyMatches.push({
            taskId: act.taskId, taskCode: act.taskCode, taskName: act.taskName,
            target: best.target, score: best.score, phase: best.phase, bac: act.bac,
          });
        }
      }
    }

    if (!phase) { phase = 'OTH'; source = 'review_queue'; confidence = 0; }

    // WBS wins. Preserve the difference only as a proposed correction record
    // for the governed Excel review workflow; it is not an ambiguity.
    if (codeHit && wbsPhase && codeHit.phase !== wbsPhase) {
      sourceConflicts.push({ taskId: act.taskId, taskCode: act.taskCode,
        codePhase: codeHit.phase, wbsPhase });
    }

    const discipline = resolveDiscipline(
      normAct, discChain, dicts, projectType,
      input.overrides?.activityDiscipline?.get(normAct)
    );
    const dtype = resolveDtype(
      normAct, discChain, act.taskType, dicts,
      input.overrides?.activityDtype?.get(normAct)
    );

    activities.push({
      taskId: act.taskId, taskCode: act.taskCode, taskName: act.taskName,
      wbsId: act.wbsId, bac: act.bac,
      phase, discipline, dtype, source, confidence, evidence,
      conflict: undefined,
    });
  }

  // 4. Report
  const report = buildReport(input, activities, detection.reports, fuzzyMatches, conflicts, wbsWalk, projectType, wbsChain);
  report.sourceConflicts = sourceConflicts;
  return { wbs: Array.from(wbsWalk.classifications.values()), activities, report };
}

// ─── Report builder ─────────────────────────────────────────────────────────

function buildReport(
  input: ClassifierInput,
  activities: ActivityClassification[],
  phaseLikeTypes: PhaseLikeTypeReport[],
  fuzzyMatches: FuzzyMatchRecord[],
  nameConflicts: NameConflict[],
  wbsWalk: { classifications: Map<string, WBSClassification>; anomalies: LevelAnomaly[] },
  projectType: ProjectTypeHint,
  wbsChain: (wbsId: string) => WBSInput[]
): ClassificationReport {
  const totalBAC = activities.reduce((s, a) => s + a.bac, 0);
  const totalActivities = activities.length;

  const classified = activities.filter(a => a.source !== 'review_queue');
  const classifiedBAC = classified.reduce((s, a) => s + a.bac, 0);
  const coverageBacPct = totalBAC > 0 ? (classifiedBAC / totalBAC) * 100 : (classified.length / Math.max(totalActivities, 1)) * 100;
  const coverageCountPct = totalActivities > 0 ? (classified.length / totalActivities) * 100 : 0;
  const coverageBand: ClassificationReport['coverageBand'] =
    coverageBacPct >= 90 ? 'green' : coverageBacPct >= 70 ? 'amber' : 'red';

  // Source split
  const bySource = new Map<ClassificationSource, { count: number; bac: number }>();
  for (const a of activities) {
    if (!bySource.has(a.source)) bySource.set(a.source, { count: 0, bac: 0 });
    const r = bySource.get(a.source)!;
    r.count++; r.bac += a.bac;
  }
  const sourceSplit: SourceSplitRow[] = Array.from(bySource.entries())
    .map(([source, r]) => ({
      source, activityCount: r.count, bac: r.bac,
      bacPct: totalBAC > 0 ? (r.bac / totalBAC) * 100 : 0,
    }))
    .sort((a, b) => b.bac - a.bac);
  const primarySource = sourceSplit.length ? sourceSplit[0].source : 'review_queue';

  // Phase split
  const byPhase = new Map<Phase, { count: number; bac: number }>();
  for (const a of activities) {
    if (!byPhase.has(a.phase)) byPhase.set(a.phase, { count: 0, bac: 0 });
    const r = byPhase.get(a.phase)!;
    r.count++; r.bac += a.bac;
  }
  const phaseSplit: PhaseSplitRow[] = PHASES
    .filter(p => byPhase.has(p))
    .map(p => {
      const r = byPhase.get(p)!;
      return {
        phase: p, bac: r.bac,
        bacPct: totalBAC > 0 ? (r.bac / totalBAC) * 100 : 0,
        activityCount: r.count,
        countPct: totalActivities > 0 ? (r.count / totalActivities) * 100 : 0,
      };
    });

  // Discipline split
  const byDisc = new Map<Discipline, { count: number; bac: number }>();
  for (const a of activities) {
    if (!byDisc.has(a.discipline)) byDisc.set(a.discipline, { count: 0, bac: 0 });
    const r = byDisc.get(a.discipline)!;
    r.count++; r.bac += a.bac;
  }
  const disciplineSplit: DisciplineSplitRow[] = Array.from(byDisc.entries())
    .map(([discipline, r]) => ({
      discipline, bac: r.bac,
      bacPct: totalBAC > 0 ? (r.bac / totalBAC) * 100 : 0,
      activityCount: r.count,
    }))
    .sort((a, b) => b.bac - a.bac);

  // Unmatched (review queue) by BAC desc
  const unmatched: UnmatchedRecord[] = activities
    .filter(a => a.source === 'review_queue')
    .map(a => ({
      taskId: a.taskId, taskCode: a.taskCode, taskName: a.taskName,
      wbsPath: wbsChain(a.wbsId).map(w => w.name).reverse().join(' > '),
      bac: a.bac,
    }))
    .sort((a, b) => b.bac - a.bac);

  // Level anomalies: phase_at_deep_level from the walk + phase_missing check
  const anomalies = [...wbsWalk.anomalies];
  const presentPhases = new Set(activities.map(a => a.phase));
  const corePhases: Phase[] = ['ENG', 'PRC', 'CON', 'COM'];
  for (const p of corePhases) {
    if (!presentPhases.has(p)) {
      anomalies.push({ wbsId: '', name: `(project) — no ${p} phase detected anywhere`, level: -1, phase: p, issue: 'phase_missing' });
    }
  }

  return {
    projectCode: input.projectCode,
    totalActivities,
    totalBAC,
    coverageBacPct,
    coverageCountPct,
    coverageBand,
    primarySource,
    sourceSplit,
    phaseSplit,
    disciplineSplit,
    phaseLikeTypes,
    fuzzyMatches,
    unmatched,
    nameConflicts,
    levelAnomalies: anomalies,
    sourceConflicts: [],
    reviewCount: unmatched.length,
    projectTypeDetected: projectType,
  };
}

// ─── XER adapter ────────────────────────────────────────────────────────────
// Self-contained lightweight XER table reader (the module must not depend on
// xerParser.ts internals — total-separation rule). Reads only the tables the
// classifier needs: PROJWBS, TASK, TASKRSRC, ACTVTYPE, ACTVCODE, TASKACTV.

interface XERLiteTable { fields: string[]; rows: Record<string, string>[] }

const CLASSIFIER_TABLES = new Set(['PROJWBS', 'TASK', 'TASKRSRC', 'ACTVTYPE', 'ACTVCODE', 'TASKACTV', 'PROJECT']);

export function parseXERTablesLite(content: string): Record<string, XERLiteTable> {
  const tables: Record<string, XERLiteTable> = {};
  let current: XERLiteTable | null = null;
  let wanted = false;
  const lines = content.split(/\r\n|\r|\n/);
  for (const line of lines) {
    if (line.startsWith('%T\t')) {
      const name = line.slice(3).trim();
      wanted = CLASSIFIER_TABLES.has(name);
      current = wanted ? (tables[name] = { fields: [], rows: [] }) : null;
    } else if (wanted && current && line.startsWith('%F\t')) {
      current.fields = line.slice(3).split('\t');
    } else if (wanted && current && line.startsWith('%R\t')) {
      const vals = line.slice(3).split('\t');
      const row: Record<string, string> = {};
      for (let i = 0; i < current.fields.length; i++) row[current.fields[i]] = vals[i] ?? '';
      current.rows.push(row);
    }
  }
  return tables;
}

function num(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

/**
 * Build a ClassifierInput from raw XER content.
 * BAC weighting = sum(TASKRSRC.target_cost) + TASK.target_expense_cost (§4.5).
 */
export function buildInputFromXER(
  content: string,
  opts?: { projectType?: ProjectTypeHint; overrides?: ClassifierOverrides }
): ClassifierInput {
  const t = parseXERTablesLite(content);

  const projectCode = t['PROJECT']?.rows?.[0]?.['proj_short_name'] ?? '';

  const wbsNodes: WBSInput[] = (t['PROJWBS']?.rows ?? []).map(w => ({
    wbsId: w['wbs_id'],
    parentId: w['parent_wbs_id'] || null,
    name: w['wbs_name'] ?? '',
  }));

  const rsrcBac = new Map<string, number>();
  for (const r of t['TASKRSRC']?.rows ?? []) {
    const tid = r['task_id'];
    if (!tid) continue;
    rsrcBac.set(tid, (rsrcBac.get(tid) ?? 0) + num(r['target_cost']));
  }

  const activities: ActivityInput[] = (t['TASK']?.rows ?? []).map(row => ({
    taskId: row['task_id'],
    taskCode: row['task_code'] ?? '',
    taskName: row['task_name'] ?? '',
    wbsId: row['wbs_id'] ?? '',
    taskType: row['task_type'] ?? '',
    bac: (rsrcBac.get(row['task_id']) ?? 0) + num(row['target_expense_cost']),
  }));

  const codeTypes: CodeTypeInput[] = (t['ACTVTYPE']?.rows ?? []).map(r => ({
    typeId: r['actv_code_type_id'],
    typeName: r['actv_code_type'] ?? '',
    scope: r['actv_code_type_scope'] ?? '',
  }));

  const codeValues: CodeValueInput[] = (t['ACTVCODE']?.rows ?? []).map(r => ({
    valueId: r['actv_code_id'],
    typeId: r['actv_code_type_id'],
    shortName: r['short_name'] ?? '',
    name: r['actv_code_name'] ?? r['short_name'] ?? '',
  }));

  const codeAssignments: CodeAssignInput[] = (t['TASKACTV']?.rows ?? []).map(r => ({
    taskId: r['task_id'],
    valueId: r['actv_code_id'],
  }));

  return {
    projectCode, wbsNodes, activities, codeTypes, codeValues, codeAssignments,
    projectType: opts?.projectType, overrides: opts?.overrides,
  };
}

/** Convenience: classify a raw XER file in one call. */
export function classifyXER(
  content: string,
  dicts: PhaseDictionaries,
  opts?: { projectType?: ProjectTypeHint; overrides?: ClassifierOverrides }
): ClassifierResult {
  return classifySchedule(buildInputFromXER(content, opts), dicts);
}

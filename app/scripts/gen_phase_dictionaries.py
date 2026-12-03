#!/usr/bin/env python3
"""Generate src/lib/phaseDictionaries.ts from XPMO_Unified_WBS_ActivityCodes_v3_1.xlsx
plus the v3.1 dry-run additions (spec section 4.4). Reproducible seed generator.
Usage: python3 scripts/gen_phase_dictionaries.py [workbook_path]
"""
import sys, re, json
import openpyxl

WB = sys.argv[1] if len(sys.argv) > 1 else 'test-fixtures/XPMO_Unified_WBS_ActivityCodes_v3_1.xlsx'

def norm(s):
    s = (s or '').lower()
    s = re.sub(r'[&\-_/]', ' ', s)
    s = re.sub(r'[^\w\s؀-ۿ]', ' ', s, flags=re.UNICODE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def mode_of(note):
    note = (note or '').lower()
    if 'word boundary' in note: return 'word'
    if 'prefix' in note: return 'prefix'
    return None  # phrase (default)

def read_sheet(wb, name):
    out = []
    for r in wb[name].iter_rows(min_row=3, values_only=True):
        val, kw, lang, note = (list(r) + [None]*4)[:4]
        if not val or not kw or str(kw).startswith('('): continue
        out.append((str(val).strip(), norm(str(kw)), mode_of(str(note or ''))))
    return out

wb = openpyxl.load_workbook(WB, data_only=True)
wbs_phase   = read_sheet(wb, 'WBS_Keywords')
act_phase   = read_sheet(wb, 'Keywords_Phase')
disc        = read_sheet(wb, 'Keywords_Discipline')
dtype       = read_sheet(wb, 'Keywords_DelivType')

# ── v3.1 dry-run additions (spec §4.4) ──────────────────────────────────────
act_phase += [
    # Terse building vocabulary → CON
    ('CON', 'elect work', None), ('CON', 'elect works', None),
    ('CON', 'mech work', None), ('CON', 'mech works', None),
    ('CON', 'columns', None), ('CON', 'slab', None), ('CON', 'foundation', None),
    ('CON', 'skeleton', None), ('CON', 'blockwork', None), ('CON', 'block wall', None),
    ('CON', 'block work', None),
    ('CON', 'joinery', None), ('CON', 'doors', None), ('CON', 'windows', None),
    ('CON', 'finishing', None), ('CON', 'landscape', None), ('CON', 'gate', None),
    ('CON', '1st fix', None), ('CON', 'final fix', None),
    # Infrastructure
    ('CON', 'duct bank', None), ('CON', 'directional drilling', None),
    ('CON', 'manhole', None), ('CON', 'pipe laying', None), ('CON', 'asphalt', None),
    ('COM', 'cctv survey', None), ('COM', 'disinfection', None), ('COM', 'pressure test', None),
    # PO → PRC phase
    ('PRC', 'purchase order', None), ('PRC', 'po', 'word'),
    # Terse building/site vocabulary (dry-run calibration)
    ('CON', 'wall', None), ('CON', 'road', None), ('CON', 'finish', None),
    # Project-level milestones (zero-cost book-ends)
    ('OTH', 'project start', None), ('OTH', 'project finish', None),
    ('CLO', 'project completion', None),
]
disc += [
    ('ELE', 'elect', 'word'), ('MEC', 'mech', 'word'),
    ('CIV', 'columns', None), ('CIV', 'slab', None), ('CIV', 'skeleton', None),
    ('ARC', 'blockwork', None), ('ARC', 'block wall', None),
    ('ARC', 'joinery', None), ('ARC', 'doors', None), ('ARC', 'windows', None),
    ('ARC', 'finishing', None), ('ARC', 'finishes', None), ('ARC', 'gate', None),
    ('UTL', 'pipes', None), ('UTL', 'transmission', None),
    ('UTL', 'chamber', None), ('UTL', 'pipe jacking', None),
    ('ARC', 'wall', None),
    # Building-trades vocabulary (MQH dry-run calibration — documented additions)
    ('ELE', 'elevator', None),
    ('CIV', 'gypsum', None),          # gypsum/drywall partitions grouped under civil works per dry-run split
    ('ARC', 'screed', None),
    ('ARC', 'partition', None),
    ('ARC', 'acoustic', None),
    ('ARC', 'paint', 'prefix'),
    ('ARC', 'celling', None),         # common misspelling of ceiling in real schedules
    ('ARC', 'ceiling', None),
    ('MEC', 'equipment', 'word'),     # strict word: plural misspelling "equipments" is not a signal
]
dtype += [
    ('INST', '1st fix', None), ('INST', 'final fix', None),
    ('DLV', 'purchase order', None), ('DLV', 'po', 'word'),
]

# ── PHASEVAL map: code VALUE names → Phase (existing-code detection) ────────
# Built for real P6 exports incl. observed misspellings (Procurment, Excution,
# Commisioning, Comissioning). Values are matched exact-first then by keyword.
phaseval = [
    ('ENG', 'engineering', None), ('ENG', 'engineering design', None),
    ('ENG', 'detailed design', None), ('ENG', 'design', None), ('ENG', 'e d', None),
    ('PRC', 'procurement', None), ('PRC', 'procurment', None), ('PRC', 'procurement supply', None),
    ('PRC', 'purchase', None), ('PRC', 'supply', None), ('PRC', 'long lead', None),
    ('PRC', 'equipment materials', None),   # "Equipment & Materials" → PRC (§4.4)
    ('CON', 'construction', None), ('CON', 'installation', None), ('CON', 'erection', None),
    ('CON', 'execution', None), ('CON', 'excution', None),   # observed misspelling
    ('COM', 'commissioning', None), ('COM', 'commisioning', None), ('COM', 'comissioning', None),
    ('COM', 'testing commissioning', None), ('COM', 'testing', None), ('COM', 't c', None),
    ('COM', 'energization', None), ('COM', 'start up', None), ('COM', 'startup', None),
    ('PMG', 'project management', None), ('PMG', 'project controls', None),
    ('PMG', 'preliminaries', None), ('PMG', 'general items', None),
    ('PMG', 'temporary works', None), ('PMG', 'contractual requirements', None),
    ('OTH', 'milestones', None), ('OTH', 'milestone', None),
    ('CLO', 'close out', None), ('CLO', 'closeout', None),
]

def dedupe_modes(entries):
    # If the same (value, token) appears with and without a mode, the LAST wins
    out = {}
    order = []
    for val, tok, mode in entries:
        k = (val, tok)
        if k not in out: order.append(k)
        out[k] = mode
    return [(k[0], k[1], out[k]) for k in order]

def emit(entries):
    lines = []
    seen = set()
    for val, tok, mode in entries:
        key = (val, tok, mode)
        if not tok or key in seen: continue
        seen.add(key)
        m = f", mode: '{mode}'" if mode else ''
        lines.append(f"  {{ token: {json.dumps(tok, ensure_ascii=False)}, value: '{val}'{m} }},")
    return '\n'.join(lines)

wbs_phase = dedupe_modes(wbs_phase)
act_phase = dedupe_modes(act_phase)
disc = dedupe_modes(disc)
dtype = dedupe_modes(dtype)
phaseval = dedupe_modes(phaseval)

ts = f"""/**
 * XPMO AI — Phase Intelligence seed dictionaries
 * File: src/lib/phaseDictionaries.ts
 *
 * GENERATED from XPMO_Unified_WBS_ActivityCodes_v3_1.xlsx (authoritative)
 * plus the v3.1 dry-run additions (spec section 4.4) by scripts/gen_phase_dictionaries.py.
 * Do not hand-edit keyword rows — regenerate instead.
 *
 * At runtime the app reads dictionaries from system_config (keys
 * wbs_phase_keywords, activity_phase_keywords, discipline_keywords,
 * dtype_keywords, phase_value_map); these constants are the seed values
 * inserted by the phase-intelligence migration and the offline test fallback.
 */
import type {{ PhaseDictionaries }} from './wbsPhaseClassifier';

export const DEFAULT_PHASE_DICTIONARIES: PhaseDictionaries = {{
  wbsPhase: [
{emit(wbs_phase)}
  ],
  activityPhase: [
{emit(act_phase)}
  ],
  discipline: [
{emit(disc)}
  ],
  dtype: [
{emit(dtype)}
  ],
  phaseVal: [
{emit(phaseval)}
  ],
}};
"""
out = 'src/lib/phaseDictionaries.ts'
open(out, 'w', encoding='utf-8').write(ts)

# JSON seeds for the DB migration (system_config values)
def as_json(entries):
    return [{'token': t, 'value': v, **({'mode': m} if m else {})} for v, t, m in entries]

seed = {
    'wbs_phase_keywords':      as_json(wbs_phase),
    'activity_phase_keywords': as_json(act_phase),
    'discipline_keywords':     as_json(disc),
    'dtype_keywords':          as_json(dtype),
    'phase_value_map':         as_json(phaseval),
}
open('scripts/phase_dictionaries.seed.json', 'w', encoding='utf-8').write(
    json.dumps(seed, ensure_ascii=False, indent=1))
print(f'wrote {out} + scripts/phase_dictionaries.seed.json: '
      f'wbs={len(wbs_phase)} act={len(act_phase)} disc={len(disc)} dtype={len(dtype)} phaseval={len(phaseval)}')

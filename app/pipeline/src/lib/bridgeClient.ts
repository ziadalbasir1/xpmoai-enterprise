/**
 * bridgeClient — read-only bridge queries (spec §4.1).
 * HTTP to 127.0.0.1:3100 (never localhost). Token resolution order:
 * BRIDGE_TOKEN env var → pipeline/.env.local → config constant.
 * The bridge itself now reads AUTH_TOKEN from its environment.
 */
import * as fs from 'fs'
import * as path from 'path'
import { CONFIG, PIPELINE_ROOT } from '../../config'

function envLocalToken(): string | null {
  try {
    const p = path.join(PIPELINE_ROOT, '.env.local')
    if (!fs.existsSync(p)) return null
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*BRIDGE_TOKEN\s*=\s*(.+?)\s*$/)
      if (m) return m[1].replace(/^["']|["']$/g, '')
    }
  } catch { /* fall through */ }
  return null
}

const TOKEN = process.env.BRIDGE_TOKEN || envLocalToken() || CONFIG.BRIDGE_TOKEN
const BASE = process.env.BRIDGE_URL || CONFIG.BRIDGE_URL

async function get<T>(pathname: string): Promise<T> {
  const url = `${BASE}${pathname}${pathname.includes('?') ? '&' : '?'}nocache=1`
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(120_000),
  })
  if (!res.ok) {
    let detail = ''
    try { detail = JSON.stringify(await res.json()) } catch { /* ignore */ }
    throw new Error(`Bridge ${res.status} on ${pathname} ${detail}`)
  }
  return res.json() as Promise<T>
}

// ── Typed endpoint wrappers ──────────────────────────────────────────────────

export interface BridgeEpsProject {
  projId: number
  projShortName: string
  projectTitle: string
  rootWbsId: number
  planStart: string | null
  planEnd: string | null
  scdEnd: string | null
  lastRecalc: string | null
  activityCount: number
  minDate: string | null
  maxDate: string | null
  actsWithActualStart: number
  actsWithActualFinish: number
  physAvg: number
  physMax: number
  completeCount: number
  activeCount: number
  assignmentCount: number
  targetCost: number
  targetQty: number
  actualUnits: number
  actualCost: number
  resourceLoaded: boolean
  costRealism: 'real' | 'placeholder' | 'none'
  calendars: string[]
  codeTypes: { type: string; values: number; assignments: number }[]
}

export function epsProjects(eps: string): Promise<{ eps: string; rootWbsId: number; projects: BridgeEpsProject[] }> {
  return get(`/api/pipeline/eps-projects?eps=${encodeURIComponent(eps)}`)
}

export interface BridgeProjectCode {
  actv_code_type: string
  actv_code_type_id: number
  type_proj_id: number | null
  actv_code_id: number
  actv_code_name: string
  short_name: string
  assignments: number
}

export function projectCodes(projId: number): Promise<{ projId: number; codes: BridgeProjectCode[] }> {
  return get(`/api/pipeline/project-codes/${projId}`)
}

export interface BridgeTaskSample {
  task_id: number
  task_code: string
  task_name: string
  task_type: string
  wbs_id: number
  wbs_short_name: string | null
  wbs_name: string | null
  parent_wbs_id: number | null
}

export async function allTasks(projId: number): Promise<BridgeTaskSample[]> {
  const out: BridgeTaskSample[] = []
  for (let page = 0; ; page++) {
    const r = await get<{ tasks: BridgeTaskSample[] }>(
      `/api/pipeline/task-sample/${projId}?page=${page}&size=5000`)
    out.push(...r.tasks)
    if (r.tasks.length < 5000) break
  }
  return out
}

export interface BridgeAssignment {
  task_id: number
  task_code: string
  task_name: string
  actv_code_type: string
  actv_code_name: string
  short_name: string
}

export function taskAssignments(projId: number, typePrefix = '0z'): Promise<{ projId: number; assignments: BridgeAssignment[] }> {
  return get(`/api/pipeline/task-assignments/${projId}?typePrefix=${encodeURIComponent(typePrefix)}`)
}

export interface BridgeGlobalCode {
  actv_code_type_id: number
  actv_code_type: string
  actv_short_len: number
  actv_code_id: number | null
  actv_code_name: string | null
  short_name: string | null
}

export function globalCodeTypes(): Promise<{ types: BridgeGlobalCode[] }> {
  return get('/api/pipeline/global-code-types')
}

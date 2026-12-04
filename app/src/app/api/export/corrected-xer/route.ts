import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getSessionUser, canSeeSnapshot } from '@/lib/sessionUser'
import { query } from '@/lib/db'
import { toV2Disc, toV2Phase, toV2Type } from '@/lib/xpmoCodesV2'
import { parseXer, cell, fieldIndex } from '../../../../../pipeline/src/lib/xerReader'
import { serializeXer } from '../../../../../pipeline/src/lib/xerWriter'
import { globalCodeTypes } from '../../../../../pipeline/src/lib/bridgeClient'
import type { XerFile, XerTable } from '../../../../../pipeline/src/types'

export const runtime = 'nodejs'
export const maxDuration = 120

const TYPE_NAMES = ['0zXPMO_PHASE', '0zXPMO_DISC', '0zXPMO_TYPE'] as const
const TYPE_FIELDS = ['actv_code_type_id','actv_short_len','seq_num','actv_code_type','proj_id','wbs_id','actv_code_type_scope']
const CODE_FIELDS = ['actv_code_id','parent_actv_code_id','actv_code_type_id','actv_code_name','short_name','seq_num','color','total_assignments']
const ASSIGN_FIELDS = ['task_id','actv_code_type_id','actv_code_id','proj_id']

function ensure(file: XerFile, name: string, fields: string[]) {
  let table = file.byName.get(name)
  if (!table) { table = { name, fields: [...fields], rows: [] }; file.tables.push(table); file.byName.set(name, table) }
  return table
}
function row(table: XerTable, values: Record<string,string>) {
  const out = new Array(table.fields.length).fill(''); const idx = fieldIndex(table)
  for (const [key,value] of Object.entries(values)) { const i = idx.get(key); if (i !== undefined) out[i] = value }
  return out
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
    const snapshotId = Number(req.nextUrl.searchParams.get('snapshot'))
    if (!snapshotId) return NextResponse.json({ error: 'snapshot is required.' }, { status: 400 })
    const snaps = await query<any>('SELECT id, project_id, project_name, file_name, file_path, uploaded_by, is_demo FROM portfolio_snapshots WHERE id = ? LIMIT 1', [snapshotId])
    if (!snaps.length) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 })
    const snap = snaps[0]; if (!canSeeSnapshot(user, snap)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
    if (!snap.file_path || !String(snap.file_path).toLowerCase().endsWith('.xer')) return NextResponse.json({ error: 'Original XER is unavailable.' }, { status: 409 })
    const allowed = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')); const source = path.resolve(String(snap.file_path))
    if (!source.startsWith(allowed + path.sep) || !fs.existsSync(source)) return NextResponse.json({ error: 'Stored XER file is unavailable.' }, { status: 404 })

    const reportRows = await query<any>('SELECT report FROM snapshot_phase_report WHERE snapshot_id = ? LIMIT 1', [snapshotId])
    const report = reportRows[0]?.report; const parsedReport = typeof report === 'string' ? JSON.parse(report) : report
    const conflicts = Array.isArray(parsedReport?.sourceConflicts) ? parsedReport.sourceConflicts : []
    if (conflicts.length) {
      const ids = conflicts.map((c:any) => String(c.taskId)); const ph = ids.map(() => '?').join(',')
      const pending = await query<any>(`SELECT COUNT(*) n FROM snapshot_phase_classification WHERE snapshot_id=? AND task_id IN (${ph}) AND review_status <> 'corrected'`, [snapshotId, ...ids])
      if (Number(pending[0]?.n)) return NextResponse.json({ error: `${pending[0].n} Excel review decisions remain pending.` }, { status: 409 })
    }
    const classified = await query<any>(`SELECT task_code, phase, discipline, dtype FROM snapshot_phase_classification
      WHERE snapshot_id=? AND source <> 'review_queue' ORDER BY task_code`, [snapshotId])
    if (!classified.length) return NextResponse.json({ error: 'No approved classifications found.' }, { status: 409 })

    if (!process.env.BRIDGE_URL || !process.env.BRIDGE_TOKEN) {
      return NextResponse.json({ error: 'Live P6 Bridge is not configured.' }, { status: 503 })
    }
    const live = await globalCodeTypes(); const liveTypes = new Map<string, any>()
    for (const item of live.types) {
      if (!TYPE_NAMES.includes(item.actv_code_type as any)) continue
      if (!liveTypes.has(item.actv_code_type)) liveTypes.set(item.actv_code_type, { id: item.actv_code_type_id, shortLen: item.actv_short_len, values: new Map() })
      if (item.actv_code_id != null) {
        const value = { id: item.actv_code_id, name: item.actv_code_name || item.short_name || '', short: item.short_name || item.actv_code_name || '' }
        liveTypes.get(item.actv_code_type).values.set(value.short, value); liveTypes.get(item.actv_code_type).values.set(value.name, value)
      }
    }
    for (const type of TYPE_NAMES) if (!liveTypes.has(type)) return NextResponse.json({ error: `Live global code type ${type} is missing; XER generation stopped.` }, { status: 409 })

    const file = parseXer(fs.readFileSync(source)); const tasks = file.byName.get('TASK'); const projects = file.byName.get('PROJECT')
    if (!tasks || !projects) return NextResponse.json({ error: 'Original XER lacks TASK or PROJECT.' }, { status: 422 })
    const taskIdx = fieldIndex(tasks); const taskByCode = new Map(tasks.rows.map(r => [cell(tasks,r,'task_code',taskIdx), cell(tasks,r,'task_id',taskIdx)]))
    const projId = cell(projects, projects.rows[0], 'proj_id', fieldIndex(projects))
    const assignments: { taskId:string; type:string; value:any }[] = []; const missing: string[] = []
    for (const a of classified) {
      const taskId = taskByCode.get(String(a.task_code)); if (!taskId) { missing.push(`${a.task_code}: activity missing from source XER`); continue }
      const desired = [['0zXPMO_PHASE',toV2Phase(a.phase)],['0zXPMO_DISC',toV2Disc(a.discipline)],['0zXPMO_TYPE',toV2Type(a.dtype)]]
      for (const [type,short] of desired) if (short) {
        const value = liveTypes.get(type)?.values.get(short); if (!value) missing.push(`${a.task_code}: ${type} value ${short} is absent from live P6`)
        else assignments.push({ taskId, type, value })
      }
    }
    if (missing.length) return NextResponse.json({ error: 'Live dictionary validation failed; no XER was produced.', details: missing.slice(0,100) }, { status: 409 })

    const at = ensure(file,'ACTVTYPE',TYPE_FIELDS), ac = ensure(file,'ACTVCODE',CODE_FIELDS), ta = ensure(file,'TASKACTV',ASSIGN_FIELDS)
    const ati=fieldIndex(at), aci=fieldIndex(ac), tai=fieldIndex(ta)
    const typeIds = new Set(TYPE_NAMES.map(t => String(liveTypes.get(t).id))); const targetTasks = new Set(assignments.map(a => a.taskId))
    ta.rows = ta.rows.filter(r => !(targetTasks.has(cell(ta,r,'task_id',tai)) && typeIds.has(cell(ta,r,'actv_code_type_id',tai))))
    const existingTypes = new Set(at.rows.map(r=>cell(at,r,'actv_code_type_id',ati))), existingCodes = new Set(ac.rows.map(r=>cell(ac,r,'actv_code_id',aci)))
    for (const type of TYPE_NAMES) { const t=liveTypes.get(type); if (!existingTypes.has(String(t.id))) at.rows.push(row(at,{actv_code_type_id:String(t.id),actv_short_len:String(t.shortLen||30),seq_num:'1',actv_code_type:type,actv_code_type_scope:'AS_Global'})) }
    const used = new Map<number,any>(); for (const a of assignments) used.set(a.value.id,a.value)
    for (const value of used.values()) if (!existingCodes.has(String(value.id))) {
      const assignment = assignments.find(a=>a.value.id===value.id)!; ac.rows.push(row(ac,{actv_code_id:String(value.id),actv_code_type_id:String(liveTypes.get(assignment.type).id),actv_code_name:value.name,short_name:value.short,seq_num:'1',total_assignments:'0'}))
    }
    for (const a of assignments) ta.rows.push(row(ta,{task_id:a.taskId,actv_code_type_id:String(liveTypes.get(a.type).id),actv_code_id:String(a.value.id),proj_id:projId}))
    const buffer = serializeXer(file,{ exportDate:new Date().toISOString().slice(0,10) }); const name=String(snap.project_id||'PROJECT').replace(/[^A-Za-z0-9._-]/g,'_')
    return new NextResponse(buffer as any,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${name}_XPMO_Codes_Injected.xer"`,'Content-Length':String(buffer.length),'X-XPMO-Assignments':String(assignments.length)}})
  } catch (e) {
    console.error('[Corrected XER export]',e); return NextResponse.json({ error:e instanceof Error?e.message:'XER generation failed.' },{status:500})
  }
}

/**
 * /api/phase/overrides
 * GET  ?project=CODE            — list stored corrections for a project
 * POST { projectCode, kind, name, phase?, discipline?, dtype?, snapshotId? }
 *      — persist a correction; auto-applies to the given snapshot's rows and
 *        to every future upload / live classification of that project.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/sessionUser';
import { query } from '@/lib/db';
import { saveCorrection } from '@/lib/phaseStore';
import { PHASES, DISCIPLINES, DTYPES } from '@/lib/wbsPhaseClassifier';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  const project = req.nextUrl.searchParams.get('project') ?? '';
  const [wbs, act] = await Promise.all([
    query<any>('SELECT norm_name, phase, created_at FROM wbs_phase_overrides WHERE project_code = ? ORDER BY created_at DESC', [project]),
    query<any>('SELECT norm_name, phase, discipline, dtype, created_at FROM activity_phase_overrides WHERE project_code = ? ORDER BY created_at DESC', [project]),
  ]);
  return NextResponse.json({ project, wbs, activities: act });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || !body.projectCode || !body.kind || !body.name) {
    return NextResponse.json({ error: 'projectCode, kind and name are required' }, { status: 400 });
  }
  if (!['wbs', 'activity'].includes(body.kind)) {
    return NextResponse.json({ error: 'kind must be wbs or activity' }, { status: 400 });
  }
  if (body.phase && !(PHASES as readonly string[]).includes(body.phase)) {
    return NextResponse.json({ error: `invalid phase ${body.phase}` }, { status: 400 });
  }
  if (body.discipline && !(DISCIPLINES as readonly string[]).includes(body.discipline)) {
    return NextResponse.json({ error: `invalid discipline ${body.discipline}` }, { status: 400 });
  }
  if (body.dtype && !(DTYPES as readonly string[]).includes(body.dtype)) {
    return NextResponse.json({ error: `invalid dtype ${body.dtype}` }, { status: 400 });
  }

  const { updatedRows } = await saveCorrection({
    projectCode: body.projectCode,
    kind: body.kind,
    name: body.name,
    phase: body.phase,
    discipline: body.discipline,
    dtype: body.dtype,
    userId: user.id,
    snapshotId: body.snapshotId ? parseInt(body.snapshotId) : undefined,
  });
  return NextResponse.json({ success: true, updatedRows });
}

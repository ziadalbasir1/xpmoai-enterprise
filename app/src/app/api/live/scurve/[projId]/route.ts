import { NextRequest, NextResponse } from 'next/server'
import { getLiveAccess, getAllowedProjects } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export const runtime = 'nodejs'

export async function GET(req: NextRequest, props: { params: Promise<{ projId: string }> }) {
  const params = await props.params;
  // Access control — session required; non-admins limited to assigned EPS
  const access = await getLiveAccess(req)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  try {
    const bridge = getBridgeConfig()

    if (access.allowed !== null) {
      const { ids, names } = await getAllowedProjects(access.allowed)
      if (!ids.has(String(params.projId)) && !names.has(String(params.projId))) {
        return NextResponse.json({ error: 'You do not have access to this project.' }, { status: 403 })
      }
    }

    const search=new URL(req.url).searchParams,discipline=search.get('discipline')?.trim()||'',phase=search.get('phase')?.trim()||'',year=search.get('year')?.trim()||''
    const query=new URLSearchParams();if(discipline)query.set('discipline',discipline);if(phase)query.set('phase',phase);if(year)query.set('year',year)
    const res = await fetch(`${bridge.url}/api/scurve/${params.projId}${query.size?`?${query}`:''}`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      return NextResponse.json({ error: err.error || 'Bridge error' }, { status: res.status })
    }

    const data = await res.json()
    return NextResponse.json(data)
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Unable to load S-curve' },
      { status: 500 }
    )
  }
}

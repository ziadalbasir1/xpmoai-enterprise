import { NextRequest, NextResponse } from 'next/server'
import { getLiveAccess, getAllowedProjects, expandAllowed } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  // Access control — session required; non-admins limited to assigned EPS
  const access = await getLiveAccess(req)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  try {
    const bridge = getBridgeConfig()

    const { searchParams } = new URL(req.url)
    const epsParamRaw = searchParams.get('eps_ids') ?? searchParams.get('eps')
    const requested = epsParamRaw !== null
      ? epsParamRaw.split(',').map(x => x.trim()).filter(Boolean)
      : null
    let eff: string[] | null
    if (requested === null) {
      eff = access.allowed
    } else if (access.allowed === null) {
      eff = requested
    } else {
      // Ancestor-aware: a grant on a parent EPS covers nested descendants
      const expanded = await expandAllowed(access.allowed)
      eff = requested.filter(e => expanded.has(String(e)))
    }

    if (eff !== null && eff.length === 0) {
      return NextResponse.json({ projects: [], total: 0, filtered: true })
    }
    if (eff !== null) {
      // Fetch exactly the selected/allowed EPS groups (not limited to ZAP prefix)
      const { projects } = await getAllowedProjects(eff)
      return NextResponse.json({ projects, total: projects.length, filtered: true })
    }

    const prefix = searchParams.get('prefix') || 'ZAP'

    const res = await fetch(`${bridge.url}/api/projects?prefix=${prefix}`, {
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
      { error: e instanceof Error ? e.message : 'Unable to load projects' },
      { status: 503 }
    )
  }
}

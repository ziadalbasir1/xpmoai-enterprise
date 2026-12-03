import { NextRequest, NextResponse } from 'next/server'
import { getAllowedProjects, getLiveAccess } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export async function GET(req: NextRequest) {
  const access = await getLiveAccess(req)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const { searchParams } = new URL(req.url)
  const requestedProjectIds = (searchParams.get('project_ids') || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean)

  if (!requestedProjectIds.length || requestedProjectIds.some(id => !/^\d+$/.test(id))) {
    return NextResponse.json(
      { error: 'project_ids must be a comma-separated list of numeric P6 project IDs' },
      { status: 400 }
    )
  }
  const projectIds = [...new Set(requestedProjectIds)]

  try {
    if (access.allowed !== null) {
      const { ids: allowedIds } = await getAllowedProjects(access.allowed)
      if (projectIds.some(id => !allowedIds.has(id))) {
        return NextResponse.json(
          { error: 'You do not have access to one or more requested projects.' },
          { status: 403 }
        )
      }
    }

    const bridge = getBridgeConfig()
    const response = await fetch(
      `${bridge.url}/api/disciplines?project_ids=${encodeURIComponent(projectIds.join(','))}`,
      {
        headers: bridge.headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(30_000),
      }
    )
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return NextResponse.json(
        { error: 'The live discipline service is unavailable.' },
        { status: response.status }
      )
    }

    const disciplines = Array.isArray(data.disciplines)
      ? Array.from(new Map(data.disciplines.map((item: { code?: unknown }) => [String(item.code), item])).values())
      : []
    return NextResponse.json({
      disciplines,
      empty: disciplines.length === 0,
      message: disciplines.length === 0 ? 'No live discipline assignments exist for the selected projects.' : undefined,
    })
  } catch {
    return NextResponse.json(
      { error: 'The live discipline service is unavailable.' },
      { status: 503 }
    )
  }
}

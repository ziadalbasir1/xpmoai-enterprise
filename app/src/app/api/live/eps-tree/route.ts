import { NextRequest, NextResponse } from 'next/server'
import { expandAllowed, fetchEpsNodes, getLiveAccess } from '@/lib/liveAccess'

export async function GET(req: NextRequest) {
  const access = await getLiveAccess(req)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  try {
    const nodes = await fetchEpsNodes()
    if (access.allowed === null) {
      return NextResponse.json({ nodes })
    }

    const expanded = await expandAllowed(access.allowed)
    const visible = nodes.filter(node => node.type === 'eps' && expanded.has(String(node.wbsId)))
    return NextResponse.json({ nodes: visible, filtered: true })
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to load EPS tree' },
      { status: 503 }
    )
  }
}

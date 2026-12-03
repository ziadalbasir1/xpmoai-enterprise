import { NextResponse } from 'next/server'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const bridge = getBridgeConfig()
    const response = await fetch(`${bridge.url}/health`, {
      headers: bridge.headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    })

    if (!response.ok) {
      return NextResponse.json(
        { ok: false, status: 'disconnected', error: 'Bridge health check failed' },
        { status: 502 },
      )
    }

    const body: unknown = await response.json()
    if (!body || typeof body !== 'object' || (body as { status?: unknown }).status !== 'ok') {
      return NextResponse.json(
        { ok: false, status: 'disconnected', error: 'Bridge returned an invalid health response' },
        { status: 502 },
      )
    }

    return NextResponse.json({ ok: true, status: 'connected' })
  } catch (error) {
    const configurationFailure = error instanceof Error && error.message.startsWith('Bridge ')
    return NextResponse.json(
      {
        ok: false,
        status: 'disconnected',
        error: configurationFailure ? 'Bridge configuration is unavailable' : 'Bridge is unavailable',
      },
      { status: 503 },
    )
  }
}

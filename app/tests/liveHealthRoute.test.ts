import { beforeEach, describe, expect, it, vi } from 'vitest'

const configMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/liveBridgeConfig', () => ({ getBridgeConfig: configMock }))

import { GET } from '@/app/api/live/health/route'

describe('GET /api/live/health', () => {
  beforeEach(() => {
    configMock.mockReturnValue({
      url: 'http://bridge.test',
      token: 'test-token',
      headers: { 'x-auth-token': 'test-token', Accept: 'application/json' },
    })
    vi.stubGlobal('fetch', vi.fn())
  })

  it('reports connected only for an authenticated, valid Bridge response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))

    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, status: 'connected' })
    expect(fetch).toHaveBeenCalledWith('http://bridge.test/health', expect.objectContaining({
      headers: expect.objectContaining({ 'x-auth-token': 'test-token' }),
    }))
  })

  it('fails safely when configuration is unavailable', async () => {
    configMock.mockImplementation(() => { throw new Error('Bridge token is not configured') })

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body).toEqual({ ok: false, status: 'disconnected', error: 'Bridge configuration is unavailable' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not report connected for Bridge authentication failure', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('secret-bearing upstream response', { status: 401 }))

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toEqual({ ok: false, status: 'disconnected', error: 'Bridge health check failed' })
    expect(JSON.stringify(body)).not.toContain('secret-bearing')
  })

  it('does not report connected for an invalid response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ status: 'unexpected' }), { status: 200 }))

    const response = await GET()

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      ok: false,
      status: 'disconnected',
      error: 'Bridge returned an invalid health response',
    })
  })

  it('does not report connected when the Bridge is unavailable', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('connection refused at sensitive URL'))

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body).toEqual({ ok: false, status: 'disconnected', error: 'Bridge is unavailable' })
    expect(JSON.stringify(body)).not.toContain('sensitive')
  })
})

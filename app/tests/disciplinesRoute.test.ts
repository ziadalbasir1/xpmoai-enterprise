import { beforeEach, describe, expect, it, vi } from 'vitest'

const accessMocks = vi.hoisted(() => ({ getLiveAccess: vi.fn(), getAllowedProjects: vi.fn() }))
vi.mock('@/lib/liveAccess', () => accessMocks)
vi.mock('@/lib/liveBridgeConfig', () => ({ getBridgeConfig: () => ({ url: 'http://bridge.test', headers: { 'x-auth-token': 'test-token' } }) }))
import { GET } from '@/app/api/live/disciplines/route'

const request = (query: string) => new Request(`http://localhost/api/live/disciplines?${query}`) as never

describe('GET /api/live/disciplines', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()))

  it('returns 401 without contacting Bridge when unauthenticated', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: false, status: 401, error: 'Not authenticated' })
    const response = await GET(request('project_ids=10'))
    expect(response.status).toBe(401); expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an unauthorized project', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: ['EPS-1'], isAdmin: false, userId: 7 })
    accessMocks.getAllowedProjects.mockResolvedValue({ ids: new Set(['10']), names: new Set(), projects: [] })
    const response = await GET(request('project_ids=10,11'))
    expect(response.status).toBe(403); expect(fetch).not.toHaveBeenCalled()
  })

  it('filters by selected projects and removes duplicate codes', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ disciplines: [
      { codeId: 1, code: 'D-45-ELE', name: 'Electrical' },
      { codeId: 1, code: 'D-45-ELE', name: 'Electrical' },
    ] }), { status: 200 }))
    const response = await GET(request('project_ids=10,20'))
    const body = await response.json()
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('project_ids=10%2C20'), expect.any(Object))
    expect(body.disciplines).toHaveLength(1); expect(body.empty).toBe(false)
  })

  it('distinguishes no assignments from an API failure', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ disciplines: [] }), { status: 200 }))
    const emptyResponse = await GET(request('project_ids=10'))
    expect(await emptyResponse.json()).toMatchObject({ disciplines: [], empty: true })
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'failure' }), { status: 500 }))
    const failedResponse = await GET(request('project_ids=10'))
    expect(failedResponse.status).toBe(500)
  })

  it('deduplicates and safely forwards all 33 numeric project IDs', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ disciplines: [] }), { status: 200 }))
    const ids=Array.from({length:33},(_,index)=>String(5100+index))
    const response=await GET(request(`project_ids=${[...ids,ids[0]].join(',')}`))
    const body=await response.json()
    expect(response.status).toBe(200)
    expect(body).toMatchObject({disciplines:[],empty:true})
    const forwarded=decodeURIComponent(String(vi.mocked(fetch).mock.calls[0][0])).split('project_ids=')[1].split(',')
    expect(forwarded).toEqual(ids)
  })

  it('rejects an invalid ID inside a multi-project request', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    const response=await GET(request('project_ids=10,bad,20'))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})

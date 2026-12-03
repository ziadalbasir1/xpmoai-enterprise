import { beforeEach, describe, expect, it, vi } from 'vitest'

const accessMocks = vi.hoisted(() => ({
  getLiveAccess: vi.fn(),
  getAllowedProjects: vi.fn(),
  fetchBridgeProjects: vi.fn(),
}))

vi.mock('@/lib/liveAccess', () => accessMocks)
vi.mock('@/lib/liveBridgeConfig', () => ({
  getBridgeConfig: () => ({
    url: 'http://bridge.test',
    token: 'test-token',
    headers: { 'x-auth-token': 'test-token', Accept: 'application/json' },
  }),
}))

import { GET } from '@/app/api/live/weekly-report/route'

const request = (query: string) => new Request(`http://localhost/api/live/weekly-report?${query}`) as never

describe('GET /api/live/weekly-report', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('returns 401 before contacting Bridge when no session is present', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: false, status: 401, error: 'Not authenticated' })

    const response = await GET(request('project_ids=1'))

    expect(response.status).toBe(401)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects a restricted user requesting a project outside assigned EPS grants', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: ['EPS-1'], isAdmin: false, userId: 7 })
    accessMocks.getAllowedProjects.mockResolvedValue({ ids: new Set(['10']), names: new Set(), projects: [] })

    const response = await GET(request('project_ids=10,11&discipline=ENG'))

    expect(response.status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('expands all to the restricted user projects and returns the normalized contract', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: ['EPS-1'], isAdmin: false, userId: 7 })
    accessMocks.getAllowedProjects.mockResolvedValue({
      ids: new Set(['10']), names: new Set(), projects: [{ projectId: 10, projectName: 'P-10', epsId: 'EPS-1' }],
    })
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ disciplines: [{ code: 'ENG', name: 'Engineering' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ phases: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
      meta: { dataDate: '2026-07-15', projects: [{ id: 10, code: 'P-10', title: 'Project 10' }] },
      evm: { bac: 100, bcwp: 50, bcws: 60, ac: 40, eac: 90, spi: 0.833, cpi: 1.25, pctComplete: 50 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }))

    const response = await GET(request('project_ids=all&discipline=ENG'))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('project_ids=10'), expect.any(Object))
    expect(body).toMatchObject({ source: 'live', evm: { bac: 100, bcwp: 50 }, meta: { discipline: 'ENG' } })
  })

  it('rejects malformed project identifiers without contacting Bridge', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })

    const response = await GET(request('project_ids=10,bad'))

    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('requires a discipline before contacting Bridge', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    const response = await GET(request('project_ids=10'))
    expect(response.status).toBe(400); expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects a discipline not assigned to the authorized projects', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ disciplines: [{ code: 'D-45-ELE' }] }), { status: 200 }))
    const response = await GET(request('project_ids=10&discipline=D-30-MEC'))
    expect(response.status).toBe(400)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('loads all disciplines once without a Bridge discipline filter', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ disciplines: [{ code: 'D-45-ELE' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ phases: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ meta:{projects:[]},evm:{},scurve:[] }), { status: 200 }))
    const response = await GET(request('project_ids=10&disciplines=all'))
    expect(response.status).toBe(200)
    expect(vi.mocked(fetch).mock.calls[2][0]).not.toContain('discipline=')
  })

  it('returns two independently filtered comparison series', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ disciplines: [{ code:'D-45-ELE' },{ code:'D-30-MEC' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ phases: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ meta:{projects:[]},evm:{bac:10},scurve:[{period:'2026-01',month:'Jan',plannedCum:10,earnedCum:5,actualCum:4}] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ meta:{projects:[]},evm:{bac:20},scurve:[{period:'2026-01',month:'Jan',plannedCum:20,earnedCum:8,actualCum:7}] }), { status: 200 }))
    const response = await GET(request('project_ids=10&disciplines=D-45-ELE,D-30-MEC'))
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.comparisons).toHaveLength(2)
    expect(body.comparisons.map((item:{discipline:string})=>item.discipline)).toEqual(['D-45-ELE','D-30-MEC'])
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('rejects more than two individual disciplines', async () => {
    accessMocks.getLiveAccess.mockResolvedValue({ ok: true, allowed: null, isAdmin: true, userId: 1 })
    const response = await GET(request('project_ids=10&disciplines=A,B,C'))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})

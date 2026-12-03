/**
 * XPMO AI — Live P6 Proxy
 * Proxies requests to the local bridge running on the user's machine
 * via Cloudflare tunnel at bridge.xpmoai.com
 *
 * ACCESS CONTROL: every request requires a valid session.
 * Admins see everything; other users see only projects whose EPS id
 * is assigned to them in user_eps_access (managed from /admin).
 *
 * Set BRIDGE_TOKEN in Hostinger hPanel to match bridge.js AUTH_TOKEN
 */

import { NextRequest, NextResponse } from 'next/server'
import { getLiveAccess, getAllowedProjects, expandAllowed } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export const runtime = 'nodejs'

async function bridgeFetch(path: string): Promise<any> {
  const bridge = getBridgeConfig()
  // Allow Cloudflare tunnel certificates on Hostinger
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  const res = await fetch(`${bridge.url}${path}`, {
    headers: bridge.headers,
    signal: AbortSignal.timeout(20_000),
    // Never let Next's data cache hold stale bridge data — a newly created
    // EPS node must appear without a redeploy.
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Bridge ${res.status}: ${res.statusText}`)
  return res.json()
}

// GET /api/live?endpoint=portfolio|eps|projects|project&id=xxx
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const endpoint = searchParams.get('endpoint') || 'portfolio'
  const id       = searchParams.get('id')
  const epsId    = searchParams.get('eps_id')

  // ── Access control ──
  const access = await getLiveAccess(req)
  if (!access.ok) {
    return NextResponse.json({ error: access.error, source: 'live' }, { status: access.status })
  }
  const allowed = access.allowed // null = admin (everything)

  // Optional eps=1,2,3 — load only these EPS groups (intersected with the
  // user's rights). Intersection is ancestor-aware: a grant on a parent EPS
  // node covers every nested descendant EPS.
  const epsParamRaw = searchParams.get('eps')
  const requested = epsParamRaw !== null
    ? epsParamRaw.split(',').map(x => x.trim()).filter(Boolean)
    : null
  let eff: string[] | null
  if (requested === null) {
    eff = allowed
  } else if (allowed === null) {
    eff = requested
  } else {
    const expanded = await expandAllowed(allowed)
    eff = requested.filter(e => expanded.has(String(e)))
  }

  try {
    let data: any

    switch (endpoint) {
      case 'health':
        data = await bridgeFetch('/health')
        break

      case 'portfolio': {
        if (eff !== null && eff.length === 0) {
          // Nothing selected (or nothing permitted) — empty portfolio
          return NextResponse.json({
            portfolio: {
              projectCount: 0, activityCount: 0, completeCount: 0, dataDate: null,
              bac: 0, bcwp: 0, bcws: 0, ac: 0, eac: 0, vac: 0, sv: 0, cv: 0,
              spi: 0, cpi: 0, pctComplete: 0, healthScore: 0, currency: 'SAR',
            },
            projects: [], scurve: [], source: 'live', filtered: true,
          })
        }
        if (eff === null) {
          data = await bridgeFetch('/api/portfolio')
          // Reshape to match /api/portfolio/kpis format
          return NextResponse.json({
            portfolio: {
              projectCount:  data.projectCount,
              activityCount: data.activityCount,
              completeCount: data.completeCount,
              dataDate:      data.dataDate,
              bac:  data.bac,  bcwp: data.bcwp, bcws: data.bcws || data.bcwp,
              ac:   data.ac,   eac:  data.eac,
              vac:  data.vac,  sv:   data.sv,   cv:   data.cv,
              spi:  data.spi,  cpi:  data.cpi,
              pctComplete: data.pctComplete,
              healthScore: data.healthScore,
              currency:    data.currency || 'SAR',
            },
            // Projects fetched separately when needed
            projects: [],
            scurve:   [],
            source:   'live',
          })
        }
        // Roll up KPIs from the selected/allowed EPS groups only
        const { projects: mine } = await getAllowedProjects(eff)
        const sum = (k: string) => mine.reduce((s, p) => s + (Number(p[k]) || 0), 0)
        const bac = sum('bac'), bcwp = sum('bcwp'), ac = sum('ac'), eac = sum('eac')
        const cpi = ac > 0 ? bcwp / ac : 0
        const dataDate = mine.reduce<string | null>((m, p) => {
          const d = p.dataDate ? String(p.dataDate) : null
          return d && (!m || d > m) ? d : m
        }, null)
        return NextResponse.json({
          portfolio: {
            projectCount:  mine.length,
            activityCount: sum('activityCount'),
            completeCount: sum('completeCount'),
            dataDate,
            bac, bcwp, bcws: bcwp,
            ac,  eac,
            vac: bac - eac, sv: 0, cv: bcwp - ac,
            spi: 1.0, cpi,
            pctComplete: bac > 0 ? (bcwp / bac) * 100 : 0,
            healthScore: Math.round(Math.min(Math.max(cpi, 0), 1) * 100),
            currency: 'SAR',
          },
          projects: [],
          scurve:   [],
          source:   'live',
          filtered: true,
        })
      }

      case 'eps-list': {
        // Full EPS hierarchy for the Show/Hide selector — every EPS node at any
        // depth, including empty folders. Names + breadcrumb paths, never raw
        // wbs_id numbers. Allowed groups (grant on node OR any ancestor) show
        // project counts; others show the title only.
        const fresh = searchParams.get('refresh') ? '?nocache=1' : ''
        data = await bridgeFetch(`/api/eps-tree${fresh}`)
        const nodes: any[] = data.nodes || []
        const base = allowed === null ? null : new Set(allowed.map(String))
        const list = nodes
          .filter((n: any) => n.type === 'eps')
          .map((n: any) => {
            const okEps = base === null ||
              (n.idPath || [String(n.wbsId)]).some((id: string) => base.has(String(id)))
            const common = {
              epsId: String(n.wbsId),
              label: n.name,
              path:  n.path,
              depth: Number(n.depth) || 1,
            }
            return okEps
              ? { ...common, projectCount: Number(n.projectCount) || 0, allowed: true }
              : { ...common, allowed: false }
          })
        return NextResponse.json({ eps: list, source: 'live' })
      }

      case 'eps': {
        data = await bridgeFetch('/api/eps')
        if (allowed !== null && Array.isArray(data.eps)) {
          const expanded = await expandAllowed(allowed)
          data = { ...data, eps: data.eps.filter((e: any) => expanded.has(String(e.epsId))) }
        }
        return NextResponse.json({ ...data, source: 'live' })
      }

      case 'projects': {
        if (eff !== null && eff.length === 0) {
          return NextResponse.json({ projects: [], total: 0, source: 'live', filtered: true })
        }
        if (eff !== null) {
          // Fetch exactly the selected/allowed EPS groups (not limited to ZAP prefix)
          const { projects: mine } = await getAllowedProjects(eff)
          return NextResponse.json({ projects: mine, total: mine.length, source: 'live', filtered: true })
        }
        // Default: ZAP prefix to show ZAPMO portfolio only
        const projPrefix = searchParams.get('prefix') || 'ZAP'
        const epsParam = epsId
          ? `?eps_id=${encodeURIComponent(epsId)}`
          : `?prefix=${encodeURIComponent(projPrefix)}`
        const projData = await bridgeFetch(`/api/projects${epsParam}`)
        return NextResponse.json({ ...projData, source: 'live' })
      }

      case 'project': {
        if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
        // EPS check — fail closed for restricted users. Resolved recursively
        // (grant on any ancestor EPS covers the project, at any nesting depth).
        if (allowed !== null) {
          const { ids, names } = await getAllowedProjects(allowed)
          if (!ids.has(String(id)) && !names.has(String(id))) {
            return NextResponse.json(
              { error: 'You do not have access to this project.', source: 'live' },
              { status: 403 }
            )
          }
        }
        data = await bridgeFetch(`/api/project/${encodeURIComponent(id)}`)
        // Compute DCMA + insights from bridge activity data
        if (data.activities?.length > 0) {
          const { computeDCMAFromActivities, computeInsightsFromStored } = await import('@/lib/dcmaCompute')
          const acts = (data.activities || []).map((a: any) => ({
            status:           a.status,
            type:             a.type || 'TT_Task',
            phys_pct:         a.physPct,
            total_float_hrs:  a.totalFloatHrs ?? (a.totalFloatDays ?? 0) * 8,
            planned_start:    a.plannedStart,
            planned_finish:   a.plannedFinish,
            actual_start:     a.actualStart,
            actual_finish:    a.actualFinish,
            planned_duration: a.plannedDuration,
            constraint_type:  a.constraintType || '',
            has_predecessor:  a.hasPredecessor,
            has_successor:    a.hasSuccessor,
            bac:  a.bac,
            ac:   a.ac,
            bcwp: a.bcwp,
          }))
          const evmForDCMA = {
            bac:          data.kpis?.bac   || 0,
            bcwp:         data.kpis?.bcwp  || 0,
            bcws:         data.kpis?.bcwp  || 0,
            ac:           data.kpis?.ac    || 0,
            eac:          data.kpis?.eac   || 0,
            spi:          data.kpis?.spi   || 1,
            cpi:          data.kpis?.cpi   || 1,
            isBaseline:   false,
            hasCosts:     (data.kpis?.bac || 0) > 0,
            hasActuals:   (data.kpis?.ac  || 0) > 0,
            hasResources: (data.kpis?.bac || 0) > 0,
            costPattern:  'real',
            currency:     data.kpis?.currency || 'SAR',
            delayDays:    data.kpis?.delayDays || 0,
            plannedStart:    data.project?.plannedStart    || null,
            scheduledFinish: data.project?.scheduledFinish || null,
            mustFinishDate:  null,
            dataDate:        data.project?.dataDate || null,
          }
          const hasPredData = acts.some((a: any) => a.has_predecessor !== undefined && a.has_predecessor !== null)
          const dcma     = computeDCMAFromActivities(acts, evmForDCMA, hasPredData)
          const insights = computeInsightsFromStored(evmForDCMA, dcma, acts)
          return NextResponse.json({ ...data, dcma, insights, source: 'live' })
        }
        return NextResponse.json({ ...data, source: 'live' })
      }

      case 'scurve': {
        if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
        if (allowed !== null) {
          const { ids, names } = await getAllowedProjects(allowed)
          if (!ids.has(String(id)) && !names.has(String(id))) {
            return NextResponse.json(
              { error: 'You do not have access to this project.', source: 'live' },
              { status: 403 }
            )
          }
        }
        data = await bridgeFetch(`/api/scurve/${encodeURIComponent(id)}`)
        return NextResponse.json({ ...data, source: 'live' })
      }

      case 'scurve-portfolio': {
        // Live monthly PV/EV/AC S-curve for the selected EPS groups
        if (eff !== null && eff.length === 0) {
          return NextResponse.json({ scurve: [], source: 'live', filtered: true })
        }
        type BridgePoint = { period: string; month: string; plannedCum: number; actualCum: number; earnedCum: number }
        const curves: BridgePoint[][] = eff === null
          ? [((await bridgeFetch('/api/scurve-eps')).scurve || []) as BridgePoint[]]
          : await Promise.all(eff.map(async (e) => {
              try {
                const r = await bridgeFetch(`/api/scurve-eps?under_wbs_id=${encodeURIComponent(e)}`)
                return (r.scurve || []) as BridgePoint[]
              } catch { return [] as BridgePoint[] }
            }))
        // Merge: cumulative→periodic per curve, sum by period, re-accumulate
        const periodic = new Map<string, { pv: number; ev: number; ac: number }>()
        for (const curve of curves) {
          let pp = 0, pe = 0, pa = 0
          for (const pt of curve) {
            const key = String(pt.period ?? pt.month)
            const cur = periodic.get(key) || { pv: 0, ev: 0, ac: 0 }
            cur.pv += (Number(pt.plannedCum) || 0) - pp
            cur.ev += (Number(pt.earnedCum)  || 0) - pe
            cur.ac += (Number(pt.actualCum)  || 0) - pa
            periodic.set(key, cur)
            pp = Number(pt.plannedCum) || 0
            pe = Number(pt.earnedCum)  || 0
            pa = Number(pt.actualCum)  || 0
          }
        }
        const keys = Array.from(periodic.keys()).sort()
        let cp = 0, ce = 0, ca = 0
        const scurve = keys.map(k => {
          const v = periodic.get(k)!
          cp += v.pv; ce += v.ev; ca += v.ac
          const d = new Date(k)
          const label = isNaN(d.getTime())
            ? k
            : d.toLocaleString('en', { month: 'short', year: '2-digit' })
          return { month: label, plannedCum: Math.round(cp), earnedCum: Math.round(ce), actualCum: Math.round(ca) }
        })
        return NextResponse.json({ scurve, source: 'live', filtered: eff !== null })
      }

      case 'eps-tree': {
        data = await bridgeFetch('/api/eps-tree')
        if (allowed !== null && Array.isArray(data.nodes)) {
          const base = new Set(allowed.map(String))
          data = {
            ...data,
            nodes: data.nodes.filter((n: any) =>
              (n.idPath || [String(n.wbsId)]).some((x: string) => base.has(String(x)))),
          }
        }
        return NextResponse.json({ ...data, source: 'live' })
      }

      default:
        return NextResponse.json({ error: 'Unknown endpoint' }, { status: 400 })
    }

    return NextResponse.json({ ...data, source: 'live' })

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Live API]', msg)
    return NextResponse.json(
      { error: msg, bridgeOffline: true, source: 'live' },
      { status: 503 }
    )
  }
}

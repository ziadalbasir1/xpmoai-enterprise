/**
 * XPMO AI — Portfolio KPIs API v2
 * Aggregates ALL approved baseline snapshots into a true portfolio view.
 * Returns: { portfolio, projects, scurve }
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, snapshotScope } from '@/lib/sessionUser'

export const runtime = 'nodejs'

// group=approved,uploaded → SQL clause for the upload workspace groups
function groupClauseFor(groupParam: string | null, legacyClause: string): { clause: string; explicit: boolean } {
  if (groupParam === null) return { clause: legacyClause, explicit: false }
  const g = groupParam.split(',').map(x => x.trim()).filter(Boolean)
  const wantA = g.includes('approved')
  const wantU = g.includes('uploaded')
  if (wantA && wantU) return { clause: '1=1', explicit: true }
  if (wantU) return { clause: "(approval_status IS NULL OR approval_status != 'approved')", explicit: true }
  if (wantA) return { clause: "approval_status = 'approved'", explicit: true }
  return { clause: '1=0', explicit: true }
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const scope = snapshotScope(user)
  const grp = groupClauseFor(new URL(req.url).searchParams.get('group'), "approval_status = 'approved'")
  try {
    // ── 1. All approved baseline snapshots ──────────────────────────────
    const [snapRows]: any = await db.execute(
      `SELECT id, file_name, project_id, project_name, data_date,
              planned_start, scheduled_finish, delay_days, delay_status,
              bac, bcwp, bcws, ac, eac, spi, cpi, sv, cv, vac,
              activity_count, complete_count, active_count, not_started_count,
              milestone_count, critical_count, dcma_score,
              cost_pattern, has_actuals, is_baseline, currency,
              approval_status, snapshot_type, created_at, ev_source
       FROM portfolio_snapshots
       WHERE ${grp.clause}${scope.clause}
       ORDER BY bac DESC`,
      scope.params
    )

    const snaps: any[] = snapRows || []

    // If no snapshots in scope: explicit group selection → empty result; legacy → demo
    if (snaps.length === 0) {
      if (grp.explicit) {
        return NextResponse.json({
          portfolio: {
            projectCount: 0, activityCount: 0, completeCount: 0, dataDate: null,
            bac: 0, bcwp: 0, bcws: 0, ac: 0, eac: 0, vac: 0, sv: 0, cv: 0,
            spi: 0, cpi: 0, pctComplete: 0, healthScore: 0, currency: 'USD',
          },
          projects: [], scurve: [],
        })
      }
      return NextResponse.json(buildDemoResponse())
    }

    // ── 2. Portfolio-level aggregation ───────────────────────────────────
    const totalBAC  = snaps.reduce((s, x) => s + Number(x.bac),  0)
    const totalBCWP = snaps.reduce((s, x) => s + Number(x.bcwp), 0)
    const totalBCWS = snaps.reduce((s, x) => s + Number(x.bcws), 0)
    const totalAC   = snaps.reduce((s, x) => s + Number(x.ac),   0)
    const totalEAC  = snaps.reduce((s, x) => s + Number(x.eac),  0)
    const totalActs = snaps.reduce((s, x) => s + Number(x.activity_count), 0)
    const totalComp = snaps.reduce((s, x) => s + Number(x.complete_count), 0)

    const portSPI   = totalBCWS > 0 ? totalBCWP / totalBCWS : 0
    const portCPI   = totalAC   > 0 ? totalBCWP / totalAC   : 0
    const portVAC   = totalBAC  - totalEAC
    const portSV    = totalBCWP - totalBCWS
    const portCV    = totalBCWP - totalAC
    const portPct   = totalBAC  > 0 ? (totalBCWP / totalBAC) * 100 : 0
    const healthScore = Math.round(Math.min(((portSPI * 0.5 + portCPI * 0.5) / 1.0) * 100, 100))

    // Most recent data date across all snapshots
    const latestDataDate = snaps
      .map(s => s.data_date)
      .filter(Boolean)
      .sort()
      .reverse()[0] || null

    // ── 3. Per-project rows ───────────────────────────────────────────────
    const projects = snaps.map(s => {
      const bac  = Number(s.bac)
      const bcwp = Number(s.bcwp)
      const bcws = Number(s.bcws)
      const ac   = Number(s.ac)
      const spi  = Number(s.spi)
      const cpi  = Number(s.cpi)
      const pct  = bac > 0 ? (bcwp / bac) * 100 : 0
      const rag  = (spi >= 1.0 && cpi >= 0.95) ? 'green'
                 : (spi >= 0.75 || cpi >= 0.85) ? 'amber'
                 : 'red'
      return {
        id:           s.id,
        projectId:    s.project_id,
        evSource:     s.ev_source || null,
        projectName:  s.project_name || s.project_id || s.file_name,
        dataDate:     s.data_date ? new Date(s.data_date).toISOString().slice(0, 10) : null,
        fileName:     s.file_name,
        bac, bcwp, bcws, ac,
        eac:          Number(s.eac),
        vac:          Number(s.vac),
        spi, cpi,
        pctComplete:  pct,
        delayDays:    Number(s.delay_days),
        delayStatus:  s.delay_status,
        activityCount: Number(s.activity_count),
        completeCount: Number(s.complete_count),
        criticalCount: Number(s.critical_count),
        dcmaScore:    Number(s.dcma_score),
        currency:     s.currency || 'USD',
        isBaseline:   Boolean(s.is_baseline),
        rag,
      }
    })

    // ── 4. Combined S-curve (aggregate by month) ──────────────────────────
    const snapshotIds = snaps.map(s => s.id)
    let scurve: any[] = []

    if (snapshotIds.length > 0) {
      const placeholders = snapshotIds.map(() => '?').join(',')
      const [scRows]: any = await db.execute(
        `SELECT
           DATE_FORMAT(period_date, '%Y-%m-01') AS month,
           SUM(planned_cum) AS planned,
           SUM(earned_cum)  AS earned,
           SUM(actual_cum)  AS actual
         FROM snapshot_scurve
         WHERE snapshot_id IN (${placeholders})
         GROUP BY month
         ORDER BY month ASC`,
        snapshotIds
      )

      scurve = (scRows || []).map((r: any) => {
        const d = new Date(r.month)
        const label = d.toLocaleString('en', { month: 'short', year: '2-digit' })
        return {
          month:   label,
          planned: Math.round(Number(r.planned) / 1_000_000),
          earned:  Math.round(Number(r.earned)  / 1_000_000),
          actual:  Math.round(Number(r.actual)  / 1_000_000),
        }
      })
    }

    return NextResponse.json({
      portfolio: {
        projectCount:  snaps.length,
        activityCount: totalActs,
        completeCount: totalComp,
        dataDate:      latestDataDate,
        bac:  totalBAC,  bcwp: totalBCWP, bcws: totalBCWS,
        ac:   totalAC,   eac:  totalEAC,
        vac:  portVAC,   sv:   portSV,    cv:   portCV,
        spi:  portSPI,   cpi:  portCPI,
        pctComplete:  portPct,
        healthScore,
        currency: snaps[0]?.currency || 'USD',
      },
      projects,
      scurve,
    })

  } catch (err: unknown) {
    console.error('[KPIs API v2]', err)
    return NextResponse.json(buildDemoResponse())
  }
}

// Demo fallback
function buildDemoResponse() {
  return {
    portfolio: {
      projectCount: 4, activityCount: 55000, completeCount: 18000,
      dataDate: '2025-04-30',
      bac: 5050000000, bcwp: 2840000000, bcws: 4150000000,
      ac: 3120000000, eac: 5550000000,
      vac: -500000000, sv: -1310000000, cv: -280000000,
      spi: 0.684, cpi: 0.910, pctComplete: 56.2, healthScore: 80,
      currency: 'SAR',
    },
    projects: [
      { id: 0, projectId: 'DEMO-1', projectName: 'Urban Residential Programme',
        dataDate: '2025-04-30', bac: 1800000000, bcwp: 1200000000,
        bcws: 1650000000, ac: 1280000000, eac: 1900000000,
        vac: -100000000, spi: 0.727, cpi: 0.938, pctComplete: 66.7,
        delayDays: 45, delayStatus: 'delayed', activityCount: 18000,
        completeCount: 9000, criticalCount: 420, dcmaScore: 74,
        currency: 'SAR', isBaseline: false, rag: 'amber' },
      { id: 0, projectId: 'DEMO-2', projectName: 'Highways & Roads Package',
        dataDate: '2025-04-30', bac: 1500000000, bcwp: 900000000,
        bcws: 1400000000, ac: 1020000000, eac: 1700000000,
        vac: -200000000, spi: 0.643, cpi: 0.882, pctComplete: 60.0,
        delayDays: 90, delayStatus: 'delayed', activityCount: 14000,
        completeCount: 5000, criticalCount: 380, dcmaScore: 61,
        currency: 'SAR', isBaseline: false, rag: 'red' },
      { id: 0, projectId: 'DEMO-3', projectName: 'Water & Utilities Network',
        dataDate: '2025-04-30', bac: 980000000, bcwp: 490000000,
        bcws: 680000000, ac: 530000000, eac: 1060000000,
        vac: -80000000, spi: 0.721, cpi: 0.925, pctComplete: 50.0,
        delayDays: 30, delayStatus: 'at-risk', activityCount: 12000,
        completeCount: 3000, criticalCount: 210, dcmaScore: 82,
        currency: 'SAR', isBaseline: false, rag: 'amber' },
      { id: 0, projectId: 'DEMO-4', projectName: 'Ports & Logistics Facilities',
        dataDate: '2025-04-30', bac: 770000000, bcwp: 250000000,
        bcws: 420000000, ac: 290000000, eac: 890000000,
        vac: -120000000, spi: 0.595, cpi: 0.862, pctComplete: 32.5,
        delayDays: 120, delayStatus: 'delayed', activityCount: 11000,
        completeCount: 1000, criticalCount: 290, dcmaScore: 58,
        currency: 'SAR', isBaseline: false, rag: 'red' },
    ],
    scurve: [
      { month: 'Jan 23', planned: 120,  earned: 88,  actual: 95   },
      { month: 'Apr 23', planned: 280,  earned: 195, actual: 210  },
      { month: 'Jul 23', planned: 520,  earned: 370, actual: 390  },
      { month: 'Oct 23', planned: 810,  earned: 590, actual: 620  },
      { month: 'Jan 24', planned: 1200, earned: 870, actual: 900  },
      { month: 'Apr 24', planned: 1700, earned: 1240,actual: 1280 },
      { month: 'Jul 24', planned: 2300, earned: 1680,actual: 1750 },
      { month: 'Oct 24', planned: 2900, earned: 2100,actual: 2200 },
      { month: 'Jan 25', planned: 3400, earned: 2580,actual: 2700 },
      { month: 'Apr 25', planned: 4150, earned: 2840,actual: 3120 },
    ],
  }
}

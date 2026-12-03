/**
 * XPMO AI — Portfolio Risk Intelligence API
 * GET /api/portfolio/risks?snapshot=N  (optional — omit for all approved snapshots)
 */
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, snapshotScope } from '@/lib/sessionUser'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const snapshotId = searchParams.get('snapshot')
    const scope = snapshotScope(user)

    // Get snapshots in scope (workspace-filtered for non-admins)
    const [snapRows]: any = snapshotId
      ? await db.execute(
          `SELECT id, project_name, project_id, bac, currency, data_date
           FROM portfolio_snapshots WHERE id = ?${scope.clause}`, [snapshotId, ...scope.params])
      : await db.execute(
          `SELECT id, project_name, project_id, bac, currency, data_date
           FROM portfolio_snapshots WHERE (approval_status = 'approved' OR approval_status IS NULL)${scope.clause}
           ORDER BY bac DESC`, scope.params)

    const snaps: any[] = snapRows || []
    if (snaps.length === 0) return NextResponse.json({ risks: [], projects: [], summary: null })

    const snapIds = snaps.map((s: any) => s.id)
    const placeholders = snapIds.map(() => '?').join(',')

    // Get all risks
    const [riskRows]: any = await db.execute(
      `SELECT r.snapshot_id, r.risk_id, r.name, r.type, r.status,
              r.probability, r.impact_cost, r.impact_schedule,
              r.cause, r.effect
       FROM snapshot_risks r
       WHERE r.snapshot_id IN (${placeholders})
       ORDER BY (r.probability * r.impact_cost) DESC`,
      snapIds
    )
    const risks: any[] = riskRows || []

    // Build snap lookup
    const snapMap: Record<number, any> = {}
    snaps.forEach((s: any) => { snapMap[s.id] = s })

    // Enrich risks with project info + computed score
    const totalBAC = snaps.reduce((s: number, x: any) => s + Number(x.bac || 0), 0)

    const enriched = risks.map((r: any) => {
      const snap = snapMap[r.snapshot_id] || {}
      const prob = Number(r.probability) || 0
      const impCost = Number(r.impact_cost) || 0
      const impSched = Number(r.impact_schedule) || 0
      const bac = Number(snap.bac) || 1

      // Normalize impact to 0-1 scale relative to project BAC
      const impactNorm = impCost > 0
        ? Math.min(impCost / bac, 1)
        : Math.min(impSched / 365, 1)

      // Risk score = P × I (0-1)
      const score = prob * (impCost > 0 ? Math.min(impCost / bac, 1) : impactNorm)

      // P band (1-5)
      const pBand = prob < 0.2 ? 1 : prob < 0.4 ? 2 : prob < 0.6 ? 3 : prob < 0.8 ? 4 : 5
      // I band (1-5) based on % of BAC
      const impPct = impCost > 0 ? (impCost / bac) * 100 : 0
      const iBand = impPct < 1 ? 1 : impPct < 5 ? 2 : impPct < 10 ? 3 : impPct < 20 ? 4 : 5

      // RAG
      const cell = pBand * iBand
      const rag = cell >= 15 ? 'red' : cell >= 6 ? 'amber' : 'green'

      return {
        snapshotId:   r.snapshot_id,
        projectName:  snap.project_name || snap.project_id || `Snapshot #${r.snapshot_id}`,
        projectId:    snap.project_id,
        riskId:       r.risk_id,
        name:         r.name,
        type:         r.type || 'Threat',
        status:       r.status || 'Proposed',
        probability:  prob,
        impactCost:   impCost,
        impactSchedule: impSched,
        impactPct:    impPct,
        cause:        r.cause || '',
        pBand, iBand, score, rag,
      }
    })

    // Heatmap — count risks per cell [pBand][iBand]
    const heatmap: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0))
    enriched.forEach(r => { heatmap[r.pBand - 1][r.iBand - 1]++ })

    // Summary KPIs
    const open   = enriched.filter(r => r.status !== 'Closed' && r.status !== 'Resolved')
    const high   = open.filter(r => r.rag === 'red').length
    const medium = open.filter(r => r.rag === 'amber').length
    const low    = open.filter(r => r.rag === 'green').length
    const expectedImpact = enriched.reduce((s, r) => s + r.probability * r.impactCost, 0)

    // Per-project summary
    const projMap: Record<string, any> = {}
    enriched.forEach(r => {
      const key = String(r.snapshotId)
      if (!projMap[key]) {
        projMap[key] = {
          snapshotId: r.snapshotId,
          projectName: r.projectName,
          projectId: r.projectId,
          total: 0, high: 0, medium: 0, low: 0, expectedImpact: 0,
        }
      }
      projMap[key].total++
      if (r.rag === 'red')   projMap[key].high++
      if (r.rag === 'amber') projMap[key].medium++
      if (r.rag === 'green') projMap[key].low++
      projMap[key].expectedImpact += r.probability * r.impactCost
    })

    return NextResponse.json({
      summary: {
        totalRisks: enriched.length,
        openRisks: open.length,
        high, medium, low,
        expectedImpact,
        currency: snaps[0]?.currency || 'SAR',
        projectCount: snaps.length,
        riskProjectCount: Object.keys(projMap).length,
      },
      heatmap,
      risks: enriched.slice(0, 200),
      projects: Object.values(projMap).sort((a: any, b: any) => b.high - a.high || b.total - a.total),
    })

  } catch (err: unknown) {
    console.error('[Risks API]', err)
    return NextResponse.json({ risks: [], projects: [], summary: null })
  }
}

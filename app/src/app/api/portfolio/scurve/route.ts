/**
 * XPMO AI — Portfolio S-Curve API
 * GET /api/portfolio/scurve?ids=1,2,3
 * Returns combined cumulative BCWS/BCWP/AC for the given snapshot IDs.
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
    const idsParam = searchParams.get('ids') || ''
    let ids = idsParam.split(',').map(Number).filter(n => n > 0)

    // Workspace scope — drop snapshot ids the user may not see
    if (ids.length > 0 && user.role !== 'admin') {
      const scope = snapshotScope(user)
      const ph = ids.map(() => '?').join(',')
      const [visible]: any = await db.execute(
        `SELECT id FROM portfolio_snapshots WHERE id IN (${ph})${scope.clause}`,
        [...ids, ...scope.params]
      )
      const visibleIds = new Set((visible || []).map((r: any) => Number(r.id)))
      ids = ids.filter(i => visibleIds.has(i))
    }

    if (ids.length === 0) {
      return NextResponse.json({ scurve: [] })
    }

    const placeholders = ids.map(() => '?').join(',')
    const [rows]: any = await db.execute(
      `SELECT
         DATE_FORMAT(period_date, '%Y-%m-01') AS month,
         SUM(planned_cum) AS planned,
         SUM(earned_cum)  AS earned,
         SUM(actual_cum)  AS actual
       FROM snapshot_scurve
       WHERE snapshot_id IN (${placeholders})
       GROUP BY month
       ORDER BY month ASC`,
      ids
    )

    const scurve = (rows || []).map((r: any) => {
      const d = new Date(r.month)
      return {
        month:   d.toLocaleString('en', { month: 'short', year: '2-digit' }),
        planned: Math.round(Number(r.planned) / 1_000_000),
        earned:  Math.round(Number(r.earned)  / 1_000_000),
        actual:  Math.round(Number(r.actual)  / 1_000_000),
      }
    })

    return NextResponse.json({ scurve })
  } catch (err: unknown) {
    console.error('[Scurve API]', err)
    return NextResponse.json({ scurve: [] })
  }
}

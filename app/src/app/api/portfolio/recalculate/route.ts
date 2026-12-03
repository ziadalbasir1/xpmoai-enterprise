/**
 * XPMO AI — Recalculate DCMA + Insights from stored activity data
 * GET /api/portfolio/recalculate?snapshot=N
 * No file re-upload needed — reads snapshot_activities + portfolio_snapshots
 */

import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { computeDCMAFromActivities, computeInsightsFromStored, EVMForInsights } from '@/lib/dcmaCompute'
import { getSessionUser, canSeeSnapshot } from '@/lib/sessionUser'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const snapshotId = searchParams.get('snapshot')
    const lang = searchParams.get('lang') || 'en'
    if (!snapshotId) return NextResponse.json({ error: 'snapshot param required' }, { status: 400 })

    // 1. Load snapshot KPIs
    const [snapRows]: any = await db.execute(
      'SELECT * FROM portfolio_snapshots WHERE id = ?', [snapshotId]
    )
    if (!snapRows?.length) return NextResponse.json({ error: 'Snapshot not found' }, { status: 404 })
    const snap = snapRows[0]

    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    if (!canSeeSnapshot(user, snap)) {
      return NextResponse.json({ error: 'You do not have access to this snapshot.' }, { status: 403 })
    }

    // 2. Load stored activities
    const [actRows]: any = await db.execute(
      `SELECT status, type, phys_pct, total_float_hrs,
              planned_start, planned_finish, actual_start, actual_finish,
              planned_duration, constraint_type,
              has_predecessor, has_successor,
              bac, ac, bcwp, bcws
       FROM snapshot_activities WHERE snapshot_id = ?`,
      [snapshotId]
    )
    const activities = actRows || []
    const hasPredData = activities.some((a: any) => a.has_predecessor !== null)

    // 3. Build EVM object for computation
    const evm: EVMForInsights = {
      bac:          Number(snap.bac)  || 0,
      bcwp:         Number(snap.bcwp) || 0,
      bcws:         Number(snap.bcws) || 0,
      ac:           Number(snap.ac)   || 0,
      eac:          Number(snap.eac)  || 0,
      spi:          Number(snap.spi)  || 1,
      cpi:          Number(snap.cpi)  || 1,
      isBaseline:   Boolean(snap.is_baseline),
      hasCosts:     Boolean(snap.has_costs),
      hasActuals:   Boolean(snap.has_actuals),
      hasResources: Boolean(snap.has_resources),
      costPattern:  snap.cost_pattern || 'unknown',
      currency:     snap.currency || 'USD',
      delayDays:    Number(snap.delay_days) || 0,
      plannedStart:    snap.planned_start    || null,
      scheduledFinish: snap.scheduled_finish || null,
      mustFinishDate:  snap.must_finish_date || null,
      dataDate:        snap.data_date        || null,
    }

    // 4. Compute DCMA + insights
    const dcma     = computeDCMAFromActivities(activities, evm, hasPredData)
    const insights = computeInsightsFromStored(evm, dcma, activities, lang)

    // 5. Ensure tables exist
    await db.execute(`CREATE TABLE IF NOT EXISTS snapshot_dcma (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      snapshot_id   INT NOT NULL,
      check_id      INT,
      check_name    VARCHAR(100),
      count_val     INT DEFAULT 0,
      total_val     INT DEFAULT 0,
      pct_val       DECIMAL(6,2) DEFAULT 0,
      threshold_pct DECIMAL(6,2) DEFAULT 0,
      pass_fail     TINYINT(1) DEFAULT 0,
      description   TEXT,
      INDEX idx_snapshot (snapshot_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)

    await db.execute(`CREATE TABLE IF NOT EXISTS snapshot_insights (
      id             INT AUTO_INCREMENT PRIMARY KEY,
      snapshot_id    INT NOT NULL,
      file_type      VARCHAR(50),
      has_actuals    TINYINT(1) DEFAULT 0,
      has_costs      TINYINT(1) DEFAULT 0,
      has_resources  TINYINT(1) DEFAULT 0,
      cost_pattern   VARCHAR(50),
      delay_days     INT DEFAULT 0,
      delay_status   VARCHAR(50),
      cpli           DECIMAL(8,4) DEFAULT 0,
      dcma_passes    INT DEFAULT 0,
      dcma_fails     INT DEFAULT 0,
      evm_narrative  TEXT,
      critical_chain TEXT,
      risk_flags     JSON,
      quality_flags  JSON,
      recommendation TEXT,
      INDEX idx_snapshot (snapshot_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)

    // 6. Delete old rows and insert fresh
    await db.execute('DELETE FROM snapshot_dcma     WHERE snapshot_id = ?', [snapshotId])
    await db.execute('DELETE FROM snapshot_insights WHERE snapshot_id = ?', [snapshotId])

    if (dcma.checks.length > 0) {
      const conn = await db.getConnection()
      try {
        await conn.query(
          `INSERT INTO snapshot_dcma
            (snapshot_id, check_id, check_name, count_val, total_val,
             pct_val, threshold_pct, pass_fail, description) VALUES ?`,
          [dcma.checks.map(c => [
            snapshotId, c.id, c.name, c.count, c.total,
            c.pct, c.threshold, c.pass ? 1 : 0, c.description,
          ])]
        )
      } finally { conn.release() }
    }

    await db.execute(
      `INSERT INTO snapshot_insights
        (snapshot_id, file_type, has_actuals, has_costs, has_resources, cost_pattern,
         delay_days, delay_status, cpli, dcma_passes, dcma_fails,
         evm_narrative, critical_chain, risk_flags, quality_flags, recommendation)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        snapshotId,
        insights.fileType,
        insights.hasActuals   ? 1 : 0,
        insights.hasCosts     ? 1 : 0,
        insights.hasResources ? 1 : 0,
        insights.costPattern,
        insights.delayDays,
        insights.delayStatus,
        dcma.cpli,
        dcma.passes,
        dcma.fails,
        insights.evmNarrative,
        insights.criticalChain,
        JSON.stringify(insights.riskFlags),
        JSON.stringify(insights.qualityFlags),
        insights.recommendation,
      ]
    )

    // 7. Also update dcma_score on the snapshot
    await db.execute(
      'UPDATE portfolio_snapshots SET dcma_score = ? WHERE id = ?',
      [dcma.score, snapshotId]
    )

    return NextResponse.json({
      success: true,
      dcma: { ...dcma, totalActivities: activities.length },
      insights: { ...insights, cpli: dcma.cpli, dcma_passes: dcma.passes, dcma_fails: dcma.fails },
    })

  } catch (err: unknown) {
    console.error('[Recalculate API]', err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

/**
 * XPMO AI — AI Advisor Engine
 * Merges uploaded snapshots (DB) + live bridge projects.
 * Pure rule-based. No external AI API.
 */
import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/db'
import { getSessionUser, snapshotScope } from '@/lib/sessionUser'
import { getAllowedProjects } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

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

async function bridgeFetch(path: string) {
  try {
    const bridge = getBridgeConfig()
    const r = await fetch(`${bridge.url}${path}`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(10_000),
    })
    if (!r.ok) return null
    return await r.json()
  } catch { return null }
}

function fmtM(n: number, cur = 'SAR') {
  const a = Math.abs(n)
  if (a >= 1e9) return `${n < 0 ? '-' : ''}${(a/1e9).toFixed(2)}B ${cur}`
  if (a >= 1e6) return `${n < 0 ? '-' : ''}${(a/1e6).toFixed(1)}M ${cur}`
  if (a >= 1e3) return `${n < 0 ? '-' : ''}${(a/1e3).toFixed(0)}K ${cur}`
  return `${n.toFixed(0)} ${cur}`
}

function buildActions(p: any) {
  const actions: any[] = []
  const { cpi, spi, dcmaScore, negFloat, nearCrit, delayDays, bac, eac, currency, dcmaFails, missingLogicPct } = p

  if (cpi > 0 && cpi < 0.80) actions.push({ priority: 1, type: 'cost',
    title: `Cost overrun — CPI ${cpi.toFixed(3)}`,
    detail: `EAC ${fmtM(eac, currency)} vs BAC ${fmtM(bac, currency)}. ${((1/cpi-1)*100).toFixed(0)}% over budget.`,
    action: 'Conduct cost variance review by WBS. Update EAC forecast and identify recovery options.' })
  else if (cpi > 0 && cpi < 0.90) actions.push({ priority: 2, type: 'cost',
    title: `Cost pressure — CPI ${cpi.toFixed(3)}`,
    detail: 'Actual cost trending above earned value.',
    action: 'Review cost codes with highest variance. Implement weekly cost tracking.' })

  if (spi > 0 && spi < 0.75) actions.push({ priority: 1, type: 'schedule',
    title: `Schedule recovery needed — SPI ${spi.toFixed(3)}`,
    detail: `Significantly behind planned value.${delayDays > 0 ? ` ${delayDays} days delayed.` : ''}`,
    action: 'Develop 4-week recovery plan. Fast-track or crash critical path activities.' })
  else if (spi > 0 && spi < 0.85) actions.push({ priority: 2, type: 'schedule',
    title: `Schedule slippage — SPI ${spi.toFixed(3)}`,
    detail: `${delayDays > 0 ? `${delayDays} days behind planned finish.` : 'Behind planned value.'}`,
    action: 'Review critical path. Mobilise resources on lagging work packages.' })

  if (negFloat > 0) actions.push({ priority: 1, type: 'critical',
    title: `${negFloat} activit${negFloat > 1 ? 'ies' : 'y'} with negative float`,
    detail: 'Constraint dates already breached. Cannot finish on time without intervention.',
    action: 'Immediately review constraint dates and logic. Escalate to PMO Director.' })

  if (nearCrit > 0) actions.push({ priority: 2, type: 'critical',
    title: `${nearCrit} near-critical activities (≤5d float)`,
    detail: 'Any delay pushes these onto the critical path.',
    action: 'Monitor daily. Pre-position resources. Protect from new scope.' })

  if (dcmaScore > 0 && dcmaScore < 60) actions.push({ priority: 2, type: 'quality',
    title: `Schedule quality critical — DCMA ${dcmaScore}/100`,
    detail: `${dcmaFails || '?'} of 14 DCMA checks failing.`,
    action: 'Run schedule health workshop. Fix missing logic, hard constraints, negative float.' })

  if ((missingLogicPct || 0) > 10) actions.push({ priority: 2, type: 'quality',
    title: `${missingLogicPct.toFixed(0)}% activities have missing logic`,
    detail: 'Open-end activities produce unreliable float and critical path analysis.',
    action: 'Assign predecessor/successor to all open-end activities.' })

  if (delayDays > 90) actions.push({ priority: 1, type: 'delay',
    title: `${delayDays} days beyond Must Finish Date`,
    detail: 'Contractual breach risk. Notification may be required.',
    action: 'Prepare delay justification report. Engage client on revised milestones.' })

  return actions.sort((a, b) => a.priority - b.priority)
}

function riskScore(p: any) {
  let s = 0
  if (p.cpi > 0 && p.cpi < 0.80)  s += 35
  else if (p.cpi > 0 && p.cpi < 0.90) s += 20
  if (p.spi > 0 && p.spi < 0.75)  s += 25
  else if (p.spi > 0 && p.spi < 0.85) s += 15
  if (p.dcmaScore < 60) s += 20
  else if (p.dcmaScore < 75) s += 10
  if (p.negFloat > 0) s += 15
  if (p.delayDays > 60) s += 10
  return s
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    const scope = snapshotScope(user)
    let allowedEps: string[] | null = null
    try {
      const [er]: any = await db.execute('SELECT eps_id FROM user_eps_access WHERE user_id = ?', [user.id])
      const epsList = (er || []).map((r: any) => String(r.eps_id))
      allowedEps = user.role === 'admin' ? (epsList.length ? epsList : null) : epsList
    } catch { allowedEps = user.role === 'admin' ? null : [] }

    const { searchParams } = new URL(req.url)
    const snapshotId = searchParams.get('snapshot')
    const sourceFilter = searchParams.get('source') // 'live' | 'upload' | null (both)
    const lang = searchParams.get('lang') || 'en'
    const grp = groupClauseFor(searchParams.get('group'), "(approval_status = 'approved' OR approval_status IS NULL)")
    const epsParamRaw = searchParams.get('eps')
    const requestedEps = epsParamRaw !== null
      ? epsParamRaw.split(',').map(x => x.trim()).filter(Boolean)
      : null
    const effEps: string[] | null = requestedEps === null
      ? allowedEps
      : (allowedEps === null ? requestedEps : requestedEps.filter(e => allowedEps!.includes(String(e))))

    const projects: any[] = []

    // ── Uploaded snapshots ─────────────────────────────────────────────────
    if (!snapshotId || true) { // always load uploaded
      const [snapRows]: any = snapshotId
        ? await db.execute(`SELECT * FROM portfolio_snapshots WHERE id = ?${scope.clause}`, [snapshotId, ...scope.params])
        : await db.execute(`SELECT * FROM portfolio_snapshots
            WHERE ${grp.clause}${scope.clause} ORDER BY bac DESC`, scope.params)

      const snaps: any[] = snapRows || []
      const snapIds = snaps.map((s: any) => s.id)

      let insightMap: Record<number, any> = {}
      let dcmaMap: Record<number, any[]>  = {}
      let floatMap: Record<number, any>   = {}

      if (snapIds.length > 0) {
        const ph = snapIds.map(() => '?').join(',')
        const [ir]: any = await db.execute(`SELECT * FROM snapshot_insights WHERE snapshot_id IN (${ph})`, snapIds).catch(() => [[]])
        const [dr]: any = await db.execute(`SELECT snapshot_id, check_id, check_name, count_val, pct_val, pass_fail FROM snapshot_dcma WHERE snapshot_id IN (${ph})`, snapIds).catch(() => [[]])
        const [fr]: any = await db.execute(`SELECT snapshot_id,
          SUM(CASE WHEN total_float_hrs < 0 THEN 1 ELSE 0 END) AS neg,
          SUM(CASE WHEN total_float_hrs >= 0 AND total_float_hrs <= 40 THEN 1 ELSE 0 END) AS near
          FROM snapshot_activities WHERE snapshot_id IN (${ph}) AND status != 'TK_Complete'
          GROUP BY snapshot_id`, snapIds).catch(() => [[]])
        ;(ir||[]).forEach((r: any) => { insightMap[r.snapshot_id] = r })
        ;(dr||[]).forEach((r: any) => { if (!dcmaMap[r.snapshot_id]) dcmaMap[r.snapshot_id] = []; dcmaMap[r.snapshot_id].push(r) })
        ;(fr||[]).forEach((r: any) => { floatMap[r.snapshot_id] = r })
      }

      snaps.forEach((s: any) => {
        const ins  = insightMap[s.id] || {}
        const dcma = dcmaMap[s.id]    || []
        const fl   = floatMap[s.id]   || {}
        const mlCheck = dcma.find((c: any) => c.check_id === 1)
        let riskFlags: string[] = []
        try { riskFlags = JSON.parse(ins.risk_flags || '[]') } catch {}

        const p: any = {
          id: s.id, source: 'upload',
          projectName: s.project_name || s.project_id || `#${s.id}`,
          projectId: s.project_id,
          dataDate: s.data_date, currency: s.currency || 'SAR',
          bac: Number(s.bac)||0, eac: Number(s.eac)||0,
          ac: Number(s.ac)||0, bcwp: Number(s.bcwp)||0,
          cpi: Number(s.cpi)||0, spi: Number(s.spi)||0,
          dcmaScore: Number(s.dcma_score)||0,
          dcmaFails: dcma.filter((c: any) => !c.pass_fail).length,
          delayDays: Number(s.delay_days)||0,
          negFloat: Number(fl.neg)||0, nearCrit: Number(fl.near)||0,
          missingLogicPct: mlCheck ? Number(mlCheck.pct_val) : 0,
          isBaseline: Boolean(s.is_baseline),
          evmNarrative: ins.evm_narrative || '',
          recommendation: ins.recommendation || '',
          riskFlags,
        }
        p.actions = buildActions(p) as any
        p.riskScore = riskScore(p) as any
        p.healthColor = (p.riskScore as any) >= 50 ? 'red' : (p.riskScore as any) >= 25 ? 'amber' : 'green' as any
        projects.push(p)
      })
    }

    // ── Live bridge projects (only if no specific snapshot) ──────────────
    if (!snapshotId) {
      let liveProjects: any[] = []
      if (effEps === null) {
        const liveData = await bridgeFetch('/api/projects?prefix=ZAP')
        liveProjects = liveData?.projects || []
      } else if (effEps.length > 0) {
        // Fetch exactly the selected/allowed EPS groups (not limited to ZAP prefix)
        try { liveProjects = (await getAllowedProjects(effEps)).projects as any[] } catch { liveProjects = [] }
      }

      for (const lp of liveProjects) {
        // Skip if already have this project uploaded
        const alreadyUploaded = projects.some(up =>
          up.projectId === lp.projectId || up.projectId === String(lp.projectId))
        if (alreadyUploaded) continue

        const p: any = {
          id: `live-${lp.projectId}`, source: 'live',
          projectName: lp.projectTitle || lp.projectName,
          projectId: lp.projectId,
          dataDate: lp.dataDate, currency: lp.currency || 'SAR',
          bac: Number(lp.bac)||0, eac: Number(lp.eac)||0,
          ac: Number(lp.ac)||0, bcwp: Number(lp.bcwp)||0,
          cpi: Number(lp.cpi)||0, spi: Number(lp.spi)||0,
          dcmaScore: 0, dcmaFails: 0,
          delayDays: Number(lp.delayDays)||0,
          negFloat: 0, nearCrit: 0, missingLogicPct: 0,
          isBaseline: false,
          evmNarrative: '',
          recommendation: '',
          riskFlags: [],
        }
        p.actions    = buildActions(p)
        p.riskScore  = riskScore(p)
        p.healthColor = p.riskScore >= 50 ? 'red' : p.riskScore >= 25 ? 'amber' : 'green'
        projects.push(p)
      }
    }

    if (projects.length === 0) return NextResponse.json({ empty: true })

    projects.sort((a, b) => b.riskScore - a.riskScore)

    // ── Portfolio aggregation ─────────────────────────────────────────────
    const live     = projects.filter(p => p.cpi > 0)
    const totalBAC  = projects.reduce((s, p) => s + p.bac,  0)
    const totalEAC  = projects.reduce((s, p) => s + p.eac,  0)
    const totalAC   = projects.reduce((s, p) => s + p.ac,   0)
    const totalBCWP = projects.reduce((s, p) => s + p.bcwp, 0)
    const totalBCWS = projects.reduce((s, p) => s + (p.bcws || 0), 0)
    const portCPI   = totalAC   > 0 ? totalBCWP / totalAC   : 0
    const portSPI   = totalBCWS > 0 ? totalBCWP / totalBCWS : 0
    const dcmaProjects = projects.filter(p => p.dcmaScore > 0)
    const avgDCMA   = dcmaProjects.length > 0
      ? dcmaProjects.reduce((s, p) => s + p.dcmaScore, 0) / dcmaProjects.length : 0
    const currency  = projects[0]?.currency || 'SAR'

    const criticalProjects = projects.filter(p => p.healthColor === 'red').length
    const atRiskProjects   = projects.filter(p => p.healthColor === 'amber').length
    const healthyProjects  = projects.filter(p => p.healthColor === 'green').length
    const totalNegFloat    = projects.reduce((s, p) => s + p.negFloat, 0)

    const allActions = projects
      .flatMap(p => (p.actions || []).map((a: any) => ({
        ...a, projectName: p.projectName, projectId: p.id, source: p.source
      })))
      .sort((a: any, b: any) => a.priority - b.priority)
      .slice(0, 25)

    const portHealth = portCPI >= 0.95 && (portSPI >= 0.95 || portSPI === 0) ? 'healthy'
      : portCPI >= 0.85 || portSPI >= 0.85 ? 'at risk' : 'critical'

    const brief = lang === 'ar'
      ? [
          `محفظة من ${projects.length} ${projects.length > 1 ? 'مشاريع' : 'مشروع'} (BAC ${fmtM(totalBAC, currency)}) تُتابَع بـ CPI ${portCPI > 0 ? portCPI.toFixed(3) : 'غير متاح'}${portSPI > 0 ? ` / SPI ${portSPI.toFixed(3)}` : ''}.`,
          criticalProjects > 0
            ? `${criticalProjects} ${criticalProjects > 1 ? 'مشاريع تستلزم' : 'مشروع يستلزم'} تدخلاً فورياً.`
            : atRiskProjects > 0
            ? `${atRiskProjects} ${atRiskProjects > 1 ? 'مشاريع في خطر' : 'مشروع في خطر'} وتستوجب متابعة دقيقة.`
            : 'جميع المشاريع تؤدي ضمن الحدود المقبولة.',
          avgDCMA > 0 ? `متوسط جودة الجدول الزمني DCMA للمحفظة ${avgDCMA.toFixed(0)}/100.${avgDCMA < 70 ? ' تحسين جودة الجداول الزمنية أولوية على مستوى المحفظة.' : ''}` : '',
          totalNegFloat > 0 ? `${totalNegFloat} ${totalNegFloat > 1 ? 'نشاطاً' : 'نشاط'} في المحفظة لديها فائض زمني سالب — يتطلب اهتماماً فورياً.` : '',
        ].filter(Boolean).join(' ')
      : [
          `Portfolio of ${projects.length} project${projects.length > 1 ? 's' : ''} (BAC ${fmtM(totalBAC, currency)}) is tracking at CPI ${portCPI > 0 ? portCPI.toFixed(3) : 'N/A'}${portSPI > 0 ? ` / SPI ${portSPI.toFixed(3)}` : ''}.`,
          criticalProjects > 0
            ? `${criticalProjects} project${criticalProjects > 1 ? 's require' : ' requires'} immediate intervention.`
            : atRiskProjects > 0
            ? `${atRiskProjects} project${atRiskProjects > 1 ? 's are' : ' is'} at risk and require close monitoring.`
            : 'All projects are performing within acceptable thresholds.',
          avgDCMA > 0 ? `Portfolio average DCMA schedule quality is ${avgDCMA.toFixed(0)}/100.${avgDCMA < 70 ? ' Schedule quality improvement is a portfolio-wide priority.' : ''}` : '',
          totalNegFloat > 0 ? `${totalNegFloat} activit${totalNegFloat > 1 ? 'ies' : 'y'} across the portfolio have negative float — immediate attention required.` : '',
        ].filter(Boolean).join(' ')

    const positives = projects
      .filter(p => !p.isBaseline && p.cpi >= 1.0 && (p.dcmaScore >= 70 || p.dcmaScore === 0))
      .map(p => ({ projectName: p.projectName, source: p.source,
        note: `CPI ${p.cpi.toFixed(3)}${p.dcmaScore > 0 ? ` · DCMA ${p.dcmaScore}/100` : ''}` }))

    return NextResponse.json({
      portfolio: {
        brief, portHealth, currency,
        totalBAC, totalEAC, totalAC, totalBCWP,
        portCPI, portSPI, avgDCMA,
        projectCount: projects.length,
        uploadCount: projects.filter(p => p.source === 'upload').length,
        liveCount: projects.filter(p => p.source === 'live').length,
        criticalProjects, atRiskProjects, healthyProjects, totalNegFloat,
        dataDate: projects[0]?.dataDate,
        bridgeConnected: projects.some(p => p.source === 'live'),
      },
      urgentActions: allActions,
      projects,
      positives,
    })

  } catch (err: unknown) {
    console.error('[Advisor API]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

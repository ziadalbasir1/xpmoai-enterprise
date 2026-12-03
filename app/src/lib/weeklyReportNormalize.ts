import type {
  KpiGauge,
  LookAheadActivity,
  PriorityAction,
  SCurvePoint,
  WeeklyReportResponse,
} from './weeklyReportTypes'

interface BridgeProject {
  id: number | string
  code?: string
  title?: string
}

interface BridgeActivity {
  taskId?: number | string
  taskCode?: string
  taskName?: string
  status?: string
  start?: string | null
  finish?: string | null
  dataDate?: string | null
  project?: string
  wbsCode?: string
  wbsName?: string
  totalFloatDays?: number
  disciplineCode?: string
  responsible?: string | null
  constraintType?: string | null
}

interface BridgeEvm {
  bac?: number
  bcwp?: number
  bcws?: number
  ac?: number
  eac?: number
  vac?: number
  sv?: number
  cv?: number
  spi?: number
  cpi?: number
  pctComplete?: number
  forecastFinish?: string | null
  currency?: string
  rc?: number
  activityCount?: number
  completeCount?: number
  activeCount?: number
  negativeFloatCount?: number
}

interface BridgeWeeklyReport {
  meta?: {
    projects?: BridgeProject[]
    dataDate?: string | null
    discipline?: string | null
    scurveScale?: number
    evBasis?: 'physical-percent'
  }
  evm?: BridgeEvm
  scurve?: Array<Partial<SCurvePoint>>
  scurveAsOf?: { date?: string | null; planned?: number; earned?: number; actual?: number }
  lookAhead?: BridgeActivity[]
  risks?: { negativeFloat?: BridgeActivity[] }
}

const number = (value: unknown): number => Number.isFinite(Number(value)) ? Number(value) : 0

function gauge(label: string, sublabel: string, value: number, display: string, status: KpiGauge['status']): KpiGauge {
  return { label, sublabel, value, min: 0, max: label === 'Progress' ? 100 : 2, display, status }
}

function weekBucket(start: string | null | undefined, dataDate: string, week: number): number {
  if (!start || !dataDate) return 0
  const offset = Math.floor((new Date(start).getTime() - new Date(dataDate).getTime()) / 86_400_000)
  return offset >= (week - 1) * 7 && offset < week * 7 ? 1 : 0
}

export function normalizeWeeklyReport(raw: BridgeWeeklyReport, requestedProjectIds: string[], discipline: string): WeeklyReportResponse {
  const evm = {
    bac: number(raw.evm?.bac),
    bcwp: number(raw.evm?.bcwp),
    bcws: number(raw.evm?.bcws),
    ac: number(raw.evm?.ac),
    eac: number(raw.evm?.eac),
    sv: number(raw.evm?.sv),
    cv: number(raw.evm?.cv),
    vac: number(raw.evm?.vac),
    spi: number(raw.evm?.spi),
    cpi: number(raw.evm?.cpi),
    pctComplete: number(raw.evm?.pctComplete),
    activityCount: number(raw.evm?.activityCount),
    completeCount: number(raw.evm?.completeCount),
    activeCount: number(raw.evm?.activeCount),
    negativeFloatCount: number(raw.evm?.negativeFloatCount),
  }
  const dataDate = raw.meta?.dataDate || ''
  const negativeFloat = raw.risks?.negativeFloat || []
  const extremeFloat = negativeFloat.filter(activity => number(activity.totalFloatDays) <= -1000)
  const scheduleWarnings = negativeFloat.filter(activity => number(activity.totalFloatDays) > -1000)
  const availability = {
    pv: evm.bcws > 0, ev: evm.bac > 0, ac: evm.ac > 0,
    spi: evm.bcws > 0, cpi: evm.ac > 0, eac: evm.bac > 0,
  }

  const actions: PriorityAction[] = []
  if (availability.spi && evm.spi < 0.95) actions.push({ priority: 1, description: 'Review the selected discipline activities driving earned value below planned value.', impact: 'Critical' })
  if (availability.cpi && evm.cpi < 0.95) actions.push({ priority: 2, description: 'Review resource actual costs and remaining-cost assumptions for the selected discipline.', impact: 'High' })
  if (scheduleWarnings.length > 0) actions.push({ priority: 3, description: 'Review negative-float activities as analytical schedule warnings and assign recovery owners.', impact: 'High' })

  const status = (value: number): KpiGauge['status'] => value >= 0.95 ? 'good' : value >= 0.85 ? 'warning' : 'critical'
  const kpis: Record<string, KpiGauge> = {
    SPI: gauge('SPI', 'Schedule Performance Index', evm.spi, availability.spi ? evm.spi.toFixed(2) : 'N/A', availability.spi ? status(evm.spi) : 'warning'),
    CPI: gauge('CPI', 'Cost Performance Index', evm.cpi, availability.cpi ? evm.cpi.toFixed(2) : 'N/A', availability.cpi ? status(evm.cpi) : 'warning'),
    Progress: gauge('Progress', 'Earned Value / BAC', evm.pctComplete, `${evm.pctComplete.toFixed(1)}%`, status(evm.pctComplete / 100)),
  }

  const lookAhead: LookAheadActivity[] = (raw.lookAhead || []).map(activity => ({
    wbs: activity.wbsCode || activity.wbsName || '',
    activityId: activity.taskCode || String(activity.taskId || ''),
    description: activity.taskName || '',
    uom: '',
    plannedQty: 0,
    week1: weekBucket(activity.start, dataDate, 1),
    week2: weekBucket(activity.start, dataDate, 2),
    week3: weekBucket(activity.start, dataDate, 3),
    week4: weekBucket(activity.start, dataDate, 4),
    responsible: activity.responsible || '',
    status: activity.totalFloatDays !== undefined && activity.totalFloatDays < 0
      ? 'At Risk'
      : activity.status === 'TK_Active' ? 'In Progress' : activity.status === 'TK_Complete' ? 'Complete' : 'Planned',
    discipline: activity.disciplineCode,
    float: activity.totalFloatDays === undefined ? undefined : activity.totalFloatDays * 8,
    project: activity.project || '',
    start: activity.start || null,
    finish: activity.finish || null,
    dataDate: activity.dataDate || null,
    constraintType: activity.constraintType || null,
  }))

  const projects = raw.meta?.projects || []
  return {
    risk: { level: 'LOW', activeCount: 0, criticalCount: 0, critical: [] },
    forecast: {
      p6Finish: raw.evm?.forecastFinish || null,
      currentTrend: null,
      recoveryFinish: null,
      confidence: availability.spi && availability.cpi ? Math.round(Math.max(0, Math.min(100, Math.min(evm.spi, evm.cpi) * 100))) : 0,
      daysSlip: 0,
      recoveryDays: 0,
      recoveryTeams: 0,
    },
    actions,
    meta: {
      dataDate,
      projectIds: projects.length ? projects.map(project => project.id) : requestedProjectIds,
      projects: projects.map(project => ({
        projectId: project.id,
        projectName: project.title || project.code || String(project.id),
        epsId: null,
      })),
      discipline: raw.meta?.discipline || discipline || undefined,
      isFiltered: Boolean(discipline || requestedProjectIds.length),
      reportingPeriod: dataDate ? `Week ending ${dataDate}` : 'P6 data date unavailable',
      currency: raw.evm?.currency || 'SAR',
      confidenceLevel: evm.spi >= 0.95 && evm.cpi >= 0.95 ? 'High' : evm.spi >= 0.85 && evm.cpi >= 0.85 ? 'Medium' : 'Low',
      scurveScale: raw.meta?.scurveScale || 1,
      evBasis: raw.meta?.evBasis || 'physical-percent',
      costBasis: 'resource-loaded-only',
      lastRefresh: new Date().toISOString(),
    },
    evm,
    scurve: (raw.scurve || []).map(point => {
      const period = String(point.period || point.month || '')
      const future = Boolean(dataDate && /^\d{4}-\d{2}/.test(period) && period.slice(0, 7) > dataDate.slice(0, 7))
      return {
        month: String(point.month || point.period || ''),
        period,
        plannedCum: number(point.plannedCum),
        earnedCum: future || point.earnedCum === null ? null : number(point.earnedCum),
        actualCum: future || point.actualCum === null ? null : number(point.actualCum),
      }
    }),
    scurveAsOf: raw.scurveAsOf ? {
      date: raw.scurveAsOf.date || null,
      planned: number(raw.scurveAsOf.planned),
      earned: number(raw.scurveAsOf.earned),
      actual: number(raw.scurveAsOf.actual),
    } : undefined,
    kpis,
    lookAhead,
    traceability: {
      source: 'live',
      p6DataDate: dataDate,
      formulaDefinitions: {
        SPI: 'BCWP / BCWS', CPI: 'BCWP / AC', SV: 'BCWP - BCWS', CV: 'BCWP - AC', EAC: 'AC + remaining cost',
      },
      p6Tables: ['PROJECT', 'PROJWBS', 'TASK', 'TASKRSRC', 'TASKACTV', 'ACTVTYPE', 'ACTVCODE'],
      p6Fields: {
        PROJECT: ['proj_id', 'last_recalc_date'],
        TASK: ['phys_complete_pct', 'target_start_date', 'target_end_date'],
        TASKRSRC: ['target_cost', 'act_reg_cost', 'act_ot_cost', 'remain_cost'],
      },
    },
    source: 'live',
    filtered: Boolean(discipline || requestedProjectIds.length),
    metricAvailability: availability,
    analyticalWarnings: scheduleWarnings.map(activity => ({
      activityId: activity.taskCode || String(activity.taskId || ''),
      description: activity.taskName || 'Negative-float activity',
      totalFloatDays: number(activity.totalFloatDays),
    })),
    dataQualityExceptions: extremeFloat.map(activity => ({
      activityId: activity.taskCode || String(activity.taskId || ''),
      project: activity.project || '',
      totalFloatDays: number(activity.totalFloatDays),
      reason: 'Extreme negative-float data-quality exception requiring schedule review',
    })),
    warnings: [
      'Cost metrics include TASKRSRC resource-loaded costs only; this P6 schema exposes no TASK expense-cost fields.',
      ...(scheduleWarnings.length ? ['Negative float is an analytical schedule warning, not a registered P6 risk.'] : []),
      ...(extremeFloat.length ? ['Extreme negative float is treated as a schedule-age or data-quality exception, not a registered risk.'] : []),
    ],
  }
}

/**
 * XPMO AI — Weekly Progress Report Type Definitions
 * Comprehensive types for the live P6 weekly report data structure
 */

// ── EVM KPIs ──────────────────────────────────────────────────────────────
export interface EVMKpis {
  bac: number           // Budget at Completion
  bcwp: number          // Budgeted Cost of Work Performed (Earned Value)
  bcws: number          // Budgeted Cost of Work Scheduled (Planned Value)
  ac: number            // Actual Cost
  eac: number           // Estimate at Completion
  sv: number            // Schedule Variance (BCWP - BCWS)
  cv: number            // Cost Variance (BCWP - AC)
  vac: number           // Variance at Completion (BAC - EAC)
  spi: number           // Schedule Performance Index (BCWP / BCWS)
  cpi: number           // Cost Performance Index (BCWP / AC)
  pctComplete: number   // Percent Complete (BCWP / BAC * 100)
  activityCount: number
  completeCount: number
  activeCount: number
  negativeFloatCount: number
}

// ── S-Curve Point ─────────────────────────────────────────────────────────
export interface SCurvePoint {
  month: string         // e.g. "Jul '26"
  period: string        // e.g. "2026-07-01"
  plannedCum: number    // Cumulative Planned Value (thousands)
  earnedCum: number | null // Cumulative Earned Value; null after the P6 data date
  actualCum: number | null // Cumulative Actual Cost; null after the P6 data date
}

// ── Risk ───────────────────────────────────────────────────────────────────
export interface Risk {
  id?: string
  description: string
  probability: number           // 0-1
  impact: number                // 0-1
  severity: 'High' | 'Medium' | 'Low'
  category?: string             // 'Schedule', 'Cost', 'Resource', etc.
  mitigation?: string
  owner?: string
}

export interface RiskSummary {
  level: 'HIGH' | 'MEDIUM' | 'LOW'
  activeCount: number
  criticalCount: number
  critical: Risk[]
  exposure?: string             // e.g. "Schedule & Cost"
}

// ── Forecast ──────────────────────────────────────────────────────────────
export interface Forecast {
  p6Finish: string | null       // Scheduled finish from P6 (ISO date)
  currentTrend: string | null   // Projected finish at current rate
  recoveryFinish: string | null // Projected finish with recovery scenario
  confidence: number            // 0-100 (%)
  daysSlip: number              // Days behind schedule
  recoveryDays: number          // Days recovery would save
  recoveryTeams: number         // Additional teams needed
}

// ── Priority Action ───────────────────────────────────────────────────────
export interface PriorityAction {
  priority: number
  description: string
  impact: 'Critical' | 'High' | 'Medium' | 'Recovery'
  owner?: string
  dueDate?: string
  status?: 'Open' | 'In Progress' | 'Complete'
}

// ── Look-Ahead Activity ────────────────────────────────────────────────────
export interface LookAheadActivity {
  wbs: string
  activityId: string            // task_code from P6
  description: string           // task_name from P6
  uom: string                   // Unit of Measure (m³, MT, etc.)
  plannedQty: number            // Total planned quantity
  week1: number                 // Qty for week +1
  week2: number                 // Qty for week +2
  week3: number                 // Qty for week +3
  week4: number                 // Qty for week +4
  responsible: string           // Team or resource name
  status: 'Planned' | 'In Progress' | 'Complete' | 'At Risk'
  discipline?: string           // If filtered by discipline
  float?: number                // Total float (hours)
  project?: string
  start?: string | null
  finish?: string | null
  dataDate?: string | null
  constraintType?: string | null
}

// ── Discipline Insights ────────────────────────────────────────────────────
export interface DisciplineInsights {
  discipline: string
  status: 'On Track' | 'Behind' | 'At Risk' | 'Ahead'
  trend: 'Improving' | 'Stable' | 'Declining'
  critical: number              // Count of critical activities (0 float)
  nearCritical: number          // Count within 5 days of critical
  mainDriver: string            // e.g. "Design approvals and vendor interfaces"
  recommendedAction: string
  confidence?: number           // 0-100
}

// ── Forecast Trend ────────────────────────────────────────────────────────
export interface ForecastTrendPoint {
  week: string                  // e.g. "W-7", "W+1"
  p6: number                    // P6 forecast progress (%)
  trend: number                 // Current trend if rate continues (%)
  recovery: number              // With recovery scenario (%)
}

// ── Resource Forecast ─────────────────────────────────────────────────────
export interface ResourceForecast {
  discipline: string
  week1: number                 // Expected team size week +1
  week2: number                 // Expected team size week +2
  week3: number                 // Expected team size week +3
  week4: number                 // Expected team size week +4
  peakDemand: number
  baselineSize: number
}

// ── KPI Gauge ─────────────────────────────────────────────────────────────
export interface KpiGauge {
  label: string                 // e.g. "SPI", "CPI"
  sublabel: string              // e.g. "Schedule Performance Index"
  value: number
  min: number
  max: number
  display: string               // Formatted for display (e.g. "0.75")
  status: 'good' | 'warning' | 'critical'
  color?: string
}

// ── Meta Information ───────────────────────────────────────────────────────
export interface WeeklyReportMeta {
  dataDate: string              // ISO date of the report cutoff
  projectIds: (number | string)[]
  projects: Array<{
    projectId: number | string
    projectName: string
    epsId: number | string | null
  }>
  discipline?: string           // If filtered
  disciplines?: string[]
  phases?: string[]
  year?: string
  years?: string[]
  isFiltered: boolean           // True if any filtering applied
  reportingPeriod: string       // e.g. "Week ending 11 Jul 2026"
  currency: string              // e.g. "SAR"
  confidenceLevel: 'High' | 'Medium' | 'Low'
  scurveScale?: number            // 1 means full currency units
  evBasis?: 'physical-percent'    // TASK.phys_complete_pct weighted by BAC
  lastRefresh?: string
  costBasis?: 'resource-loaded-only'
}

// ── Traceability ───────────────────────────────────────────────────────────
export interface Traceability {
  source: 'live' | 'snapshot'
  snapshotId?: number
  p6DataDate?: string           // When P6 was last recalculated
  formulaDefinitions: Record<string, string>
  p6Tables: string[]            // Tables queried (PROJECT, TASK, TASKRSRC, etc.)
  p6Fields: Record<string, string[]>
}

// ── Main Weekly Report Response ────────────────────────────────────────────
export interface WeeklyReportResponse {
  // Executive Decision Summary
  risk: RiskSummary
  forecast: Forecast
  actions: PriorityAction[]

  // Performance Evidence
  meta: WeeklyReportMeta
  evm: EVMKpis
  scurve: SCurvePoint[]
  scurveAsOf?: {
    date: string | null
    planned: number
    earned: number
    actual: number
  }
  kpis: Record<string, KpiGauge>              // SPI, CPI, SV, CV, EAC, TCPI

  // Insights & Planning
  lookAhead: LookAheadActivity[]
  disciplineInsights?: DisciplineInsights
  forecastTrends?: ForecastTrendPoint[]
  resources?: ResourceForecast[]

  // Traceability
  traceability: Traceability

  // Error Handling
  source: 'live' | 'snapshot'
  filtered: boolean
  error?: string
  warnings?: string[]
  metricAvailability: {
    pv: boolean
    ev: boolean
    ac: boolean
    spi: boolean
    cpi: boolean
    eac: boolean
  }
  analyticalWarnings?: Array<{ activityId: string; description: string; totalFloatDays: number }>
  dataQualityExceptions?: Array<{ activityId: string; project?: string; totalFloatDays: number; reason: string }>
  comparisons?: Array<{ discipline: string; evm: EVMKpis; scurve: SCurvePoint[] }>
}

// ── Request Parameters ─────────────────────────────────────────────────────
export interface WeeklyReportRequest {
  projectIds?: string           // Comma-separated or "all"
  discipline?: string           // Activity code filter
  snapshotId?: string           // Use snapshot instead of live
  dataDate?: string             // ISO date (defaults to today)
  eps?: string                  // EPS id filter
}

/**
 * XPMO AI — DCMA + Insights computation from stored activity data
 * Works from snapshot_activities rows or bridge activity objects.
 * Checks 2/3/4 (leads, lags, non-FS) require TASKPRED data;
 * if not supplied they pass by default (noted in description).
 */

export interface StoredActivity {
  status:          string        // TK_Complete | TK_Active | TK_NotStart
  type?:           string        // TT_Task | TT_Mile | TT_WBS etc.
  phys_pct?:       number
  total_float_hrs: number
  planned_start?:  string | null
  planned_finish?: string | null
  actual_start?:   string | null
  actual_finish?:  string | null
  planned_duration?: number
  constraint_type?:  string | null
  has_predecessor?:  number | boolean
  has_successor?:    number | boolean
  bac?:  number
  bcwp?: number
  bcws?: number
  ac?:   number
}

export interface EVMForInsights {
  bac:          number
  bcwp:         number
  bcws:         number
  ac:           number
  eac:          number
  spi:          number
  cpi:          number
  isBaseline:   boolean
  hasCosts:     boolean
  hasActuals:   boolean
  hasResources: boolean
  costPattern:  string
  currency:     string
  delayDays:    number
  plannedStart:    string | null
  scheduledFinish: string | null
  mustFinishDate:  string | null
  dataDate:        string | null
}

export interface DCMACheck {
  id:          number
  name:        string
  count:       number
  total:       number
  pct:         number
  threshold:   number
  pass:        boolean
  description: string
}

export interface DCMAResult {
  checks:  DCMACheck[]
  score:   number
  passes:  number
  fails:   number
  cpli:    number
}

// Hard constraint types in P6 (not "As Late As Possible" / "Mandatory Start")
const SOFT_CONSTRAINTS = new Set([
  '', 'CS_ALAP', 'CS_MSO', 'CS_MSOB',  // As Late As Possible, Mandatory Start/Finish
])
const ACTIVITY_TYPES = new Set(['TT_Task', 'TT_Rsrc', ''])  // exclude milestones, WBS, BOT/EOT

function isTask(a: StoredActivity) {
  return !a.type || ACTIVITY_TYPES.has(a.type)
}
function isMilestone(a: StoredActivity) {
  return a.type === 'TT_Mile'
}

export function computeDCMAFromActivities(
  acts: StoredActivity[],
  evm: EVMForInsights,
  hasPredData = false  // true if has_predecessor/has_successor are reliable
): DCMAResult {
  const tasks = acts.filter(a => isTask(a))
  const total = tasks.length
  if (total === 0) {
    return { checks: [], score: 0, passes: 0, fails: 0, cpli: 0 }
  }

  const dataDate = evm.dataDate ? new Date(evm.dataDate) : new Date()

  // 1. Missing Logic (open ends) — tasks with no pred OR no succ
  const missingLogic = hasPredData
    ? tasks.filter(a => !a.has_predecessor || !a.has_successor).length
    : 0

  // 2. Leads (negative lags) — requires TASKPRED; default pass
  const leads = 0

  // 3. Lags > 0 — requires TASKPRED; default pass
  const lags = 0

  // 4. Non-FS relationships — requires TASKPRED; default pass
  const nonFS = 0

  // 5. Hard constraints
  const hardConstraints = tasks.filter(a =>
    a.constraint_type && !SOFT_CONSTRAINTS.has(a.constraint_type)
  ).length

  // 6. High float > 44 working days (352 hrs)
  const highFloat = tasks.filter(a =>
    a.status !== 'TK_Complete' && a.total_float_hrs > 352
  ).length

  // 7. Negative float
  const negFloat = tasks.filter(a =>
    a.status !== 'TK_Complete' && a.total_float_hrs < 0
  ).length

  // 8. High duration > 44 working days
  const highDuration = tasks.filter(a =>
    (a.planned_duration ?? 0) > 352 && a.status !== 'TK_Complete'
  ).length

  // 9. Invalid dates — not started tasks missing planned dates
  const invalidDates = tasks.filter(a =>
    a.status === 'TK_NotStart' && (!a.planned_start || !a.planned_finish)
  ).length

  // 10. No resources — tasks with BAC = 0 (schedule-only)
  const noResources = tasks.filter(a => !a.bac || a.bac === 0).length

  // 11. Missed activities — in-progress with no actual start, or complete with no actual finish
  const missed = tasks.filter(a =>
    (a.status === 'TK_Active'    && !a.actual_start) ||
    (a.status === 'TK_Complete'  && !a.actual_finish)
  ).length

  // 12. Critical path (total_float = 0) — healthy range 10–15%
  const critical = tasks.filter(a =>
    a.status !== 'TK_Complete' && a.total_float_hrs === 0
  ).length
  const critPct  = total > 0 ? (critical / total) * 100 : 0
  const critPass = critPct >= 5 && critPct <= 25  // practical range

  // 13. CPLI = SPI * CPI (≥ 0.95 to pass)
  const cpli = (evm.spi ?? 1) * (evm.cpi ?? 1)

  // 14. Baseline exists
  const baselineExists = evm.isBaseline

  const pct = (n: number) => total > 0 ? parseFloat(((n / total) * 100).toFixed(1)) : 0

  const checks: DCMACheck[] = [
    { id: 1,  name: 'Missing Logic',      count: missingLogic,    total, pct: pct(missingLogic),    threshold: 5,   pass: pct(missingLogic) < 5,        description: hasPredData ? `${missingLogic} activities have no predecessor or successor` : 'Logic check requires predecessor data (not stored for this snapshot)' },
    { id: 2,  name: 'Leads',             count: leads,           total, pct: 0,                    threshold: 5,   pass: true,                          description: 'Negative lag check requires TASKPRED data — assumed pass' },
    { id: 3,  name: 'Lags',              count: lags,            total, pct: 0,                    threshold: 5,   pass: true,                          description: 'Lag check requires TASKPRED data — assumed pass' },
    { id: 4,  name: 'Non-FS Ties',       count: nonFS,           total, pct: 0,                    threshold: 5,   pass: true,                          description: 'Relationship type check requires TASKPRED data — assumed pass' },
    { id: 5,  name: 'Hard Constraints',  count: hardConstraints, total, pct: pct(hardConstraints), threshold: 5,   pass: pct(hardConstraints) < 5,      description: `${hardConstraints} activities have hard constraints applied` },
    { id: 6,  name: 'High Float (>44d)', count: highFloat,       total, pct: pct(highFloat),       threshold: 5,   pass: pct(highFloat) < 5,            description: `${highFloat} incomplete activities have float exceeding 44 working days` },
    { id: 7,  name: 'Negative Float',    count: negFloat,        total, pct: pct(negFloat),        threshold: 0,   pass: negFloat === 0,                description: `${negFloat} activities have negative float — schedule already behind constraint dates` },
    { id: 8,  name: 'High Duration (>44d)', count: highDuration, total, pct: pct(highDuration),    threshold: 5,   pass: pct(highDuration) < 5,         description: `${highDuration} activities exceed 44 working day duration` },
    { id: 9,  name: 'Invalid Dates',     count: invalidDates,    total, pct: pct(invalidDates),    threshold: 0,   pass: invalidDates === 0,            description: `${invalidDates} not-started activities missing planned start or finish` },
    { id: 10, name: 'No Resources',      count: noResources,     total, pct: pct(noResources),     threshold: 10,  pass: pct(noResources) < 10,         description: `${noResources} tasks have no resource (BAC = 0)` },
    { id: 11, name: 'Missed Activities', count: missed,          total, pct: pct(missed),          threshold: 0,   pass: missed === 0,                  description: `${missed} activities have status/date inconsistencies` },
    { id: 12, name: 'Critical Path %',   count: critical,        total, pct: critPct,              threshold: 15,  pass: critPass,                      description: `${critPct.toFixed(1)}% critical activities (healthy: 5–25%)` },
    { id: 13, name: 'CPLI ≥ 0.95',      count: Math.round(cpli * 1000), total: 1000, pct: cpli * 100, threshold: 95, pass: cpli >= 0.95,             description: `CPLI = SPI × CPI = ${(evm.spi ?? 1).toFixed(3)} × ${(evm.cpi ?? 1).toFixed(3)} = ${cpli.toFixed(3)}` },
    { id: 14, name: 'Baseline Exists',   count: baselineExists ? 1 : 0, total: 1, pct: baselineExists ? 100 : 0, threshold: 100, pass: baselineExists, description: baselineExists ? 'Baseline schedule confirmed' : 'No baseline schedule found — cannot measure progress' },
  ]

  const passes = checks.filter(c => c.pass).length
  const fails  = checks.filter(c => !c.pass).length
  const score  = Math.round((passes / 14) * 100)

  return { checks, score, passes, fails, cpli }
}

export function computeInsightsFromStored(
  evm: EVMForInsights,
  dcma: DCMAResult,
  acts: StoredActivity[],
  lang = 'en'
): Record<string, any> {
  const tasks    = acts.filter(a => isTask(a))
  const active   = tasks.filter(a => a.status === 'TK_Active')
  const complete = tasks.filter(a => a.status === 'TK_Complete')
  const delayDays = evm.delayDays ?? 0

  // File type classification
  let fileType = 'early_stage'
  if (evm.isBaseline) fileType = 'baseline'
  else if (evm.hasActuals && evm.hasCosts && evm.bcwp > 0) fileType = 'live'

  // EVM narrative
  let evmNarrative = ''
  if (lang === 'ar') {
    if (evm.isBaseline) {
      evmNarrative = `جدول زمني خط أساسي. BAC: ${evm.currency} ${(evm.bac / 1e6).toFixed(2)}M. ${tasks.length} نشاط. تقييم DCMA: ${dcma.score}/100.`
    } else if (evm.bac > 0 && evm.bcwp > 0) {
      const pct = evm.bac > 0 ? ((evm.bcwp / evm.bac) * 100).toFixed(1) : '0'
      evmNarrative = `المشروع مكتمل بنسبة ${pct}% بالقيمة (BCWP/BAC). SPI ${evm.spi.toFixed(3)} — ${evm.spi >= 1 ? 'في الموعد أو متقدم' : 'متأخر عن الجدول'}. CPI ${evm.cpi.toFixed(3)} — ${evm.cpi >= 1 ? 'ضمن الميزانية' : 'تجاوز التكلفة'}. EAC ${evm.currency} ${(evm.eac / 1e6).toFixed(2)}M مقابل BAC ${evm.currency} ${(evm.bac / 1e6).toFixed(2)}M.`
    } else {
      evmNarrative = `تم تحميل الجدول الزمني. ${tasks.length} نشاط (${complete.length} مكتمل، ${active.length} قيد التنفيذ). لا توجد بيانات EVM.`
    }
  } else {
    if (evm.isBaseline) {
      evmNarrative = `Baseline schedule. BAC: ${evm.currency} ${(evm.bac / 1e6).toFixed(2)}M. ${tasks.length} activities. DCMA score: ${dcma.score}/100.`
    } else if (evm.bac > 0 && evm.bcwp > 0) {
      const pct = evm.bac > 0 ? ((evm.bcwp / evm.bac) * 100).toFixed(1) : '0'
      evmNarrative = `Project is ${pct}% complete by value (BCWP/BAC). SPI ${evm.spi.toFixed(3)} — ${evm.spi >= 1 ? 'on or ahead of schedule' : 'behind schedule'}. CPI ${evm.cpi.toFixed(3)} — ${evm.cpi >= 1 ? 'under budget' : 'cost overrun'}. EAC ${evm.currency} ${(evm.eac / 1e6).toFixed(2)}M vs BAC ${evm.currency} ${(evm.bac / 1e6).toFixed(2)}M.`
    } else {
      evmNarrative = `Schedule loaded. ${tasks.length} activities (${complete.length} complete, ${active.length} in progress). No EVM data available.`
    }
  }

  // Risk flags
  const riskFlags: string[] = []
  const negFloat = tasks.filter(a => a.status !== 'TK_Complete' && a.total_float_hrs < 0)
  const critPct = tasks.length > 0
    ? tasks.filter(a => a.status !== 'TK_Complete' && a.total_float_hrs === 0).length / tasks.length * 100
    : 0
  if (lang === 'ar') {
    if (delayDays > 0 && evm.mustFinishDate)
      riskFlags.push(`الجدول متأخر ${delayDays} يوماً عن تاريخ الانتهاء الإلزامي — خطر مخالفة تعاقدية.`)
    if (critPct > 15)
      riskFlags.push(`${critPct.toFixed(0)}% من الأنشطة حرجة — أي تأخير ينعكس على إتمام المشروع.`)
    if (negFloat.length > 0)
      riskFlags.push(`${negFloat.length} نشاطاً لديها فائض زمني سالب — الجدول متأخر بالفعل عن تواريخ القيود.`)
    if (!evm.isBaseline && evm.spi < 0.85 && evm.spi > 0)
      riskFlags.push(`SPI ${evm.spi.toFixed(3)} — أداء جدول زمني ضعيف جداً. يستلزم خطة تعافٍ.`)
    if (!evm.isBaseline && evm.cpi < 0.85 && evm.cpi > 0)
      riskFlags.push(`CPI ${evm.cpi.toFixed(3)} — تجاوز في التكلفة. راجع حسب WBS.`)
  } else {
    if (delayDays > 0 && evm.mustFinishDate)
      riskFlags.push(`Schedule is ${delayDays} days beyond Must Finish Date — contractual breach risk.`)
    if (critPct > 15)
      riskFlags.push(`${critPct.toFixed(0)}% of activities are critical — any slip cascades to project finish.`)
    if (negFloat.length > 0)
      riskFlags.push(`${negFloat.length} activities have negative float — schedule is already behind constraint dates.`)
    if (!evm.isBaseline && evm.spi < 0.85 && evm.spi > 0)
      riskFlags.push(`SPI ${evm.spi.toFixed(3)} — serious schedule underperformance. Recovery plan required.`)
    if (!evm.isBaseline && evm.cpi < 0.85 && evm.cpi > 0)
      riskFlags.push(`CPI ${evm.cpi.toFixed(3)} — cost overrun detected. Investigate by WBS section.`)
  }

  // Quality flags
  const qualityFlags: string[] = []
  const missingLogic = dcma.checks.find(c => c.id === 1)
  const hardConst = dcma.checks.find(c => c.id === 5)
  const highDur = dcma.checks.find(c => c.id === 8)
  if (lang === 'ar') {
    if (missingLogic && missingLogic.pct > 5)
      qualityFlags.push(`${missingLogic.count} نشاطاً (${missingLogic.pct}%) بدون منطق ربط — النهايات المفتوحة تشوّه الفائض الزمني.`)
    if (hardConst && hardConst.pct > 5)
      qualityFlags.push(`${hardConst.count} قيود صارمة مطبّقة — قد تخلق فائضاً زمنياً اصطناعياً.`)
    if (highDur && highDur.pct > 5)
      qualityFlags.push(`${highDur.count} نشاطاً تتجاوز 44 يوم عمل — يُنصح بتجزئتها لتحسين السيطرة.`)
    if (evm.costPattern === 'placeholder')
      qualityFlags.push('معدلات التكلفة تبدو $1.00/وحدة — BAC يمثّل ساعات العمل لا العملة الفعلية.')
    if (!evm.hasResources)
      qualityFlags.push('لا توجد موارد محمّلة — ملف جدول زمني فقط. تحليل التكلفة و EVM غير ممكن.')
  } else {
    if (missingLogic && missingLogic.pct > 5)
      qualityFlags.push(`${missingLogic.count} activities (${missingLogic.pct}%) have missing logic — open ends distort float.`)
    if (hardConst && hardConst.pct > 5)
      qualityFlags.push(`${hardConst.count} hard constraints applied — can create artificial float.`)
    if (highDur && highDur.pct > 5)
      qualityFlags.push(`${highDur.count} activities exceed 44 working days — consider decomposing.`)
    if (evm.costPattern === 'placeholder')
      qualityFlags.push('Cost rates appear to be $1.00/unit — BAC represents labour hours, not currency.')
    if (!evm.hasResources)
      qualityFlags.push('No resources loaded — schedule-only file. Cost and EVM analysis not possible.')
  }

  // Critical chain
  const nearCritical = tasks
    .filter(a => a.status !== 'TK_Complete' && a.total_float_hrs >= 0 && a.total_float_hrs <= 40)
    .sort((a, b) => a.total_float_hrs - b.total_float_hrs)
    .slice(0, 3) as any[]
  const criticalChain = nearCritical.length > 0
    ? lang === 'ar'
      ? `${nearCritical.length} نشاطاً شبه حرج بفائض زمني ≤5 أيام`
      : `${nearCritical.length} near-critical activities with ≤5 days float`
    : lang === 'ar'
      ? 'لا توجد أنشطة شبه حرجة.'
      : 'No near-critical activities identified.'

  // Recommendation
  let recommendation = ''
  if (lang === 'ar') {
    if (evm.isBaseline) {
      recommendation = `الخط الأساسي جاهز لتتبع التقدم. ${dcma.score < 70 ? `معالجة ${dcma.fails} إخفاقاً في DCMA قبل اعتماده خطاً للسيطرة.` : 'جودة DCMA مقبولة.'}`
    } else if (riskFlags.length === 0) {
      recommendation = 'المشروع يؤدي ضمن الحدود المقبولة. تابع المسار الحرج وحافظ على تحديثات أسبوعية.'
    } else {
      recommendation = `يلزم تدخل فوري على ${riskFlags.length} ${riskFlags.length > 1 ? 'إشارات خطر' : 'إشارة خطر'}. ` +
        (negFloat.length > 0 ? `الأولوية: معالجة الفائض الزمني السالب في ${negFloat.length} نشاطاً. ` : '') +
        (!evm.isBaseline && evm.spi < 0.85 ? 'ضع خطة تعافٍ للجدول الزمني تستهدف SPI ≥ 0.90. ' : '')
    }
  } else {
    if (evm.isBaseline) {
      recommendation = `Baseline ready for progress tracking. ${dcma.score < 70 ? `Address ${dcma.fails} DCMA failures before using as control baseline.` : 'DCMA quality acceptable.'}`
    } else if (riskFlags.length === 0) {
      recommendation = 'Project is performing within acceptable thresholds. Continue monitoring critical path and maintain weekly progress updates.'
    } else {
      recommendation = `Immediate action required on ${riskFlags.length} risk flag${riskFlags.length > 1 ? 's' : ''}. ` +
        (negFloat.length > 0 ? `Priority: resolve negative float on ${negFloat.length} activities. ` : '') +
        (!evm.isBaseline && evm.spi < 0.85 ? 'Develop schedule recovery plan targeting SPI ≥ 0.90. ' : '')
    }
  }

  return {
    fileType,
    hasActuals:   evm.hasActuals,
    hasCosts:     evm.hasCosts,
    hasResources: evm.hasResources,
    costPattern:  evm.costPattern,
    delayDays,
    delayStatus:  delayDays > 30 ? 'delayed' : delayDays > 0 ? 'at-risk' : 'on-time',
    evmNarrative,
    criticalChain,
    riskFlags,
    qualityFlags,
    recommendation,
  }
}

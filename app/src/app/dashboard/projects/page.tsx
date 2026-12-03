'use client'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from '@/lib/i18n'
import EpsSelector from '@/components/EpsSelector'
import PhaseClassificationReport from '@/components/phase/PhaseClassificationReport'
import {SCURVE_AXIS_TICK,SCURVE_THEME} from '@/components/charts/scurveTheme'
import {normalizeProjectPopulation} from '@/lib/projectPopulation'
import { AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts'

interface ProjectData {
  snapshot: any
  kpis: any
  wbsBreakdown: any[]
  scurve: any[]
  dcma: any
  insights: any
  activities: any[]
}

function fmt(n: number, currency = 'USD'): string {
  if (!n || isNaN(n)) return `${currency} 0`
  if (n >= 1_000_000_000) return `${currency} ${(n/1e9).toFixed(2)}B`
  if (n >= 1_000_000)     return `${currency} ${(n/1e6).toFixed(1)}M`
  if (n >= 1_000)         return `${currency} ${(n/1e3).toFixed(0)}K`
  return `${currency} ${n.toLocaleString()}`
}

function ragColor(val: number): string {
  if (val >= 1.0) return '#2d5a27'
  if (val >= 0.85) return '#237B8B'
  return '#8b1a1a'
}

function ProjectsPageInner() {
  const router        = useRouter()
  const searchParams  = useSearchParams()
  const snapshotId    = searchParams.get('snapshot')
  const isLive        = searchParams.get('live') === '1'
  const liveProjectId = searchParams.get('projectId')
  const [data, setData]     = useState<ProjectData | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab]     = useState<'overview'|'dcma'|'activities'|'insights'|'actions'>(
    searchParams.get('tab') === 'actions' ? 'actions' : 'overview'
  )
  const [recalculating, setRecalculating] = useState(false)
  const [recalcMsg, setRecalcMsg]         = useState<string | null>(null)
  const [actionMsg, setActionMsg]           = useState<string | null>(null)
  const [rejectReason, setRejectReason]     = useState('')
  const [showRejectBox, setShowRejectBox]   = useState(false)
  const [phaseReport, setPhaseReport] = useState<any>(null)
  const [phaseReportOpen, setPhaseReportOpen] = useState(false)
  const [phaseReportLoading, setPhaseReportLoading] = useState(false)
  const [phaseReportError, setPhaseReportError] = useState('')
  const [codeApprovalMsg, setCodeApprovalMsg] = useState('')
  const [codeApproving, setCodeApproving] = useState(false)
  const [reviewUploadMsg, setReviewUploadMsg] = useState('')
  const [reviewUploading, setReviewUploading] = useState(false)
  const [reanalyzingCodes, setReanalyzingCodes] = useState(false)
  const { t, lang } = useTranslation()

  // EPS / source picker (choose live or uploaded, then a project)
  const [dataSource, setDataSource]   = useState<'live' | 'upload'>(isLive ? 'live' : 'upload')
  const [shownEps, setShownEps]       = useState<Set<string>>(new Set())
  const [shownGroups, setShownGroups] = useState<Set<string>>(new Set())
  const [projectList, setProjectList] = useState<{ key: string; label: string }[]>([])
  const [listLoading, setListLoading] = useState(false)
  const selectedKey = isLive ? (liveProjectId || '') : (snapshotId || '')

  useEffect(()=>{
    const listener=(event:Event)=>{
      const source=(event as CustomEvent<'live'|'upload'>).detail
      if(source!=='live'&&source!=='upload')return
      setDataSource(source)
      setShownEps(new Set());setShownGroups(new Set());setProjectList([]);setData(null)
      router.replace(source==='live'?'/dashboard/projects?live=1':'/dashboard/projects')
    }
    window.addEventListener('xpmo-data-source-change',listener)
    return()=>window.removeEventListener('xpmo-data-source-change',listener)
  },[router])

  useEffect(() => {
    let cancelled = false
    const groups = dataSource === 'live' ? shownEps : shownGroups
    if (groups.size === 0) { setProjectList([]); return }
    setListLoading(true)
    const url = dataSource === 'live'
      ? '/api/live/projects?eps=' + encodeURIComponent(Array.from(shownEps).join(','))
      : '/api/portfolio/snapshots?group=' + encodeURIComponent(Array.from(shownGroups).join(','))
    fetch(url)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return
        if (dataSource === 'live') {
          setProjectList((j.projects || []).map((p: any) => ({
            key: String(p.projectId),
            label: p.projectTitle && p.projectTitle !== p.projectName
              ? p.projectName + ' \u2014 ' + p.projectTitle : String(p.projectName),
          })))
        } else {
          setProjectList((j.snapshots || []).map((s: any) => ({
            key: String(s.id),
            label: s.project_name && s.project_name !== s.project_id
              ? (s.project_id || s.file_name) + ' \u2014 ' + s.project_name : String(s.project_id || s.file_name),
          })))
        }
      })
      .catch(() => { if (!cancelled) setProjectList([]) })
      .finally(() => { if (!cancelled) setListLoading(false) })
    return () => { cancelled = true }
  }, [dataSource, shownEps, shownGroups])

  useEffect(() => {
    setLoading(true)
    setData(null)

    if (isLive && liveProjectId) {
      fetch(`/api/live?endpoint=project&id=${encodeURIComponent(liveProjectId)}`)
        .then(r => r.json())
        .then(d => {
          if (d.error || !d.project) { setLoading(false); return }
          const mapped: ProjectData = {
            snapshot: {
              project_name: d.project.projectName,
              project_id:   d.project.projectId,
              file_name:    `Live P6 — ${d.project.projectId}`,
              data_date:    d.project.dataDate,
              is_baseline:  false,
              currency:     d.kpis?.currency || 'SAR',
            },
            kpis: {
              ...d.kpis,
              ...normalizeProjectPopulation(d.kpis),
              percent_complete: d.kpis?.pctComplete || 0,
            },
            wbsBreakdown: (d.wbsBreakdown || []).map((w: any) => ({
              wbs_name:       w.wbsName,
              activity_count: w.activityCount,
              bac: w.bac, bcwp: w.bcwp, ac: w.ac,
              eac: w.ac > 0 && w.bcwp > 0 ? w.bac / (w.bcwp / w.ac) : w.bac,
              spi: 1.0,   cpi: w.cpi,
            })),
            scurve: [],
            dcma:    d.dcma    ? { ...d.dcma,    checks: d.dcma.checks || [] } : null,
            insights: d.insights ? {
              file_type:       d.insights.fileType,
              has_actuals:     d.insights.hasActuals,
              has_costs:       d.insights.hasCosts,
              has_resources:   d.insights.hasResources,
              cost_pattern:    d.insights.costPattern,
              delay_days:      d.insights.delayDays,
              delay_status:    d.insights.delayStatus,
              cpli:            d.dcma?.cpli || 0,
              dcma_passes:     d.dcma?.passes || 0,
              dcma_fails:      d.dcma?.fails  || 0,
              evm_narrative:   d.insights.evmNarrative,
              critical_chain:  d.insights.criticalChain,
              risk_flags:      JSON.stringify(d.insights.riskFlags || []),
              quality_flags:   JSON.stringify(d.insights.qualityFlags || []),
              recommendation:  d.insights.recommendation,
            } : null,
            activities: (d.activities || []).map((a: any) => ({
              task_code:       a.taskCode,
              task_name:       a.taskName,
              status:          a.status,
              type:            'TT_Task',
              phys_pct:        a.physPct,
              total_float_hrs: a.totalFloatDays * 8,
              planned_start:   a.plannedStart,
              planned_finish:  a.plannedFinish,
              actual_start:    a.actualStart,
              actual_finish:   a.actualFinish,
              bac: a.bac, ac: a.ac, bcwp: a.bcwp,
            })),
          }
          setData(mapped)
          setLoading(false)
        })
        .catch(() => setLoading(false))
    } else {
      const url = snapshotId
        ? `/api/portfolio/project?snapshot=${snapshotId}`
        : `/api/portfolio/project`
      fetch(url)
        .then(r => r.json())
        .then(d => { setData(d); setLoading(false) })
        .catch(() => setLoading(false))
    }
  }, [snapshotId, isLive, liveProjectId])

  const currentGroups = dataSource === 'live' ? shownEps : shownGroups
  const pickerBar = (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
      padding: '10px 14px', background: 'var(--surface-1)',
      border: '1.5px solid var(--border)', borderRadius: 10, marginBottom: 16,
    }}>
      <div style={{ display: 'flex', border: '1.5px solid var(--border)', borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>
        {(['upload', 'live'] as const).map((src) => (
          <button
            key={src}
            onClick={() => { localStorage.setItem('xpmo-data-source',src);localStorage.setItem('xpmoai-source',src);window.dispatchEvent(new CustomEvent('xpmo-data-source-change',{detail:src})) }}
            style={{
              padding: '6px 16px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
              background: dataSource === src ? '#2D5A27' : '#fff',
              color: dataSource === src ? '#fff' : '#000',
            }}
          >
            {src === 'live' ? 'Live' : 'Uploaded'}
          </button>
        ))}
      </div>

      <EpsSelector
        mode={dataSource === 'live' ? 'live' : 'upload'}
        shown={currentGroups}
        onChange={(next) => (dataSource === 'live' ? setShownEps(next) : setShownGroups(next))}
      />

      <label style={{ fontSize: 11, fontWeight: 800, color: '#000', letterSpacing: 1, textTransform: 'uppercase' }}>
        Project
      </label>
      <select
        value={selectedKey}
        onChange={(e) => {
          const k = e.target.value
          if (!k) return
          if (dataSource === 'live') router.push('/dashboard/projects?live=1&projectId=' + encodeURIComponent(k))
          else router.push('/dashboard/projects?snapshot=' + k)
        }}
        style={{
          padding: '6px 10px', border: '1.5px solid var(--border)', borderRadius: 6,
          fontSize: 12, fontWeight: 600, color: '#000', background: '#fff', minWidth: 260,
        }}
      >
        <option value="">
          {listLoading ? 'Loading...' : currentGroups.size === 0 ? 'Choose an EPS group first' : projectList.length === 0 ? 'No projects in selected groups' : 'Select a project'}
        </option>
        {projectList.map((p) => (
          <option key={p.key} value={p.key}>{p.label}</option>
        ))}
      </select>
    </div>
  )

  if (loading) return (
    <div className="p-6 space-y-6">
      {pickerBar}
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-black/10 border-t-black/60 rounded-full animate-spin" />
      </div>
    </div>
  )

  if (!data) return (
    <div className="p-6 space-y-6">
      {pickerBar}
      <div className="card p-12 flex flex-col items-center gap-4">
        <div className="text-4xl">📋</div>
        <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
          Pick a source and EPS group above, then choose a project, or go to the Portfolio.
        </p>
        <button onClick={() => router.push('/dashboard/portfolio')} className="btn-primary text-sm">
          Go to Approved Projects Review
        </button>
      </div>
    </div>
  )

  const { snapshot, kpis, wbsBreakdown, scurve, dcma, insights, activities } = data
  const currency = snapshot?.currency || 'USD'

  return (
    <div className="p-6 space-y-6">

      {pickerBar}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="section-title mb-1">{t('projects.module')} — {t('projects.title')}</div>
          <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>
            {snapshot?.project_name || snapshot?.project_id || 'Project Detail'}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {snapshot?.file_name} · {t('common.dataDate')}: {snapshot?.data_date ? new Date(snapshot.data_date).toISOString().slice(0,10) : '—'}
            {snapshot?.is_baseline ? ` · ${t('projects.baselineTag')}` : ` · ${t('projects.liveTag')}`}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          {!isLive && (
            <button
              onClick={async () => {
                setRecalculating(true); setRecalcMsg(null)
                const r = await fetch(`/api/portfolio/recalculate?snapshot=${snapshotId || snapshot?.id}`)
                const d = await r.json()
                if (d.success) {
                  setRecalcMsg('✓ DCMA & Insights recalculated')
                  // Reload the page data
                  const url = snapshotId ? `/api/portfolio/project?snapshot=${snapshotId}` : `/api/portfolio/project`
                  const res = await fetch(url)
                  const fresh = await res.json()
                  if (fresh) (window as any).__setData?.(fresh)
                  window.location.reload()
                } else {
                  setRecalcMsg('⚠ ' + (d.error || 'Failed'))
                }
                setRecalculating(false)
              }}
              disabled={recalculating}
              style={{ background: '#1E3D1A', color: 'white', border: 'none', borderRadius: 4,
                padding: '5px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {recalculating ? t('projects.recalculating') : t('projects.recalculate')}
            </button>
          )}
          <button onClick={() => router.back()} className="btn-secondary text-xs">
{t('common.backToPortfolio', '← Back to Portfolio')}
          </button>
        </div>
        {recalcMsg && (
          <div style={{ fontSize: 12, color: recalcMsg.startsWith('✓') ? '#196B24' : '#8B1A1A',
            fontWeight: 600, marginTop: 4 }}>{recalcMsg}</div>
        )}
      </div>

      {/* Schedule Insights Banner */}
      {insights && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0e2841] via-[#183c3a] to-[#2d5a27] px-5 py-4 text-white">
            <div><div className="text-[10px] font-black uppercase tracking-[.18em] text-[#c4d79b]">{t('projects.insights.title')}</div><h2 className="mt-1 text-lg font-black">Schedule decision summary</h2></div>
            <div className="flex gap-2 text-xs">
              <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                {insights.file_type === 'baseline' ? t('projects.fileTypeBadge.baseline') : insights.file_type === 'live' ? t('projects.fileTypeBadge.live') : t('projects.fileTypeBadge.earlyStage')}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 font-bold">
                {insights.cost_pattern === 'real' ? t('projects.costBadge.real') : insights.cost_pattern === 'placeholder' ? t('projects.costBadge.placeholder') : t('projects.costBadge.none')}
              </span>
            </div>
          </div>
          <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
            <article className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="text-[9px] font-black uppercase tracking-wider text-[#1f4e79]">Schedule evidence</div>
              <p className="mt-2 text-sm leading-6 text-slate-700">{insights.evm_narrative}</p>
            </article>

          {/* Risk Flags */}
          {insights.risk_flags && JSON.parse(insights.risk_flags || '[]').length > 0 && (
            <article className="rounded-xl border border-red-200 bg-red-50/60 p-4">
              <div className="mb-2 text-[9px] font-black uppercase tracking-wider text-[#8b1a1a]">Critical exposure</div>
              {JSON.parse(insights.risk_flags).map((flag: string, i: number) => (
                <div key={i} className="mb-2 flex items-start gap-2 rounded-lg bg-white/70 p-2 text-sm text-[#8b1a1a] last:mb-0">
                  <span className="mt-0.5">⚠</span><span>{flag}</span>
                </div>
              ))}
            </article>
          )}

          {/* Quality Flags */}
          {insights.quality_flags && JSON.parse(insights.quality_flags || '[]').length > 0 && (
            <article className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="mb-2 text-[9px] font-black uppercase tracking-wider text-[#a56f00]">Quality exceptions</div>
              {JSON.parse(insights.quality_flags).map((flag: string, i: number) => (
                <div key={i} className="mb-2 flex items-start gap-2 rounded-lg bg-white/70 p-2 text-sm text-[#a56f00] last:mb-0">
                  <span className="mt-0.5">ℹ</span><span>{flag}</span>
                </div>
              ))}
            </article>
          )}

          {/* Recommendation */}
          {insights.recommendation && (
            <article className="rounded-xl border border-green-200 bg-green-50/70 p-4">
              <div className="text-[9px] font-black uppercase tracking-wider text-[#2d5a27]">{t('projects.insights.recommendation')}</div>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#2d5a27]">{insights.recommendation}</p>
            </article>
          )}

          {/* Critical Chain */}
          {insights.critical_chain && insights.critical_chain !== 'No near-critical activities identified.' && (
            <article className="rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-2">
              <div className="text-[9px] font-black uppercase tracking-wider text-slate-500">Critical chain</div>
              <p className="mt-2 break-words font-mono text-xs leading-6 text-slate-600">🔴 {insights.critical_chain}</p>
            </article>
          )}
          </div>
        </section>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b" style={{ borderColor: 'var(--border)' }}>
        {(['overview', 'dcma', 'activities', 'insights', 'actions'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="px-4 py-2 text-sm font-medium capitalize transition-colors"
            style={{
              color: activeTab === tab ? 'var(--brand-primary)' : 'var(--text-muted)',
              borderBottom: activeTab === tab ? '2px solid var(--brand-primary)' : '2px solid transparent',
            }}>
            {tab === 'overview' ? t('projects.tabs.overview') : tab === 'dcma' ? t('projects.tabs.dcma') : tab === 'activities' ? t('projects.tabs.activities') : tab === 'insights' ? t('projects.tabs.insights') : `⚡ ${t('projects.tabs.actions')}`}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#76933c]">Project control overview</p>
            <h2 className="mt-1 text-2xl font-black text-[#0e2841]">Performance evidence at a glance</h2>
            <p className="mt-1 text-sm text-slate-500">Cost, schedule and activity evidence organized as decision cards.</p>
          </div>
          {/* EVM KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'BAC',  value: fmt(Number(kpis?.bac),  currency), color: 'var(--brand-primary)' },
              { label: 'BCWP (EV)', value: fmt(Number(kpis?.bcwp), currency), color: 'var(--brand-hover)' },
              { label: 'BCWS (PV)', value: fmt(Number(kpis?.bcws), currency), color: '#2D5A27' },
              { label: 'ACWP (AC)', value: fmt(Number(kpis?.ac),   currency), color: 'var(--accent-gold)' },
              { label: 'EAC',  value: fmt(Number(kpis?.eac),  currency), color: 'var(--accent-red)' },
              { label: 'VAC',  value: fmt(Math.abs(Number(kpis?.vac)), currency), color: Number(kpis?.vac) >= 0 ? '#2d5a27' : '#8b1a1a' },
              { label: 'SPI',  value: snapshot?.is_baseline ? '—' : Number(kpis?.spi).toFixed(3), color: ragColor(Number(kpis?.spi)) },
              { label: 'CPI',  value: snapshot?.is_baseline ? '—' : Number(kpis?.cpi).toFixed(3), color: ragColor(Number(kpis?.cpi)) },
            ].map(k => (
              <div key={k.label} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="h-1.5" style={{ background: k.color }} />
                <div className="p-4">
                  <div className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">{k.label}</div>
                  <div className="mt-2 truncate text-2xl font-black" style={{ color: k.color }}>{k.value}</div>
                  <div className="mt-2 text-[10px] font-bold text-slate-400">Current schedule value</div>
                </div>
              </div>
            ))}
          </div>

          {/* Activity counts */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><p className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Activity position</p><h3 className="mt-1 text-lg font-black text-[#0e2841]">Schedule population</h3></div>
              <span className="rounded-full bg-[#eaf2e5] px-3 py-1 text-[10px] font-black uppercase text-[#2d5a27]">Current snapshot</span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {[
              { label: t('common.total', 'Total'),             value: kpis?.activity_count,   color: 'var(--text-primary)' },
              { label: t('projects.overview.complete'),           value: kpis?.complete_count,    color: '#2d5a27' },
              { label: t('common.inProgress', 'In Progress'),    value: kpis?.active_count,      color: '#237B8B' },
              { label: t('common.notStarted'),                   value: kpis?.not_started_count, color: 'var(--text-muted)' },
              { label: t('common.milestones', 'Milestones'),     value: kpis?.milestone_count,   color: '#1e64c8' },
              { label: t('common.critical'),                     value: kpis?.critical_count,    color: '#8b1a1a' },
            ].map(k => (
              <div key={k.label} className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-left">
                <div className="text-2xl font-black" style={{ color: k.color }}>
                  {Number(k.value || 0).toLocaleString()}
                </div>
                <div className="mt-1 text-[10px] font-black uppercase tracking-wider text-slate-400">{k.label}</div>
              </div>
            ))}
            </div>
          </section>

          {/* S-Curve */}
          {scurve && scurve.length > 0 && (
            <div className="card p-6">
              <div className="section-title mb-1">{t('projects.performanceCurve')}</div>
              <div className="flex items-center gap-4 text-xs mb-4" style={{ color: 'var(--text-secondary)' }}>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block rounded" style={{ background: '#2D5A27' }} /> BCWS</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block rounded" style={{ background: '#8B1A1A' }} /> BCWP</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 inline-block rounded" style={{ background: '#1F4E79' }} /> AC</span>
              </div>
              <div className="rounded-lg p-3" style={{background:SCURVE_THEME.background}}><ResponsiveContainer width="100%" height={380}>
                <AreaChart data={scurve.map((s: any) => ({
                  month: new Date(s.date).toLocaleDateString('en',{month:'short',year:'2-digit'}),
                  planned: Math.round(Number(s.plannedCum)/1e6*100)/100,
                  earned:  Math.round(Number(s.earnedCum) /1e6*100)/100,
                  actual:  Math.round(Number(s.actualCum) /1e6*100)/100,
                }))} margin={{top:14,right:24,left:38,bottom:36}}>
                  <defs>
                    <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#2D5A27" stopOpacity={0.15}/><stop offset="95%" stopColor="#2D5A27" stopOpacity={0}/></linearGradient>
                    <linearGradient id="gE" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#8B1A1A" stopOpacity={0.15}/><stop offset="95%" stopColor="#8B1A1A" stopOpacity={0}/></linearGradient>
                    <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#1F4E79" stopOpacity={0.12}/><stop offset="95%" stopColor="#1F4E79" stopOpacity={0}/></linearGradient>
                  </defs>
                  <CartesianGrid stroke={SCURVE_THEME.grid} strokeDasharray="4 4" />
                  <XAxis dataKey="month" tick={SCURVE_AXIS_TICK} tickLine={false} axisLine={{stroke:SCURVE_THEME.grid}} angle={-35} textAnchor="end" height={58} interval="preserveStartEnd" />
                  <YAxis tick={SCURVE_AXIS_TICK} width={70} axisLine={false} tickLine={false} tickFormatter={v=>`${v}M`} />
                  <Tooltip contentStyle={SCURVE_THEME.tooltip} formatter={(v:any,n:any)=>[`${currency} ${v}M`,n]} />
                  <Area type="monotone" dataKey="planned" name="BCWS (PV)" stroke={SCURVE_THEME.planned} strokeWidth={3} fill="transparent" dot={false} />
                  <Area type="monotone" dataKey="earned"  name="BCWP (EV)" stroke={SCURVE_THEME.earned} strokeWidth={3} fill="transparent" dot={false} />
                  <Area type="monotone" dataKey="actual"  name="ACWP (AC)"   stroke={SCURVE_THEME.actual} strokeWidth={3} fill="transparent" dot={false} />
                </AreaChart>
              </ResponsiveContainer></div>
            </div>
          )}

          {/* WBS Breakdown */}
          {wbsBreakdown && wbsBreakdown.length > 0 && (
            <div className="card p-6">
              <div className="section-title mb-4">{t('projects.wbsBreakdown')}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)' }}>
                      {[t('projects.wbsSection'), t('directory.table.activities'),'BAC','BCWP (EV)','ACWP (AC)','EAC','SPI','CPI'].map(h => (
                        <th key={h} className="text-left pb-3 pr-4 font-semibold text-xs"
                          style={{ color: 'var(--text-secondary)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {wbsBreakdown.map((w: any, i: number) => (
                      <tr key={i} style={{ borderBottom: i < wbsBreakdown.length-1 ? '1px solid var(--border)' : 'none' }}>
                        <td className="py-3 pr-4 font-semibold" style={{ color: 'var(--brand-primary)' }}>
                          {w.wbs_name || w.wbsName}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {Number(w.activity_count || w.activityCount).toLocaleString()}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs">{fmt(Number(w.bac), currency)}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{fmt(Number(w.bcwp), currency)}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{fmt(Number(w.ac), currency)}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{fmt(Number(w.eac), currency)}</td>
                        <td className="py-3 pr-4">
                          <span className="font-mono font-bold text-xs" style={{ color: ragColor(Number(w.spi)) }}>
                            {Number(w.spi).toFixed(3)}
                          </span>
                        </td>
                        <td className="py-3">
                          <span className="font-mono font-bold text-xs" style={{ color: ragColor(Number(w.cpi)) }}>
                            {Number(w.cpi).toFixed(3)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── DCMA Tab ── */}
      {activeTab === 'dcma' && (
        !dcma || dcma.checks?.length === 0 ? (
          <div className="card p-12 flex flex-col items-center gap-3 text-center">
            <div style={{ fontSize: 36 }}>📋</div>
            <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              {isLive ? 'DCMA not available for live projects' : 'No DCMA data for this snapshot'}
            </p>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {isLive
                ? 'Upload this schedule to run the 14-point DCMA health check.'
                : 'This file was uploaded before DCMA analysis was enabled. Re-upload to generate DCMA scores.'}
            </p>
          </div>
        ) :
        <div className="space-y-4">
          {/* Score header */}
          <div className="card p-6 flex items-center gap-6">
            <div className="text-center">
              <div className="font-display font-bold text-5xl"
                style={{ color: dcma.score >= 80 ? '#2d5a27' : dcma.score >= 60 ? '#237B8B' : '#8b1a1a' }}>
                {dcma.score}
              </div>
              <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>/ 100</div>
            </div>
            <div className="flex-1">
              <div className="font-semibold text-lg mb-1" style={{ color: 'var(--text-primary)' }}>
  {t('projects.dcma.title')}
              </div>
              <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {dcma.passes} of 14 checks pass · CPLI: {Number(dcma.cpli).toFixed(3)}
              </div>
              <div className="flex gap-3 mt-2 text-xs">
                <span style={{ color: '#2d5a27' }}>✓ {dcma.passes} Pass</span>
                <span style={{ color: '#8b1a1a' }}>✗ {dcma.fails} Fail</span>
              </div>
            </div>
          </div>

          {/* 14 checks */}
          <div className="card p-6">
            <div className="space-y-3">
              {dcma.checks && dcma.checks.map((c: any) => (
                <div key={c.check_id || c.id}
                  className="flex items-center gap-4 p-3 rounded"
                  style={{ background: c.pass_fail || c.pass ? 'rgba(45,90,39,0.06)' : 'rgba(139,26,26,0.06)' }}>
                  <div className="text-lg w-6 text-center">
                    {c.pass_fail || c.pass ? '✓' : '✗'}
                  </div>
                  <div className="w-6 text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                    {c.check_id || c.id}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-sm" style={{ color: 'var(--text-primary)' }}>
                      {c.check_name || c.name}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {c.description}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-sm"
                      style={{ color: c.pass_fail || c.pass ? '#2d5a27' : '#8b1a1a' }}>
                      {c.count_val !== undefined ? c.count_val : c.count}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {Number(c.pct_val !== undefined ? c.pct_val : c.pct).toFixed(1)}%
                      {' '}(threshold: {c.threshold_pct !== undefined ? c.threshold_pct : c.threshold}%)
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Activities Tab ── */}
      {activeTab === 'activities' && (
        <div className="card p-6">
          <div className="section-title mb-4">
            {t('projects.tabs.activities')} ({activities?.length || 0} shown
            {Number(kpis?.activity_count) > (activities?.length || 0) ? ` of ${kpis?.activity_count}` : ''})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border)' }}>
                  {['Code','Name','Status','%','Float (d)','Planned Start','Planned Finish','BAC'].map(h => (
                    <th key={h} className="text-left pb-2 pr-3 font-semibold"
                      style={{ color: 'var(--text-secondary)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(activities || []).slice(0, 200).map((a: any, i: number) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="py-2 pr-3 font-mono" style={{ color: 'var(--text-muted)' }}>{a.task_code}</td>
                    <td className="py-2 pr-3 max-w-xs truncate" style={{ color: 'var(--text-primary)' }}>{a.task_name}</td>
                    <td className="py-2 pr-3">
                      <span className="px-1.5 py-0.5 rounded text-xs"
                        style={{
                          background: a.status === 'TK_Complete' ? 'rgba(45,90,39,0.15)' :
                                      a.status === 'TK_Active'   ? 'rgba(200,150,12,0.15)' : 'rgba(100,100,100,0.1)',
                          color:      a.status === 'TK_Complete' ? '#2d5a27' :
                                      a.status === 'TK_Active'   ? '#237B8B' : 'var(--text-muted)',
                        }}>
                        {a.status === 'TK_Complete' ? t('dashboard.table.done','Done') : a.status === 'TK_Active' ? t('dashboard.table.active','Active') : t('common.notStarted')}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{Number(a.phys_pct || 0).toFixed(0)}%</td>
                    <td className="py-2 pr-3 font-mono"
                      style={{ color: Number(a.total_float_hrs) < 0 ? '#8b1a1a' : Number(a.total_float_hrs) === 0 ? '#237B8B' : 'var(--text-primary)' }}>
                      {(Number(a.total_float_hrs || 0) / 8).toFixed(1)}
                    </td>
                    <td className="py-2 pr-3 font-mono" style={{ color: 'var(--text-muted)' }}>
                      {a.planned_start ? new Date(a.planned_start).toISOString().slice(0,10) : '—'}
                    </td>
                    <td className="py-2 pr-3 font-mono" style={{ color: 'var(--text-muted)' }}>
                      {a.planned_finish ? new Date(a.planned_finish).toISOString().slice(0,10) : '—'}
                    </td>
                    <td className="py-2 font-mono">{Number(a.bac) > 0 ? fmt(Number(a.bac), currency) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(activities?.length || 0) > 200 && (
              <p className="text-xs mt-3" style={{ color: 'var(--text-muted)' }}>
                Showing first 200 of {activities?.length} activities.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Insights Tab ── */}
      {activeTab === 'insights' && (
        !insights ? (
          <div className="card p-12 flex flex-col items-center gap-3 text-center">
            <div style={{ fontSize: 36 }}>💡</div>
            <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              {isLive ? t('projects.insights.notAvailableLive') : t('projects.insights.noInsightData')}
            </p>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {isLive
                ? t('projects.insights.uploadForInsights')
                : t('projects.insights.reuploadForInsights')}
            </p>
          </div>
        ) :
        <div className="space-y-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#76933c]">Decision intelligence</p>
            <h2 className="mt-1 text-2xl font-black text-[#0e2841]">What the schedule is telling us</h2>
            <p className="mt-1 text-sm text-slate-500">Evidence, implications and recommended action separated into practical cards.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: t('projects.insights.fileType'),    value: insights.file_type },
              { label: t('projects.insights.costPattern'),  value: insights.cost_pattern },
              { label: t('projects.insights.delayStatus'),  value: insights.delay_status },
              { label: t('projects.insights.dcmaScore'),    value: `${dcma?.score || 0}/100` },
            ].map(k => (
              <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">{k.label}</div>
                <div className="mt-2 text-xl font-black capitalize text-[#0e2841]">{k.value}</div>
                <div className="mt-3 h-1 rounded-full bg-gradient-to-r from-[#76933c] to-[#c4d79b]" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <article className="rounded-2xl border border-blue-200 bg-gradient-to-br from-white to-blue-50 p-5 shadow-sm">
              <div className="flex items-center justify-between"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#1f4e79] text-sm font-black text-white">01</span><span className="text-[9px] font-black uppercase tracking-wider text-[#1f4e79]">Evidence</span></div>
              <h3 className="mt-4 text-lg font-black text-[#0e2841]">{t('projects.insights.evmAnalysis')}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{insights.evm_narrative}</p>
            </article>
            {insights.critical_chain && (
              <article className="rounded-2xl border border-red-200 bg-gradient-to-br from-white to-red-50 p-5 shadow-sm">
                <div className="flex items-center justify-between"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#8b1a1a] text-sm font-black text-white">02</span><span className="text-[9px] font-black uppercase tracking-wider text-[#8b1a1a]">Exposure</span></div>
                <h3 className="mt-4 text-lg font-black text-[#0e2841]">{t('projects.insights.criticalChain')}</h3>
                <p className="mt-2 break-words font-mono text-xs leading-6 text-slate-600">{insights.critical_chain}</p>
              </article>
            )}
            <article className="rounded-2xl border border-green-200 bg-gradient-to-br from-white to-green-50 p-5 shadow-sm">
              <div className="flex items-center justify-between"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#2d5a27] text-sm font-black text-white">03</span><span className="text-[9px] font-black uppercase tracking-wider text-[#2d5a27]">Action</span></div>
              <h3 className="mt-4 text-lg font-black text-[#0e2841]">{t('projects.insights.recommendation')}</h3>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#2d5a27]">{insights.recommendation}</p>
            </article>
          </div>
        </div>
      )}

      {/* ── Actions Tab ── */}
      {activeTab === 'actions' && (
        <div className="space-y-5">

          <header className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e2841] via-[#1f4e79] to-[#2d5a27] text-white shadow-xl">
            <div className="grid gap-5 p-6 lg:grid-cols-[1.4fr_.8fr] lg:p-8">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#c4d79b]">Controlled schedule data operation</p>
                <h2 className="mt-2 text-3xl font-black">Review, correct and approve activity codes</h2>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-white/75">The WBS is the governing lifecycle structure. Review only missing or proposed assignments, approve the controlled code set, then continue to schedule approval.</p>
              </div>
              <div className="rounded-xl bg-white/10 p-4">
                <div className="text-[10px] font-black uppercase tracking-wider text-white/60">Current schedule</div>
                <div className="mt-2 text-lg font-black">{snapshot?.project_name || snapshot?.project_id}</div>
                <div className="mt-1 text-xs text-white/65">Snapshot #{snapshotId || snapshot?.id} · {snapshot?.file_name}</div>
              </div>
            </div>
          </header>

          {!isLive && <section className="grid gap-3 md:grid-cols-5">
            {[
              ['1','Upload','Complete','#1f4e79'], ['2','Analyze codes','Complete','#76933c'],
              ['3','Review decisions',phaseReportOpen ? 'Active' : 'Open report','#237B8B'],
              ['4','Approve codes',codeApprovalMsg.startsWith('✓') ? 'Complete' : 'Pending','#8b1a1a'],
              ['5','Approve schedule',snapshot?.approval_status === 'approved' ? 'Complete' : 'Pending','#2d5a27'],
            ].map(([n,title,status,color]) => <div key={n} className="rounded-xl border bg-white p-4 shadow-sm" style={{ borderTop: `5px solid ${color}` }}>
              <div className="flex items-center justify-between"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-sm font-black text-[#0e2841]">{n}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-black uppercase text-slate-500">{status}</span></div>
              <div className="mt-3 text-sm font-black text-[#0e2841]">{title}</div>
            </div>)}
          </section>}

          {!isLive && snapshot && (
            <div className="rounded-2xl border bg-gradient-to-r from-blue-50 to-green-50 p-5 shadow-sm space-y-3">
              <div className="text-lg font-black text-[#0e2841]">3. Review activity-code analysis</div>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Reopen the saved phase and activity-code report, verify proposed assignments, and record corrections before approval.
              </p>
              <button onClick={async () => {
                if (phaseReportOpen) { setPhaseReportOpen(false); return }
                setPhaseReportLoading(true); setPhaseReportError('')
                try {
                  const sid = snapshotId || snapshot?.id
                  const r = await fetch(`/api/phase/report?snapshot=${sid}`)
                  const d = await r.json()
                  if (!r.ok) throw new Error(d.error || 'Unable to load the report')
                  if (!d.available) throw new Error('No activity-code analysis is stored for this schedule.')
                  setPhaseReport(d.report); setPhaseReportOpen(true)
                } catch (e) {
                  setPhaseReportError(e instanceof Error ? e.message : 'Unable to load the report')
                } finally { setPhaseReportLoading(false) }
              }} style={{ background: '#1E3D1A', color: 'white', border: 'none', borderRadius: 4,
                padding: '8px 18px', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                {phaseReportLoading ? 'Loading…' : phaseReportOpen ? 'Close code report' : 'Review code report'}
              </button>
              <div className="flex flex-wrap gap-2">
                <button disabled={reanalyzingCodes} onClick={async () => {
                  setReanalyzingCodes(true); setReviewUploadMsg('')
                  try {
                    const sid = snapshotId || snapshot?.id
                    const r = await fetch('/api/phase/reanalyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshotId: sid }) })
                    const text = await r.text(); const d = text ? JSON.parse(text) : {}; if (!r.ok) throw new Error(d.error || 'Analysis failed')
                    const rr = await fetch(`/api/phase/report?snapshot=${sid}`); const rd = await rr.json(); if (rd.available) setPhaseReport(rd.report)
                    setPhaseReportOpen(true); setReviewUploadMsg(`✓ ${d.message} ${d.proposals} proposals prepared.`)
                  } catch (err) { setReviewUploadMsg(`⚠ ${err instanceof Error ? err.message : 'Analysis failed'}`) }
                  finally { setReanalyzingCodes(false) }
                }} className="rounded-lg bg-[#2d5a27] px-4 py-2 text-xs font-black text-white disabled:opacity-50">
                  {reanalyzingCodes ? 'Analyzing…' : 'Re-run WBS & discipline analysis'}
                </button>
                <a href={`/api/phase/review-package?snapshot=${snapshotId || snapshot?.id}`}
                  className="rounded-lg bg-[#1f4e79] px-4 py-2 text-xs font-black text-white">Download proposed-code Excel</a>
                <label className="cursor-pointer rounded-lg bg-[#237B8B] px-4 py-2 text-xs font-black text-white">
                  {reviewUploading ? 'Validating…' : 'Upload reviewed Excel'}
                  <input className="sr-only" type="file" accept=".xlsx" disabled={reviewUploading} onChange={async e => {
                    const file = e.target.files?.[0]; if (!file) return
                    setReviewUploading(true); setReviewUploadMsg('')
                    try {
                      const form = new FormData(); form.append('snapshotId', String(snapshotId || snapshot?.id)); form.append('file', file)
                      const r = await fetch('/api/phase/review-package', { method: 'POST', body: form })
                      const text = await r.text(); const d = text ? JSON.parse(text) : {}
                      if (!r.ok) throw new Error(d.errors?.join(' · ') || d.error || 'Validation failed')
                      setReviewUploadMsg(`✓ ${d.message}`)
                      const reportResponse = await fetch(`/api/phase/report?snapshot=${snapshotId || snapshot?.id}`)
                      const refreshed = await reportResponse.json(); if (refreshed.available) setPhaseReport(refreshed.report)
                    } catch (err) { setReviewUploadMsg(`⚠ ${err instanceof Error ? err.message : 'Upload failed'}`) }
                    finally { setReviewUploading(false); e.target.value = '' }
                  }} />
                </label>
              </div>
              {reviewUploadMsg && <div className={`rounded-lg p-3 text-xs font-bold ${reviewUploadMsg.startsWith('✓') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{reviewUploadMsg}</div>}
              {phaseReportError && <div style={{ color: '#8B1A1A', fontSize: 12, fontWeight: 600 }}>{phaseReportError}</div>}
            </div>
          )}

          {phaseReportOpen && phaseReport && (
            <PhaseClassificationReport report={phaseReport} snapshotId={Number(snapshotId || snapshot?.id)}
              projectCode={phaseReport.projectCode || snapshot?.project_id} defaultOpen />
          )}

          {!isLive && snapshot && <div className="rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-amber-50 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><div className="text-lg font-black text-[#0e2841]">4. Approve controlled codes</div>
                <p className="mt-1 text-sm text-slate-600">Finalize reviewed assignments and rebuild phase rollups. Schedule approval remains a separate final decision.</p></div>
              <button disabled={codeApproving || !phaseReport} onClick={async () => {
                setCodeApproving(true); setCodeApprovalMsg('')
                try {
                  const sid = snapshotId || snapshot?.id
                  const r = await fetch('/api/phase/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ snapshotId: sid }) })
                  const text = await r.text(); const d = text ? JSON.parse(text) : {}
                  if (!r.ok) throw new Error(d.error || `Approval failed (${r.status})`)
                  setCodeApprovalMsg('✓ Activity codes approved. The reviewed P6 import package is ready.')
                } catch (e) { setCodeApprovalMsg(`⚠ ${e instanceof Error ? e.message : 'Approval failed'}`) }
                finally { setCodeApproving(false) }
              }} className="rounded-lg bg-[#8b1a1a] px-5 py-3 text-xs font-black text-white disabled:opacity-40">
                {codeApproving ? 'Approving…' : 'Approve activity codes'}
              </button>
            </div>
            {codeApprovalMsg && <div className={`mt-3 rounded-lg p-3 text-xs font-bold ${codeApprovalMsg.startsWith('✓') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{codeApprovalMsg}</div>}
            {codeApprovalMsg.startsWith('✓') && <a href={`/api/export/p6-import?snapshot=${snapshotId || snapshot?.id}`}
              className="mt-3 inline-block rounded-lg bg-[#1f4e79] px-4 py-2 text-xs font-black text-white">Download approved P6 import Excel</a>}
            {codeApprovalMsg.startsWith('✓') && <a href={`/api/export/corrected-xer?snapshot=${snapshotId || snapshot?.id}`}
              className="ml-2 mt-3 inline-block rounded-lg bg-[#2d5a27] px-4 py-2 text-xs font-black text-white">Download XER with injected codes</a>}
            {!codeApprovalMsg.startsWith('✓') && <a href={`/api/export/corrected-xer?snapshot=${snapshotId || snapshot?.id}`}
              className="mt-3 inline-block rounded-lg border border-[#2d5a27] bg-white px-4 py-2 text-xs font-black text-[#2d5a27]">Generate approved corrected XER</a>}
          </div>}

          <div className="grid gap-4 lg:grid-cols-3">

          {/* Approval actions — upload mode only */}
          {!isLive && snapshot && (
            <div className="card p-6 space-y-4 h-full">
              <div className="section-title">{t('projects.approvalWorkflow')}</div>

              {actionMsg && (
                <div style={{ padding: '10px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600,
                  background: actionMsg.startsWith('✓') ? 'rgba(25,107,36,0.1)' : 'rgba(192,0,0,0.1)',
                  border: `1px solid ${actionMsg.startsWith('✓') ? '#196B24' : '#8B1A1A'}`,
                  color: actionMsg.startsWith('✓') ? '#196B24' : '#8B1A1A' }}>
                  {actionMsg}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  onClick={async () => {
                    setActionMsg(null)
                    const sid = snapshotId || snapshot?.id
                    const r = await fetch('/api/portfolio/approve', {
                      method: 'POST', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: sid, action: 'approve' }),
                    })
                    const d = await r.json()
                    setActionMsg(d.success ? '✓ Schedule approved successfully' : '⚠ ' + (d.error || 'Failed'))
                  }}
                  style={{ background: '#196B24', color: 'white', border: 'none', borderRadius: 4,
                    padding: '8px 20px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
{t('projects.approveSchedule')}
                </button>
                <button
                  onClick={() => setShowRejectBox(v => !v)}
                  style={{ background: '#8B1A1A', color: 'white', border: 'none', borderRadius: 4,
                    padding: '8px 20px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
{t('projects.rejectSchedule')}
                </button>
              </div>

              {showRejectBox && (
                <div className="space-y-2">
                  <textarea
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                    placeholder="Reason for rejection (planner will see this)…"
                    rows={3}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #8B1A1A',
                      borderRadius: 6, fontSize: 13, fontFamily: 'inherit', resize: 'vertical',
                      boxSizing: 'border-box' as const }}
                  />
                  <button
                    disabled={!rejectReason.trim()}
                    onClick={async () => {
                      setActionMsg(null)
                      const sid = snapshotId || snapshot?.id
                      const r = await fetch('/api/portfolio/approve', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: sid, action: 'reject', rejection_reason: rejectReason }),
                      })
                      const d = await r.json()
                      setActionMsg(d.success ? '✓ Schedule rejected' : '⚠ ' + (d.error || 'Failed'))
                      if (d.success) { setShowRejectBox(false); setRejectReason('') }
                    }}
                    style={{ background: '#8B1A1A', color: 'white', border: 'none', borderRadius: 4,
                      padding: '7px 18px', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
{t('projects.confirmRejection')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Recalculate DCMA — upload mode only */}
          {!isLive && (
            <div className="card p-6 space-y-3 h-full">
              <div className="section-title">{t('projects.analysisSection')}</div>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {t('projects.insights.recalcDescription')}
              </p>
              {recalcMsg && (
                <div style={{ fontSize: 12, fontWeight: 600,
                  color: recalcMsg.startsWith('✓') ? '#196B24' : '#8B1A1A' }}>{recalcMsg}</div>
              )}
              <button
                onClick={async () => {
                  setRecalculating(true); setRecalcMsg(null)
                  const r = await fetch(`/api/portfolio/recalculate?snapshot=${snapshotId || snapshot?.id}&lang=${lang}`)
                  const d = await r.json()
                  setRecalcMsg(d.success ? t('projects.insights.recalcSuccess') : '⚠ ' + (d.error || 'Failed'))
                  setRecalculating(false)
                  if (d.success) {
                    const url = snapshotId ? `/api/portfolio/project?snapshot=${snapshotId}` : `/api/portfolio/project`
                    fetch(url).then(r => r.json()).then(fresh => { if (fresh) window.location.reload() })
                  }
                }}
                disabled={recalculating}
                style={{ background: '#1E3D1A', color: 'white', border: 'none', borderRadius: 4,
                  padding: '7px 18px', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                {recalculating ? t('projects.recalculating') : t('projects.insights.recalcButton')}
              </button>
            </div>
          )}

          {/* File & download */}
          <div className="card p-6 space-y-3">
            <div className="section-title">{t('projects.fileInfo')}</div>
            <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 6, fontSize: 13 }}>
              <div><span style={{ color: 'var(--text-muted)', minWidth: 120, display: 'inline-block' }}>{t('common.file')}:</span>
                <span style={{ fontWeight: 600 }}>{snapshot?.file_name || '—'}</span></div>
              <div><span style={{ color: 'var(--text-muted)', minWidth: 120, display: 'inline-block' }}>{t('common.dataDate')}:</span>
                <span style={{ fontWeight: 600 }}>{snapshot?.data_date ? new Date(snapshot.data_date).toISOString().slice(0,10) : '—'}</span></div>
              <div><span style={{ color: 'var(--text-muted)', minWidth: 120, display: 'inline-block' }}>{t('common.type')}:</span>
                <span style={{ fontWeight: 600 }}>{snapshot?.is_baseline ? '📋 Baseline' : '📊 Update'}</span></div>
              {!isLive && (
                <div><span style={{ color: 'var(--text-muted)', minWidth: 120, display: 'inline-block' }}>{t('projects.insights.snapshotId')}:</span>
                  <span style={{ fontWeight: 600 }}>#{snapshotId || snapshot?.id}</span></div>
              )}
            </div>
            {!isLive && snapshotId && (
              <a href={`/api/files/${snapshotId}`}
                style={{ display: 'inline-block', background: '#1E3D1A', color: 'white', borderRadius: 4,
                  padding: '7px 18px', fontWeight: 700, fontSize: 12, textDecoration: 'none' }}>
                {t('projects.insights.downloadSchedule')}
              </a>
            )}
          </div>

          </div>

        </div>
      )}
    </div>
  )
}

// useSearchParams() requires a Suspense boundary in Next.js 15+/16 (CSR bailout rule)
export default function ProjectsPage() {
  return (
    <Suspense>
      <ProjectsPageInner />
    </Suspense>
  )
}

'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useDataSource } from '@/lib/datasource-context'
import { useTranslation } from '@/lib/i18n'
import EpsSelector from '@/components/EpsSelector'
import {SCURVE_AXIS_TICK,SCURVE_THEME} from '@/components/charts/scurveTheme'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer,
} from 'recharts'

// ─── D2 Color Palette ────────────────────────────────────────────────────────
const D2 = {
  green:       '#2D5A27',
  darkGreen:   '#1E3D1A',
  lightGreen:  '#CBD8B0',
  navy:        '#0E2841',
  lightGrey:   '#F2F2F2',
  orange:      '#237B8B',
  blue:        '#1F4E79',
  red:         '#8B1A1A',
  statusGreen: '#196B24',
  statusAmber: '#258B88',
  statusRed:   '#8B1A1A',
  white:       '#FFFFFF',
  chartPlanned:   '#2D5A27',
  chartEarned:    '#8B1A1A',
  chartActual:    '#1F4E79',
  chartRemaining: '#237B8B',
  todayLine:      '#6B7280',
}

// ─── Types ───────────────────────────────────────────────────────────────────
interface Portfolio {
  projectCount: number; activityCount: number; completeCount: number
  dataDate: string; bac: number; bcwp: number; bcws: number
  ac: number; eac: number; vac: number; sv: number; cv: number
  spi: number; cpi: number; pctComplete: number; healthScore: number
  currency: string
}
interface Project {
  id: number; projectId: string; projectName: string; projectTitle: string; dataDate: string
  bac: number; bcwp: number; ac: number; spi: number; cpi: number; pctComplete: number
  delayDays: number; delayStatus: string; activityCount: number
  completeCount: number; activeCount: number; notStartedCount: number
  criticalCount: number; dcmaScore: number; currency: string; rag: string
  isBaseline: boolean; epsId: string
  contractor: string; projectManager: string
}
interface ScurvePoint { month: string; planned: number; earned: number; actual: number }
interface DashData { portfolio: Portfolio; projects: Project[]; scurve: ScurvePoint[] }

// ─── Helpers ─────────────────────────────────────────────────────────────────
function fmt(n: number, cur = 'USD') {
  if (!n || isNaN(n)) return `${cur} 0`
  if (n >= 1e9) return `${cur} ${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${cur} ${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${cur} ${(n / 1e3).toFixed(0)}K`
  return `${cur} ${n.toLocaleString()}`
}
function fmtShort(n: number) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)}M`
  return `${(n / 1e3).toFixed(0)}K`
}
function ragColor(rag: string) {
  return rag === 'green' ? D2.statusGreen : rag === 'amber' ? D2.statusAmber : D2.statusRed
}
function spiColor(v: number) {
  return v >= 1.0 ? D2.statusGreen : v >= 0.85 ? D2.statusAmber : D2.statusRed
}
function dcmaColor(s: number) {
  return s >= 80 ? D2.statusGreen : s >= 60 ? D2.statusAmber : D2.statusRed
}
function fmtDate(dateStr: string) {
  if (!dateStr) return '—'
  const clean = dateStr.toString().replace(/T.*$/, '').slice(0, 10)
  const d = new Date(clean + 'T00:00:00')
  if (isNaN(d.getTime())) return dateStr.slice(0, 10)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function Gauge({ value, color }: { value: number; color: string }) {
  const r = 44, c = 2 * Math.PI * r
  const dash = c * Math.min(value / 100, 1)
  return (
    <svg width="110" height="110" viewBox="0 0 110 110">
      <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="10" />
      <circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="10"
        strokeDasharray={`${dash} ${c - dash}`} strokeLinecap="round"
        transform="rotate(-90 55 55)" />
      <text x="55" y="52" textAnchor="middle" fill={color}
        fontSize="20" fontWeight="bold" fontFamily="Calibri, sans-serif">{Math.round(value)}</text>
      <text x="55" y="67" textAnchor="middle" fill={D2.navy}
        fontSize="9" fontWeight="600">/100</text>
    </svg>
  )
}

function KpiTile({ label, value, valueColor, sub }: {
  label: string; value: string; valueColor: string; sub?: string
}) {
  return (
    <div style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
      <div style={{ background: D2.darkGreen, padding: '5px 10px', textAlign: 'center' }}>
        <span style={{ color: 'white', fontSize: 10, fontWeight: 700,
          textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{ background: D2.lightGrey, padding: '10px 8px', textAlign: 'center' }}>
        <div style={{ color: valueColor, fontSize: 16, fontWeight: 700,
          fontFamily: 'Calibri, sans-serif', lineHeight: 1 }}>{value}</div>
        {sub && <div style={{ color: D2.navy, fontSize: 10, marginTop: 3 }}>{sub}</div>}
      </div>
    </div>
  )
}

function BudgetBar({ label, value, total, color }: {
  label: string; value: number; total: number; color: string
}) {
  const pct = total > 0 ? Math.min((value / total) * 100, 100) : 0
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ color: D2.navy, fontSize: 11, fontWeight: 600 }}>{label}</span>
        <span style={{ color, fontSize: 13, fontWeight: 700,
          fontFamily: 'Calibri, sans-serif' }}>{fmtShort(value)}</span>
      </div>
      <div style={{ height: 7, borderRadius: 4, background: '#D9D9D9', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4 }} />
      </div>
    </div>
  )
}

// ─── Progress Bar Component ───────────────────────────────────────────────────

function DualBar({ completed, active, notStarted, total, label }: {
  completed: number; active: number; notStarted: number; total: number; label: string
}) {
  const { t } = useTranslation()
  if (total === 0) return null
  const doneW   = Math.round((completed / total) * 100)
  const activeW = Math.round((active    / total) * 100)
  const remW    = 100 - doneW - activeW
  return (
    <div style={{ marginBottom: 4 }}>
      <div style={{ fontSize: 9, color: D2.navy, fontWeight: 600, marginBottom: 2 }}>{label}</div>
      <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: '#E0E0E0', width: '100%' }}>
        {doneW > 0   && <div style={{ width: `${doneW}%`,   background: D2.statusGreen, transition: 'width 0.3s' }} title={`Done: ${completed}`} />}
        {activeW > 0 && <div style={{ width: `${activeW}%`, background: D2.statusAmber, transition: 'width 0.3s' }} title={`Active: ${active}`} />}
        {remW > 0    && <div style={{ width: `${remW}%`,    background: '#D0D0D0' }} title={`Not started: ${notStarted}`} />}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
        <span style={{ fontSize: 8, color: D2.statusGreen }}>{completed} {t('dashboard.table.done')}</span>
        {active > 0 && <span style={{ fontSize: 8, color: D2.statusAmber }}>{active} {t('dashboard.table.active')}</span>}
        <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>{notStarted} {t('dashboard.table.left')}</span>
      </div>
    </div>
  )
}

function CostBar({ ac, bac, currency }: { ac: number; bac: number; currency: string }) {
  const { t } = useTranslation()
  if (bac === 0) return null
  const spentW = Math.min(Math.round((ac / bac) * 100), 100)
  const remW   = 100 - spentW
  return (
    <div>
      <div style={{ fontSize: 9, color: D2.navy, fontWeight: 600, marginBottom: 2 }}>{t('dashboard.kpi.cost')}</div>
      <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: '#E0E0E0' }}>
        {spentW > 0 && <div style={{ width: `${spentW}%`, background: D2.chartActual }} title={`AC: ${fmtShort(ac)}`} />}
        {remW   > 0 && <div style={{ width: `${remW}%`,   background: D2.chartRemaining }} title={`Remaining: ${fmtShort(bac - ac)}`} />}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
        <span style={{ fontSize: 8, color: D2.orange }}>{currency} {fmtShort(ac)} {t('dashboard.table.spent')}</span>
        <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>{currency} {fmtShort(bac)} BAC</span>
      </div>
    </div>
  )
}

function ChartLegend() {
  const { t } = useTranslation()
  const items = [
    { color: D2.chartPlanned, label: 'BCWS (PV)' },
    { color: D2.chartEarned, label: 'BCWP (EV)' },
    { color: D2.chartActual, label: 'ACWP (AC)' },
  ]
  return (
    <div style={{ display: 'flex', gap: 14 }}>
      {items.map(item => (
        <span key={item.label} style={{ color: 'white', fontSize: 11, display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 16, height: 2, background: item.color, display: 'inline-block', borderRadius: 1 }}></span>
          {item.label}
        </span>
      ))}
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

function PortfolioOverviewPage() {
  const router = useRouter()
  const { isLive } = useDataSource()
  const { t } = useTranslation()
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  const [data, setData]           = useState<DashData | null>(null)
  const [loading, setLoading]     = useState(true)
  const [isDemo, setIsDemo]       = useState(false)
  const [bridgeOffline, setBridgeOffline] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [shownEps, setShownEps]       = useState<Set<string>>(new Set())
  const [shownGroups, setShownGroups] = useState<Set<string>>(new Set())
  const [scurveData, setScurveData]   = useState<ScurvePoint[]>([])

  useEffect(() => {
    setLoading(true)
    setBridgeOffline(false)
    setData(null)   // always reset so stale upload data doesn't show in live mode

    if (isLive) {
      if (shownEps.size === 0) { setLoading(false); return }
      const epsQ = encodeURIComponent(Array.from(shownEps).join(','))
      Promise.all([
        fetch(`/api/live?endpoint=portfolio&eps=${epsQ}`).then(r => r.json()),
        fetch(`/api/live?endpoint=projects&eps=${epsQ}`).then(r => r.json()),
      ])
        .then(([portData, projData]) => {
          if (portData.bridgeOffline || portData.error) {
            setBridgeOffline(true); setLoading(false); return
          }
          const projects = (projData.projects || []).map((p: any) => ({
            id:             p.projectId,
            projectId:      p.projectId,
            projectName:    p.projectName,
            projectTitle:   p.projectTitle || p.projectName,
            contractor:     p.contractor || '',
            projectManager: p.projectManager || '',
            epsId:          p.epsId || '',
            dataDate:       p.dataDate,
            bac:            p.bac,
            bcwp:           p.bcwp,
            ac:             p.ac,
            spi:            p.spi,
            cpi:            p.cpi,
            pctComplete:    p.pctComplete,
            delayDays:      p.delayDays,
            delayStatus:    p.delayStatus,
            activityCount:  p.activityCount,
            completeCount:  p.completeCount || 0,
            activeCount:    p.activeCount || 0,
            notStartedCount: p.notStartedCount || 0,
            criticalCount:  p.criticalCount,
            dcmaScore:      0,
            currency:       p.currency || 'SAR',
            isBaseline:     false,
            rag:            p.rag,
          }))
          setSelectedIds(new Set(projects.map((p: any) => String(p.projectId))))
          setScurveData([])
          setData({
            portfolio: portData.portfolio,
            projects,
            scurve: [],
          })
          setIsDemo(false)
          setLoading(false)
        })
        .catch(() => { setBridgeOffline(true); setLoading(false) })

    } else {
      if (shownGroups.size === 0) { setLoading(false); return }
      fetch(`/api/portfolio/kpis?group=${encodeURIComponent(Array.from(shownGroups).join(','))}`)
        .then(r => r.json())
        .then(d => {
          setData(d)
          setScurveData(d.scurve || [])
          setIsDemo(!d?.projects?.[0]?.id)
          setLoading(false)
        })
        .catch(() => setLoading(false))
    }
  }, [isLive, shownEps, shownGroups])

  // Re-fetch scurve filtered to selected projects (upload mode only)
  useEffect(() => {
    if (isLive || !data) return
    const ids = data.projects
      .filter((p: any) => selectedIds.has(String(p.projectId)) && p.id)
      .map((p: any) => p.id)
    if (ids.length === 0) { setScurveData([]); return }
    fetch(`/api/portfolio/scurve?ids=${ids.join(',')}`)
      .then(r => r.json())
      .then(d => setScurveData(d.scurve || []))
      .catch(() => {})
  }, [selectedIds, isLive, data])

  const selector = (
    <div style={{ padding: '16px 24px 0' }}>
      <EpsSelector
        mode={isLive ? 'live' : 'upload'}
        shown={isLive ? shownEps : shownGroups}
        onChange={next => (isLive ? setShownEps(next) : setShownGroups(next))}
      />
    </div>
  )

  if (loading) return (
    <>
      {selector}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
        <div className="w-8 h-8 border-2 rounded-full animate-spin"
          style={{ borderColor: '#D9D9D9', borderTopColor: D2.green }} />
      </div>
    </>
  )
  // Bridge offline — show message instead of blank page
  if (!data && bridgeOffline) return (
    <div style={{ padding: 32 }}>
      <div style={{ marginBottom: 16, marginLeft: -8, marginRight: -8 }}>
        <EpsSelector
          mode={isLive ? 'live' : 'upload'}
          shown={isLive ? shownEps : shownGroups}
          onChange={next => (isLive ? setShownEps(next) : setShownGroups(next))}
        />
      </div>
      <div style={{ background: '#FEF2F2', border: `1px solid ${D2.red}`,
        borderRadius: 8, padding: 24, maxWidth: 600 }}>
        <div style={{ color: D2.red, fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
          ⚠ Bridge not reachable
        </div>
        <p style={{ color: D2.navy, fontSize: 13, marginBottom: 12 }}>
          The XPMO AI bridge cannot be reached at <strong>bridge.xpmoai.com</strong>.
          Make sure both are running on your machine:
        </p>
        <code style={{ display: 'block', background: '#f5f5f5', padding: '8px 12px',
          borderRadius: 4, fontSize: 12, marginBottom: 6 }}>
          node C:\Projects\xpmoai\bridge\bridge.js
        </code>
        <code style={{ display: 'block', background: '#f5f5f5', padding: '8px 12px',
          borderRadius: 4, fontSize: 12 }}>
          cloudflared tunnel run --protocol http2 xpmo-bridge
        </code>
        <button onClick={() => window.location.reload()}
          style={{ marginTop: 16, background: D2.green, color: 'white', border: 'none',
            borderRadius: 4, padding: '8px 20px', fontWeight: 700, cursor: 'pointer' }}>
          Retry
        </button>
      </div>
    </div>
  )

  if (!data) return (
    <>
      {selector}
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        Select a group above and press <strong>Show</strong> to load its data.
      </div>
    </>
  )

  const { portfolio: rawP, projects } = data
  const cur = rawP.currency || 'SAR'

  // Recalculate portfolio KPIs from selected projects
  const sel = selectedIds.size > 0
    ? projects.filter(proj => selectedIds.has(String(proj.projectId)))
    : projects

  const selBAC  = sel.reduce((s, x) => s + x.bac,  0) || rawP.bac
  const selBCWP = sel.reduce((s, x) => s + x.bcwp, 0)
  const selAC   = sel.reduce((s, x) => s + x.ac,   0) || rawP.ac
  const selActs = sel.reduce((s, x) => s + x.activityCount, 0) || rawP.activityCount
  const selEAC  = selAC > 0 && selBCWP > 0 ? selBAC / (selBCWP / selAC) : selBAC
  const selCPI  = selAC > 0 ? selBCWP / selAC : rawP.cpi
  const selSPI  = rawP.spi
  const selHealth = Math.round(Math.min(selCPI * 100, 100))

  const p = {
    ...rawP,
    projectCount:  sel.length,
    activityCount: selActs,
    bac:  selBAC,  bcwp: selBCWP, bcws: selBCWP,
    ac:   selAC,   eac:  selEAC,
    vac:  selBAC - selEAC,
    sv:   0,  cv: selBCWP - selAC,
    spi:  selSPI,  cpi:  selCPI,
    pctComplete: selBAC > 0 ? (selBCWP / selBAC) * 100 : 0,
    healthScore: selHealth,
  }

  const hc  = p.healthScore >= 80 ? D2.statusGreen : p.healthScore >= 60 ? D2.statusAmber : D2.statusRed

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>

      <EpsSelector
        mode={isLive ? 'live' : 'upload'}
        shown={isLive ? shownEps : shownGroups}
        onChange={next => (isLive ? setShownEps(next) : setShownGroups(next))}
      />

      {/* Demo / Live banner */}
      {bridgeOffline && (
        <div style={{ background: '#FEF2F2', border: `1px solid ${D2.red}`,
          borderRadius: 7, padding: '9px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: D2.red, fontSize: 13, fontWeight: 600 }}>
            ⚠ Bridge offline — start the bridge on your machine then switch to Live mode
          </span>
          <code style={{ fontSize: 11, color: D2.navy, background: '#f5f5f5',
            padding: '2px 8px', borderRadius: 3 }}>
            node C:\Projects\xpmoai\bridge\bridge.js
          </code>
        </div>
      )}

      {isDemo ? (
        <div style={{ background: '#FFF8E7', border: `1px solid ${D2.statusAmber}`,
          borderRadius: 7, padding: '9px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: D2.statusAmber, fontSize: 13, fontWeight: 600 }}>
            {t('dashboard.demoWarning')}
          </span>
          <button onClick={() => router.push('/dashboard/upload')}
            style={{ background: D2.statusAmber, color: 'white', border: 'none',
              borderRadius: 4, padding: '5px 14px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
            {t('dashboard.uploadNow')}
          </button>
        </div>
      ) : (
        <div style={{ background: '#F0F7F0', border: `1px solid ${D2.statusGreen}`,
          borderRadius: 7, padding: '9px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: D2.statusGreen, fontSize: 13, fontWeight: 600 }}>
            ✓ {p.projectCount} {p.projectCount !== 1 ? t('dashboard.approvedProjectsPlural') : t('dashboard.approvedProjects')} ·
            {t('dashboard.dataDate')}: {fmtDate(p.dataDate)} ·
            {p.activityCount.toLocaleString()} {t('dashboard.activities')}
          </span>
          <button onClick={() => router.push('/dashboard/directory')}
            style={{ background: D2.statusGreen, color: 'white', border: 'none',
              borderRadius: 4, padding: '5px 14px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
            {t('dashboard.scheduleDirectory')}
          </button>
        </div>
      )}

      {/* Title bar */}
      <div style={{ background: D2.green, borderRadius: 6, padding: isMobile ? '10px 12px' : '12px 20px',
        display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', justifyContent: 'space-between',
        flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 0 }}>
        <div>
          <div style={{ color: 'white', fontSize: 11, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 3 }}>{t('dashboard.module')}</div>
          <div style={{ color: 'white', fontSize: isMobile ? 16 : 22, fontWeight: 700,
            fontFamily: 'Calibri, sans-serif' }}>{t('dashboard.title')}</div>
          <div style={{ color: 'white', fontSize: 12, marginTop: 3, opacity: 0.9 }}>
            {p.projectCount} {t('dashboard.projects')} · {(p.activityCount / 1000).toFixed(0)}K {t('dashboard.activities')} ·
            {t('dashboard.dataDate')}: {fmtDate(p.dataDate)}
          </div>
        </div>
        <button onClick={() => router.push('/dashboard/upload')}
          style={{ background: 'white', color: D2.darkGreen, border: 'none',
            borderRadius: 4, padding: '7px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
          {t('dashboard.uploadSchedule')}
        </button>
      </div>

      {/* ── Row 1: KPI strip ── */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(4, 1fr)' : 'repeat(7, 1fr)', gap: isMobile ? 6 : 8 }}>
        <KpiTile label={t('dashboard.kpi.bac')}  value={fmtShort(p.bac)}  valueColor={D2.navy}   sub={cur} />
        <KpiTile label={t('dashboard.kpi.bcwp')} value={fmtShort(p.bcwp)} valueColor={D2.orange} sub={t('dashboard.kpi.earnedValue')} />
        <KpiTile label={t('dashboard.kpi.bcws')} value={fmtShort(p.bcws)} valueColor={D2.blue}   sub={t('dashboard.kpi.plannedValue')} />
        <KpiTile label={t('dashboard.kpi.ac')}   value={fmtShort(p.ac)}   valueColor={D2.orange} sub={t('dashboard.kpi.actualCost')} />
        <KpiTile label={t('dashboard.kpi.eac')}  value={fmtShort(p.eac)}  valueColor={D2.red}    sub={t('dashboard.kpi.forecastFinal')} />
        <KpiTile label={t('dashboard.kpi.spi')}  value={p.spi.toFixed(3)} valueColor={spiColor(p.spi)} sub={t('dashboard.kpi.schedule')} />
        <KpiTile label={t('dashboard.kpi.cpi')}  value={p.cpi.toFixed(3)} valueColor={spiColor(p.cpi)} sub={t('dashboard.kpi.cost')} />
      </div>

      {/* ── Row 2: Health + Budget + Performance ── */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '180px 1fr 260px', gap: 12 }}>

        {/* Health Gauge */}
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8,
          padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div style={{ background: D2.darkGreen, borderRadius: 4, padding: '4px 10px',
            width: '100%', textAlign: 'center' }}>
            <span style={{ color: 'white', fontSize: 10, fontWeight: 700,
              textTransform: 'uppercase' }}>{t('dashboard.health.title')}</span>
          </div>
          <Gauge value={p.healthScore} color={hc} />
          <span style={{ color: hc, fontWeight: 700, fontSize: 12 }}>
{p.healthScore >= 80 ? t('dashboard.health.healthy') : p.healthScore >= 60 ? t('dashboard.health.atRisk') : t('dashboard.health.critical')}
          </span>
          <div style={{ width: '100%', marginTop: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10,
              color: D2.navy, fontWeight: 600, marginBottom: 2 }}>
              <span>{t('dashboard.health.progress')}</span>
              <span>{p.pctComplete.toFixed(1)}%</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: '#D9D9D9', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(p.pctComplete, 100)}%`, height: '100%',
                background: D2.green, borderRadius: 3 }} />
            </div>
          </div>
        </div>

        {/* Budget Intelligence */}
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8,
          padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ background: D2.darkGreen, borderRadius: 4, padding: '4px 10px' }}>
            <span style={{ color: 'white', fontSize: 10, fontWeight: 700,
              textTransform: 'uppercase' }}>{t('dashboard.budget.title')} · {cur}</span>
          </div>
          <BudgetBar label={t('dashboard.budget.bac')}  value={p.bac}  total={p.bac} color={D2.navy} />
          <BudgetBar label={t('dashboard.budget.bcwp')} value={p.bcwp} total={p.bac} color={D2.orange} />
          <BudgetBar label={t('dashboard.budget.bcws')} value={p.bcws} total={p.bac} color={D2.blue} />
          <BudgetBar label={t('dashboard.budget.ac')}   value={p.ac}   total={p.bac} color={D2.orange} />
          <BudgetBar label={t('dashboard.budget.eac')}  value={p.eac}  total={p.bac} color={D2.red} />
          <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
            <div style={{
              flex: 1, background: p.vac >= 0 ? 'rgba(25,107,36,0.08)' : 'rgba(192,0,0,0.08)',
              border: `1px solid ${p.vac >= 0 ? D2.statusGreen : D2.red}`,
              borderRadius: 5, padding: '6px 10px', textAlign: 'center' }}>
              <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700 }}>VAC</div>
              <div style={{ color: p.vac >= 0 ? D2.statusGreen : D2.red, fontSize: 14,
                fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>
                {p.vac >= 0 ? '+' : ''}{fmtShort(p.vac)}
              </div>
              <div style={{ color: D2.navy, fontSize: 10 }}>
                {p.vac >= 0 ? t('dashboard.budget.underBudget') : t('dashboard.budget.overBudget')}
              </div>
            </div>
            <div style={{ flex: 1, background: 'rgba(14,40,65,0.06)',
              border: '1px solid var(--border)', borderRadius: 5, padding: '6px 10px', textAlign: 'center' }}>
              <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700 }}>CV</div>
              <div style={{ color: p.cv >= 0 ? D2.statusGreen : D2.red, fontSize: 14,
                fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>
                {p.cv >= 0 ? '+' : ''}{fmtShort(p.cv)}
              </div>
              <div style={{ color: D2.navy, fontSize: 10 }}>{t('dashboard.budget.costVariance')}</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(14,40,65,0.06)',
              border: '1px solid var(--border)', borderRadius: 5, padding: '6px 10px', textAlign: 'center' }}>
              <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700 }}>SV</div>
              <div style={{ color: p.sv >= 0 ? D2.statusGreen : D2.red, fontSize: 14,
                fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>
                {p.sv >= 0 ? '+' : ''}{fmtShort(p.sv)}
              </div>
              <div style={{ color: D2.navy, fontSize: 10 }}>{t('dashboard.budget.scheduleVariance')}</div>
            </div>
          </div>
        </div>

        {/* Performance Indices */}
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8,
          padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ background: D2.darkGreen, borderRadius: 4, padding: '4px 10px' }}>
            <span style={{ color: 'white', fontSize: 10, fontWeight: 700,
              textTransform: 'uppercase' }}>{t('dashboard.performance.title')}</span>
          </div>
          {[
            { label: t('dashboard.performance.spi'), value: p.spi, color: D2.blue },
            { label: t('dashboard.performance.cpi'), value: p.cpi, color: spiColor(p.cpi) },
          ].map(idx => (
            <div key={idx.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: D2.navy, fontSize: 11, fontWeight: 600 }}>{idx.label}</span>
                <span style={{ color: idx.color, fontSize: 20, fontWeight: 700,
                  fontFamily: 'Calibri, sans-serif' }}>{idx.value.toFixed(3)}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: '#D9D9D9', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(idx.value / 1.5, 1) * 100}%`,
                  height: '100%', background: idx.color, borderRadius: 4 }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                <span style={{ color: D2.navy, fontSize: 10 }}>0</span>
                <span style={{ color: D2.statusGreen, fontSize: 10, fontWeight: 700 }}>1.0 ✓</span>
                <span style={{ color: D2.navy, fontSize: 10 }}>1.5</span>
              </div>
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 2 }}>
            <div style={{ background: 'white', border: '1px solid var(--border)', borderRadius: 5,
              padding: '8px 6px', textAlign: 'center' }}>
              <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, marginBottom: 2 }}>{t('dashboard.performance.projects')}</div>
              <div style={{ color: D2.blue, fontSize: 18, fontWeight: 700,
                fontFamily: 'Calibri, sans-serif' }}>{p.projectCount}</div>
            </div>
            <div style={{ background: 'white', border: '1px solid var(--border)', borderRadius: 5,
              padding: '8px 6px', textAlign: 'center' }}>
              <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, marginBottom: 2 }}>{t('dashboard.performance.activities')}</div>
              <div style={{ color: D2.blue, fontSize: 18, fontWeight: 700,
                fontFamily: 'Calibri, sans-serif' }}>
                {(p.activityCount / 1000).toFixed(0)}K
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 3: Main Actions (live) / Combined S-Curve (upload) ── */}
      {isLive ? (
        <div style={{ background: SCURVE_THEME.background, border: '1px solid #263746',
          borderRadius: 8, padding: 16 }}>
          <div style={{ background: D2.green, borderRadius: 4, padding: '6px 14px',
            marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ color: 'white', fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>
              Main Actions
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(5, 1fr)', gap: 10 }}>
            {[
              { icon: '▦', label: 'Executive Dashboard', sub: 'Portfolio command center', href: '/dashboard/executive' },
              { icon: '📈', label: 'S-Curves', sub: 'Per-project PV/EV/AC curves', href: '/dashboard/scurves' },
              { icon: '⬆', label: 'Upload Schedule', sub: 'XER / XML to your workspace', href: '/dashboard/upload' },
              { icon: '⚠', label: 'Risk Center', sub: 'Delays and exposure', href: '/dashboard/risk' },
              { icon: '✦', label: 'AI Advisor', sub: 'Insights and recommendations', href: '/dashboard/advisor' },
            ].map(a => (
              <div key={a.href} onClick={() => router.push(a.href)} style={{
                background: 'white', border: '1px solid var(--border)', borderRadius: 8,
                padding: '14px 12px', cursor: 'pointer', display: 'flex',
                flexDirection: 'column', gap: 4, transition: 'border-color .15s',
              }}
                onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = D2.green }}
                onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = '#D9D9D9' }}>
                <span style={{ fontSize: 18, color: D2.green }}>{a.icon}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: D2.navy }}>{a.label}</span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{a.sub}</span>
              </div>
            ))}
          </div>
        </div>
      ) : scurveData.length > 0 ? (
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)',
          borderRadius: 8, padding: 16 }}>
          <div style={{ background: D2.green, borderRadius: 4, padding: '6px 14px',
            marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ color: 'white', fontSize: 12, fontWeight: 700,
              textTransform: 'uppercase' }}>
              {t('dashboard.curve.title')} — {t('dashboard.curve.cumulative')} {selectedIds.size < projects.length ? `(${selectedIds.size} ${t('dashboard.curve.selected')})` : t('dashboard.curve.portfolioLevel')}
            </span>
            {!isMobile && <ChartLegend />}
          </div>
          <ResponsiveContainer width="100%" height={360}>
            <AreaChart data={scurveData} margin={{ top: 14, right: 24, left: 38, bottom: 36 }}>
              <defs>
                <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={D2.chartPlanned}        stopOpacity={0.15} />
                  <stop offset="95%" stopColor={D2.chartPlanned}        stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gE" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={D2.chartEarned} stopOpacity={0.15} />
                  <stop offset="95%" stopColor={D2.chartEarned} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={D2.chartActual}      stopOpacity={0.15} />
                  <stop offset="95%" stopColor={D2.chartActual}      stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={SCURVE_THEME.grid} strokeDasharray="4 4" />
              <XAxis dataKey="month" tick={SCURVE_AXIS_TICK}
                axisLine={{ stroke: SCURVE_THEME.grid }} tickLine={false} angle={-35} textAnchor="end" height={58} interval="preserveStartEnd" />
              <YAxis tick={SCURVE_AXIS_TICK} width={70}
                axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}M`} />
              <Tooltip contentStyle={SCURVE_THEME.tooltip}
                formatter={(v: any, n: any) => [`${cur} ${v}M`, n]} />
              <Area type="monotone" dataKey="planned" name="BCWS (PV)"
                stroke={SCURVE_THEME.planned} strokeWidth={3} fill="transparent" dot={false} />
              <Area type="monotone" dataKey="earned" name="BCWP (EV)"
                stroke={SCURVE_THEME.earned} strokeWidth={3} fill="transparent" dot={false} />
              <Area type="monotone" dataKey="actual" name="ACWP (AC)"
                stroke={SCURVE_THEME.actual} strokeWidth={3} fill="transparent" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}

      {/* Row 4: Project List */}
      <div>
        <div style={{ background: D2.green, borderRadius: 6, padding: '8px 16px', marginBottom: 10,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: 'white', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {t('dashboard.table.title')} — {selectedIds.size}/{projects.length} {t('dashboard.table.selected')} · {t('dashboard.table.clickDrill')}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setSelectedIds(new Set(projects.map(proj => String(proj.projectId))))}
              style={{ background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none', borderRadius: 3, padding: '3px 10px', fontSize: 11, cursor: 'pointer' }}>
              {t('common.selectAll')}
            </button>
            <button onClick={() => setSelectedIds(new Set())}
              style={{ background: 'rgba(255,255,255,0.1)', color: 'white', border: 'none', borderRadius: 3, padding: '3px 10px', fontSize: 11, cursor: 'pointer' }}>
              {t('common.clear')}
            </button>
          </div>
        </div>
        <div style={{ borderRadius: 6, overflow: 'hidden', border: `1px solid ${D2.green}` }}>
          {isMobile && (
            <div style={{ background: D2.darkGreen, padding: '4px 10px', fontSize: 10, color: 'rgba(255,255,255,0.7)', textAlign: 'center' }}>
              ← Scroll sideways to see all columns →
            </div>
          )}
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: isMobile ? 700 : undefined }}>
            <thead>
              <tr style={{ background: D2.green }}>
                {['', t('dashboard.table.project'), t('dashboard.table.dataDate'), t('dashboard.table.bac'), t('dashboard.table.spi'), t('dashboard.table.cpi'), t('dashboard.table.dcma'), t('dashboard.table.activities'), t('dashboard.table.progressCost')].map(h => (
                  <th key={h} style={{ color: 'white', fontWeight: 700, padding: '8px 10px', textAlign: 'left', fontSize: 11, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((proj, i) => {
                const rc = ragColor(proj.rag)
                return (
                  <tr key={proj.id || i}
                    onClick={() => isLive
                      ? router.push(`/dashboard/projects?live=1&projectId=${proj.projectId}`)
                      : proj.id && router.push(`/dashboard/projects?snapshot=${proj.id}`)
                    }
                    style={{ background: i % 2 === 0 ? 'white' : D2.lightGrey, borderBottom: '1px solid var(--border)', cursor: proj.id ? 'pointer' : 'default' }}
                    onMouseEnter={e => { if (proj.id) (e.currentTarget as HTMLElement).style.background = D2.lightGreen }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = i % 2 === 0 ? 'white' : D2.lightGrey }}
                  >
                    <td style={{ padding: '9px 8px', width: 28 }} onClick={e => e.stopPropagation()}>
                      <input type="checkbox"
                        checked={selectedIds.has(String(proj.projectId))}
                        onChange={e => {
                          const next = new Set(selectedIds)
                          if (e.target.checked) next.add(String(proj.projectId))
                          else next.delete(String(proj.projectId))
                          setSelectedIds(next)
                        }}
                        style={{ cursor: 'pointer', width: 14, height: 14, accentColor: D2.green }}
                      />
                    </td>
                    <td style={{ padding: '9px 10px', minWidth: 180 }}>
                      <div style={{ color: D2.navy, fontWeight: 700, fontSize: 12 }}>
                        {proj.projectTitle !== proj.projectName ? proj.projectTitle : proj.projectName}
                      </div>
                      <div style={{ color: D2.green, fontSize: 10, fontWeight: 600, marginTop: 1 }}>{proj.projectName}</div>
                      {proj.contractor && <div style={{ color: 'var(--text-muted)', fontSize: 9, marginTop: 2 }}>🏗 {proj.contractor}</div>}
                      {proj.projectManager && <div style={{ color: 'var(--text-muted)', fontSize: 9, marginTop: 1 }}>👤 PM: {proj.projectManager}</div>}
                    </td>
                    <td style={{ padding: '9px 10px', color: D2.navy, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtDate(proj.dataDate)}</td>
                    <td style={{ padding: '9px 10px', color: D2.navy, fontWeight: 700, fontFamily: 'Calibri, sans-serif', whiteSpace: 'nowrap', fontSize: 11 }}>{fmtShort(proj.bac)}</td>
                    <td style={{ padding: '9px 10px', fontWeight: 700, fontSize: 13, fontFamily: 'Calibri, sans-serif', color: spiColor(proj.spi) }}>{proj.spi.toFixed(3)}</td>
                    <td style={{ padding: '9px 10px', fontWeight: 700, fontSize: 13, fontFamily: 'Calibri, sans-serif', color: spiColor(proj.cpi) }}>{proj.cpi.toFixed(3)}</td>
                    <td style={{ padding: '9px 10px', fontWeight: 700, fontSize: 11, color: dcmaColor(proj.dcmaScore) }}>{proj.dcmaScore.toFixed(0)}/100</td>
                    <td style={{ padding: '9px 10px', color: D2.navy, fontWeight: 600, fontSize: 11 }}>{proj.activityCount.toLocaleString()}</td>
                    <td style={{ padding: '9px 10px', minWidth: 160 }}>
                      <DualBar
                        completed={proj.completeCount}
                        active={proj.activeCount}
                        notStarted={proj.notStartedCount || Math.max(0, proj.activityCount - proj.completeCount - proj.activeCount)}
                        total={proj.activityCount}
                        label={t('dashboard.kpi.schedule')}
                      />
                      {proj.bac > 0 && (
                        <CostBar ac={proj.ac} bac={proj.bac} currency={proj.currency} />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>

    </div>
  )
}

export default function DashboardHomePage() {
  const router = useRouter()
  useEffect(() => { router.replace('/workspace/executive') }, [router])
  return <div className="grid min-h-screen place-items-center text-sm font-semibold text-slate-600">Opening Portfolio Dashboard…</div>
}


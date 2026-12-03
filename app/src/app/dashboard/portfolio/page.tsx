'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useTranslation } from '@/lib/i18n'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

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
  chartPlanned:   '#2D5A27',
  chartEarned:    '#8B1A1A',
  chartActual:    '#1F4E79',
  chartRemaining: '#237B8B',
  todayLine:      '#6B7280',
}

interface Snapshot {
  id: number; file_name: string; project_id: string; project_name: string
  data_date: string; planned_start: string; scheduled_finish: string
  bac: number; bcwp: number; bcws: number; ac: number
  spi: number; cpi: number; activity_count: number
  complete_count: number; active_count: number; not_started_count: number
  milestone_count: number; critical_count: number; dcma_score: number
  delay_days: number; delay_status: string; cost_source: string
  cost_pattern: string; has_actuals: boolean; has_costs: boolean
  is_baseline: boolean; currency: string; created_at: string
}

function fmt(n: number, cur = 'USD') {
  if (!n || isNaN(n)) return `${cur} 0`
  if (n >= 1e9) return `${cur} ${(n/1e9).toFixed(2)}B`
  if (n >= 1e6) return `${cur} ${(n/1e6).toFixed(1)}M`
  if (n >= 1e3) return `${cur} ${(n/1e3).toFixed(0)}K`
  return `${cur} ${n.toLocaleString()}`
}

function cpiColor(v: number) { return v >= 1.0 ? D2.statusGreen : D2.red }
function dcmaColor(s: number) { return s >= 80 ? D2.statusGreen : s >= 60 ? D2.statusAmber : D2.statusRed }
function barColor(spi: number) { return spi >= 1.0 ? D2.statusGreen : spi >= 0.85 ? D2.statusAmber : D2.statusRed }

function KpiTile({ label, value, valueColor }: { label: string; value: string; valueColor: string }) {
  return (
    <div style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
      <div style={{ background: D2.darkGreen, padding: '6px 10px', textAlign: 'center' }}>
        <span style={{ color: 'white', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{ background: D2.lightGrey, padding: '12px 10px', textAlign: 'center' }}>
        <span style={{ color: valueColor, fontSize: 22, fontWeight: 700, fontFamily: 'Calibri, sans-serif', lineHeight: 1 }}>{value}</span>
      </div>
    </div>
  )
}

export default function PortfolioPage() {
  const router = useRouter()
  const [snapshots, setSnapshots]         = useState<Snapshot[]>([])
  const [loading, setLoading]             = useState(true)
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null)
  const [view, setView]                   = useState<'table' | 'cards'>('table')
  const { data: session } = useSession()
  const canDelete = (session?.user as any)?.role === 'admin' || (session?.user as any)?.role === 'reviewer'
  const { t } = useTranslation()

  useEffect(() => {
    fetch('/api/portfolio/snapshots')
      .then(r => r.json())
      .then(d => { setSnapshots(d.snapshots || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const handleDelete = async (id: number) => {
    await fetch(`/api/portfolio/snapshots?id=${id}`, { method: 'DELETE' })
    setSnapshots(s => s.filter(x => x.id !== id))
    setDeleteConfirm(null)
  }

  const handleSelect = (id: number) => router.push(`/dashboard/projects?snapshot=${id}`)

  const liveSnaps  = snapshots.filter(s => !s.is_baseline)
  const totalBAC   = liveSnaps.reduce((s, x) => s + Number(x.bac),  0)
  const totalBCWP  = liveSnaps.reduce((s, x) => s + Number(x.bcwp), 0)
  const totalAC    = liveSnaps.reduce((s, x) => s + Number(x.ac),   0)
  const totalBCWS  = liveSnaps.reduce((s, x) => s + Number(x.bcws), 0)
  const portSPI    = totalBCWS > 0 ? totalBCWP / totalBCWS : 0
  const portCPI    = totalAC   > 0 ? totalBCWP / totalAC   : 0

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 256 }}>
      <div className="w-8 h-8 border-2 border-white/10 border-t-white/60 rounded-full animate-spin" />
    </div>
  )

  const chartData = snapshots
    .filter(s => Number(s.bac) > 0)
    .map(s => ({
      name: (s.project_name || s.project_id || s.file_name).slice(0, 18),
      bac:  Math.round(Number(s.bac) / 1_000_000),
      spi:  Number(s.spi),
    }))

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Title bar */}
      <div style={{ background: D2.green, borderRadius: 6, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ color: 'white', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>{t('portfolio.module01')}</div>
          <div style={{ color: 'white', fontSize: 20, fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>{t('portfolio.portfolioManager')}</div>
          <div style={{ color: 'white', fontSize: 13, marginTop: 3, opacity: 0.9 }}>
            {snapshots.length} snapshots · {liveSnaps.length} live · {snapshots.length - liveSnaps.length} baselines
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setView(v => v === 'table' ? 'cards' : 'table')}
            style={{ background: D2.darkGreen, color: 'white', border: 'none', borderRadius: 4, padding: '7px 14px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
{view === 'table' ? t('portfolio.cardsView') : t('portfolio.tableView')}
          </button>
          <button onClick={() => router.push('/dashboard/upload')}
            style={{ background: 'white', color: D2.darkGreen, border: 'none', borderRadius: 4, padding: '7px 14px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
{t('portfolio.uploadNew')}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {liveSnaps.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
          <KpiTile label={t('portfolio.portfolioBAC')}  value={fmt(totalBAC,  'USD')} valueColor={D2.navy} />
          <KpiTile label={t('portfolio.earnedValue')}   value={fmt(totalBCWP, 'USD')} valueColor={D2.orange} />
          <KpiTile label={t('portfolio.portfolioSPI')}  value={portSPI.toFixed(3)}    valueColor={D2.blue} />
          <KpiTile label={t('portfolio.portfolioCPI')}  value={portCPI.toFixed(3)}    valueColor={cpiColor(portCPI)} />
        </div>
      )}

      {/* Chart */}
      {snapshots.length > 0 && (
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8, padding: 16 }}>
          <div style={{ background: D2.lightGreen, borderRadius: 4, padding: '6px 12px', marginBottom: 12 }}>
            <span style={{ color: D2.navy, fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>{t('portfolio.budgetDistribution')}</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData}>
              <XAxis dataKey="name" tick={{ fill: D2.navy, fontSize: 10, fontWeight: 600 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: D2.navy, fontSize: 10, fontWeight: 600 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}M`} />
              <Tooltip contentStyle={{ background: D2.lightGrey, border: '1px solid #2D5A27', fontSize: 11 }} formatter={(v: any) => [`USD ${v}M`, 'BAC']} />
              <Bar dataKey="bac" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={barColor(entry.spi)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Section banner */}
      <div style={{ background: D2.green, borderRadius: 6, padding: '8px 16px' }}>
        <span style={{ color: 'white', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{t('portfolio.allSnapshots')}</span>
      </div>

      {/* Snapshot list */}
      {snapshots.length === 0 ? (
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8, padding: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 36 }}>📂</div>
          <p style={{ color: D2.navy, fontWeight: 600 }}>{t('portfolio.noSchedules')}</p>
          <button onClick={() => router.push('/dashboard/upload')}
            style={{ background: D2.green, color: 'white', border: 'none', borderRadius: 4, padding: '8px 20px', fontWeight: 700, cursor: 'pointer' }}>
{t('portfolio.uploadFirst')}
          </button>
        </div>
      ) : view === 'table' ? (
        <div style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid #2D5A27' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: D2.green }}>
                {[t('common.project'),t('common.type'),t('common.dataDate'),'BAC','SPI','CPI','DCMA','Delay',t('common.activities'),t('common.actions')].map(h => (
                  <th key={h} style={{ color: 'white', fontWeight: 700, padding: '9px 10px', textAlign: 'left', fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s, i) => (
                <tr key={s.id}
                  style={{ background: i % 2 === 0 ? 'white' : D2.lightGrey, borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                  onClick={() => handleSelect(s.id)}>
                  <td style={{ padding: '9px 10px' }}>
                    <div style={{ color: D2.navy, fontWeight: 700, fontSize: 12 }}>{s.project_name || s.project_id || '—'}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 2 }}>{s.file_name}</div>
                  </td>
                  <td style={{ padding: '9px 10px' }}>
                    <span style={{ background: s.is_baseline ? '#E8F0FA' : '#EDF7ED', color: s.is_baseline ? D2.blue : D2.statusGreen, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                      {s.is_baseline ? '📋 Baseline' : '📊 Live'}
                    </span>
                  </td>
                  <td style={{ padding: '9px 10px', color: D2.navy, fontSize: 11, fontWeight: 600 }}>
                    {s.data_date ? new Date(s.data_date).toISOString().slice(0,10) : '—'}
                  </td>
                  <td style={{ padding: '9px 10px', color: D2.navy, fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>
                    {fmt(Number(s.bac), 'USD')}
                  </td>
                  <td style={{ padding: '9px 10px', color: D2.blue, fontWeight: 700, fontSize: 15, fontFamily: 'Calibri, sans-serif' }}>
                    {s.is_baseline ? '—' : Number(s.spi).toFixed(3)}
                  </td>
                  <td style={{ padding: '9px 10px', fontWeight: 700, fontSize: 15, fontFamily: 'Calibri, sans-serif', color: cpiColor(Number(s.cpi)) }}>
                    {s.is_baseline ? '—' : Number(s.cpi).toFixed(3)}
                  </td>
                  <td style={{ padding: '9px 10px', color: dcmaColor(Number(s.dcma_score)), fontWeight: 700, fontSize: 12 }}>
                    {Number(s.dcma_score).toFixed(0)}/100
                  </td>
                  <td style={{ padding: '9px 10px' }}>
                    <span style={{
                      color: s.delay_status === 'on-time' ? D2.statusGreen : s.delay_status === 'delayed' ? D2.statusRed : s.delay_status === 'at-risk' ? D2.statusAmber : '#666',
                      fontWeight: 700, fontSize: 11
                    }}>
                      {s.delay_status === 'on-time' ? t('portfolio.onTime') : s.delay_status === 'delayed' ? `✖ ${s.delay_days}d ${t('portfolio.delayed','Late')}` : s.delay_status === 'at-risk' ? t('portfolio.atRiskDelay') : t('portfolio.unknown')}
                    </span>
                  </td>
                  <td style={{ padding: '9px 10px', color: D2.navy, fontWeight: 600 }}>
                    {Number(s.activity_count).toLocaleString()}
                  </td>
                  <td style={{ padding: '9px 10px' }} onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => handleSelect(s.id)}
                        style={{ background: D2.statusGreen, color: 'white', border: 'none', borderRadius: 3, padding: '4px 10px', fontSize: 10, fontWeight: 700, cursor: 'pointer' }}>{t('common.view')}</button>
                      {canDelete && <button onClick={() => setDeleteConfirm(s.id)}
                        style={{ background: D2.red, color: 'white', border: 'none', borderRadius: 3, padding: '4px 10px', fontSize: 10, fontWeight: 700, cursor: 'pointer' }}>{t('common.delete','Delete')}</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {snapshots.map(s => (
            <div key={s.id} style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', cursor: 'pointer' }} onClick={() => handleSelect(s.id)}>
              <div style={{ background: D2.darkGreen, padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'white', fontWeight: 700, fontSize: 12 }}>{s.project_name || s.project_id || '—'}</span>
                <span style={{ background: s.is_baseline ? D2.blue : D2.statusGreen, color: 'white', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                  {s.is_baseline ? '📋 Baseline' : '📊 Live'}
                </span>
              </div>
              <div style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                <div>
                  <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>BAC</div>
                  <div style={{ color: D2.navy, fontWeight: 700, fontSize: 13 }}>{fmt(Number(s.bac), 'USD')}</div>
                </div>
                <div>
                  <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Activities</div>
                  <div style={{ color: D2.navy, fontWeight: 700, fontSize: 13 }}>{Number(s.activity_count).toLocaleString()}</div>
                </div>
                <div>
                  <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>SPI</div>
                  <div style={{ color: D2.blue, fontWeight: 700, fontSize: 22, fontFamily: 'Calibri, sans-serif' }}>{s.is_baseline ? '—' : Number(s.spi).toFixed(3)}</div>
                </div>
                <div>
                  <div style={{ color: D2.navy, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>CPI</div>
                  <div style={{ color: cpiColor(Number(s.cpi)), fontWeight: 700, fontSize: 22, fontFamily: 'Calibri, sans-serif' }}>{s.is_baseline ? '—' : Number(s.cpi).toFixed(3)}</div>
                </div>
              </div>
              <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: dcmaColor(Number(s.dcma_score)), fontWeight: 700, fontSize: 11 }}>DCMA {Number(s.dcma_score).toFixed(0)}/100</span>
                <span style={{ color: D2.navy, fontSize: 10, fontWeight: 600 }}>{s.data_date ? new Date(s.data_date).toISOString().slice(0,10) : '—'}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete modal */}
      {deleteConfirm !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: 'white', borderRadius: 8, padding: 24, maxWidth: 380, width: '100%', margin: '0 16px', border: '2px solid #8B1A1A' }}>
            <h3 style={{ color: D2.navy, fontWeight: 700, fontSize: 16, marginBottom: 8 }}>{t('portfolio.deleteTitle')}</h3>
            <p style={{ color: D2.navy, fontSize: 13, marginBottom: 16 }}>{t('portfolio.deleteBody')}</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => handleDelete(deleteConfirm)}
                style={{ flex: 1, background: D2.red, color: 'white', border: 'none', borderRadius: 4, padding: '10px 0', fontWeight: 700, cursor: 'pointer' }}>{t('common.delete','Delete')}</button>
              <button onClick={() => setDeleteConfirm(null)}
                style={{ flex: 1, background: D2.lightGrey, color: D2.navy, border: '1px solid var(--border)', borderRadius: 4, padding: '10px 0', fontWeight: 700, cursor: 'pointer' }}>{t('common.cancel')}</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

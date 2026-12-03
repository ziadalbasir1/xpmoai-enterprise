'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from '@/lib/i18n'
import EpsSelector from '@/components/EpsSelector'

const D2 = {
  green: '#2D5A27', darkGreen: '#1E3D1A', lightGreen: '#CBD8B0',
  navy: '#0E2841', lightGrey: '#F2F2F2', orange: '#237B8B',
  blue: '#1F4E79', red: '#8B1A1A', statusGreen: '#196B24', statusAmber: '#258B88',
  chartPlanned:   '#2D5A27',
  chartEarned:    '#8B1A1A',
  chartActual:    '#1F4E79',
  chartRemaining: '#237B8B',
  todayLine:      '#6B7280',
}
const fmt = (n: number, cur = 'SAR') => {
  if (!n || isNaN(n)) return `${cur} 0`
  if (Math.abs(n) >= 1e9) return `${cur} ${(Math.abs(n)/1e9).toFixed(2)}B`
  if (Math.abs(n) >= 1e6) return `${cur} ${(Math.abs(n)/1e6).toFixed(1)}M`
  return `${cur} ${Math.abs(n).toLocaleString()}`
}
const healthColor = (h: string) =>
  h === 'red' ? D2.red : h === 'amber' ? D2.statusAmber : D2.statusGreen

const ACTION_ICON: Record<string, string> = {
  cost: '💰', schedule: '📅', critical: '🔴', quality: '📋', delay: '⚠️',
}
const ACTION_COLOR: Record<string, string> = {
  cost: D2.orange, schedule: D2.blue, critical: D2.red, quality: D2.statusAmber, delay: D2.red,
}

export default function AdvisorPage() {
  const router = useRouter()
  const [data, setData]               = useState<any>(null)
  const [loading, setLoading]         = useState(true)
  const [selectedProject, setSelectedProject] = useState<any>(null)
  const [expandedAction, setExpandedAction]   = useState<number | null>(null)
  const [shownEps, setShownEps]       = useState<Set<string>>(new Set())
  const [shownGroups, setShownGroups] = useState<Set<string>>(new Set())
  const { t, lang } = useTranslation()

  const load = (snapshotId?: number) => {
    if (!snapshotId && shownEps.size === 0 && shownGroups.size === 0) {
      setData(null); setLoading(false); return
    }
    setLoading(true)
    const sel = `&eps=${encodeURIComponent(Array.from(shownEps).join(','))}&group=${encodeURIComponent(Array.from(shownGroups).join(','))}`
    const url = snapshotId
      ? `/api/portfolio/advisor?snapshot=${snapshotId}&lang=${lang}`
      : `/api/portfolio/advisor?lang=${lang}${sel}`
    fetch(url).then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [shownEps, shownGroups])

  const portfolio = data?.portfolio
  const actions   = data?.urgentActions || []
  const projects  = data?.projects || []
  const positives = data?.positives || []

  const selector = (
    <div style={{ padding: '16px 24px 0' }}>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <EpsSelector mode="live" shown={shownEps} onChange={setShownEps} />
        <EpsSelector mode="upload" shown={shownGroups} onChange={setShownGroups} />
      </div>
    </div>
  )

  if (shownEps.size === 0 && shownGroups.size === 0) return (
    <>
      {selector}
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        Select a group above and press <strong>Show</strong> to run the AI Advisor on it.
      </div>
    </>
  )

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: 40, height: 40, border: `3px solid ${D2.lightGreen}`,
          borderTopColor: D2.green, borderRadius: '50%', animation: 'spin 0.8s linear infinite',
          margin: '0 auto 12px' }} />
        <div style={{ color: D2.darkGreen, fontSize: 13, fontWeight: 600 }}>{t('advisor.loading')}</div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  if (!portfolio && !data?.empty) return (
    <div style={{ padding: 0 }}>
      {selector}
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>🤖</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: D2.navy, marginBottom: 8 }}>{t('advisor.noScheduleData')}</div>
      <div style={{ fontSize: 13 }}>{t('advisor.uploadToEnable')}</div>
      <button onClick={() => router.push('/dashboard/upload')}
        style={{ marginTop: 16, background: D2.green, color: '#fff', border: 'none',
          borderRadius: 4, padding: '8px 20px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
        {t('advisor.uploadScheduleBtn')}
      </button>
      </div>
    </div>
  )

  // ── Project detail view ─────────────────────────────────────────────────
  if (selectedProject) {
    const p = selectedProject
    const pActions = p.actions || []
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 860 }}>
        {/* Back */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={() => { setSelectedProject(null); load() }}
            style={{ background: D2.lightGrey, border: `1px solid var(--border)`, borderRadius: 4,
              padding: '5px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', color: D2.navy }}>
            {t('advisor.portfolioBack')}
          </button>
          <div style={{ fontSize: 11, color: D2.darkGreen, fontWeight: 700,
            letterSpacing: 1, textTransform: 'uppercase' }}>{t('advisor.module')} · {t('advisor.title')}</div>
        </div>

        {/* Project Header */}
        <div style={{ background: D2.green, borderRadius: 8, padding: '16px 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>
{t('advisor.projectAdvisor')}
            </div>
            <div style={{ color: '#fff', fontSize: 20, fontWeight: 700, marginTop: 2 }}>
              {p.projectName}
            </div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 }}>
              {t('advisor.dataDate')}: {p.dataDate ? new Date(p.dataDate).toISOString().slice(0,10) : '—'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            {[
              { label: 'CPI', value: p.cpi > 0 ? p.cpi.toFixed(3) : '—',
                color: p.cpi >= 0.95 ? '#CBD8B0' : p.cpi >= 0.80 ? D2.statusAmber : D2.orange },
              { label: 'SPI', value: p.spi > 0 ? p.spi.toFixed(3) : '—',
                color: p.spi >= 0.95 ? '#CBD8B0' : p.spi >= 0.80 ? D2.statusAmber : D2.orange },
              { label: 'DCMA', value: `${p.dcmaScore}/100`,
                color: p.dcmaScore >= 80 ? '#CBD8B0' : p.dcmaScore >= 60 ? D2.statusAmber : D2.orange },
            ].map(k => (
              <div key={k.label} style={{ textAlign: 'center' }}>
                <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: 700 }}>{k.label}</div>
                <div style={{ color: k.color, fontSize: 18, fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>{k.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* EVM Narrative */}
        {p.evmNarrative && (
          <div style={{ background: '#fff', border: `1px solid ${D2.lightGreen}`,
            borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: D2.darkGreen,
              letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>{t('projects.insights.title')}</div>
            <p style={{ fontSize: 13, color: D2.navy, lineHeight: 1.6, margin: 0 }}>{p.evmNarrative}</p>
          </div>
        )}

        {/* Actions */}
        {pActions.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: D2.darkGreen,
              letterSpacing: 1, textTransform: 'uppercase' }}>{t('advisor.requiredActions')}</div>
            {pActions.map((a: any, i: number) => (
              <div key={i}
                onClick={() => setExpandedAction(expandedAction === i ? null : i)}
                style={{ background: '#fff', border: `1px solid ${ACTION_COLOR[a.type] || '#ddd'}`,
                  borderLeft: `4px solid ${ACTION_COLOR[a.type] || D2.green}`,
                  borderRadius: 8, padding: '12px 16px', cursor: 'pointer',
                  transition: 'box-shadow 0.1s' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 18 }}>{ACTION_ICON[a.type] || '▶'}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, color: D2.navy, fontSize: 13 }}>{a.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{a.detail}</div>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{expandedAction === i ? '▲' : '▼'}</span>
                </div>
                {expandedAction === i && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${D2.lightGreen}` }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: D2.darkGreen,
                      marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      {t('advisor.recommendedAction')}
                    </div>
                    <p style={{ fontSize: 12, color: D2.navy, margin: 0, lineHeight: 1.6 }}>{a.action}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ background: 'rgba(25,107,36,0.07)', border: `1px solid ${D2.statusGreen}`,
            borderRadius: 8, padding: '16px 20px', color: D2.statusGreen, fontWeight: 600, fontSize: 13 }}>
{t('advisor.noUrgentProject')}
            {p.recommendation && <span style={{ fontWeight: 400, color: D2.navy }}> {p.recommendation}</span>}
          </div>
        )}

        {/* KPI Detail */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          {[
            { label: 'BAC',  value: fmt(p.bac,  p.currency), color: D2.navy },
            { label: 'EAC',  value: fmt(p.eac,  p.currency), color: p.eac > p.bac ? D2.red : D2.statusGreen },
            { label: t('advisor.kpi.negFloatActs'),  value: p.negFloat  > 0 ? p.negFloat  : '✓ None', color: p.negFloat  > 0 ? D2.red : D2.statusGreen },
            { label: t('projects.insights.criticalChain'), value: p.nearCrit > 0 ? p.nearCrit : '✓ None', color: p.nearCrit > 0 ? D2.statusAmber : D2.statusGreen },
          ].map(k => (
            <div key={k.label} style={{ background: '#fff', border: `1px solid ${D2.lightGreen}`,
              borderRadius: 8, padding: '12px 14px' }}>
              <div style={{ fontSize: 10, color: D2.darkGreen, fontWeight: 700,
                letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>{k.label}</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: k.color }}>{k.value}</div>
            </div>
          ))}
        </div>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )
  }

  // ── Portfolio view ──────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh',
      background: '#F8F9FA', overflow: 'hidden' }}>

      {/* Header */}
      <div style={{ background: D2.green, color: '#fff', padding: '0 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 52, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: 2, opacity: 0.8 }}>{t('advisor.module','MODULE 06')}</span>
          <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.3)' }} />
          <span style={{ fontSize: 16, fontWeight: 700 }}>{t('advisor.title')}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%',
              background: healthColor(portfolio?.portHealth || 'green') }} />
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              {portfolio?.portHealth === 'red' ? t('advisor.healthLabel.critical') : portfolio?.portHealth === 'amber' ? t('advisor.healthLabel.atRisk') : t('advisor.healthLabel.healthy')}
            </span>
          </div>
          <span style={{ fontSize: 12, opacity: 0.8 }}>
            {portfolio?.projectCount} {t('advisor.projects')} ({portfolio?.liveCount > 0 ? `${portfolio.liveCount} live · ` : ''}{portfolio?.uploadCount} uploaded) · {portfolio?.dataDate ? new Date(portfolio.dataDate).toISOString().slice(0,10) : '—'}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* EPS Show/Hide selectors */}
        <div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <EpsSelector mode="live" shown={shownEps} onChange={setShownEps} />
            <EpsSelector mode="upload" shown={shownGroups} onChange={setShownGroups} />
          </div>
        </div>

        {/* Executive Brief */}
        <div style={{ background: D2.navy, borderRadius: 8, padding: '18px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 18 }}>🤖</span>
            <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11,
              fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase' }}>{t('advisor.sections.brief')}</div>
          </div>
          <p style={{ color: '#fff', fontSize: 14, lineHeight: 1.7, margin: 0 }}>
            {portfolio?.brief}
          </p>

          {/* Portfolio KPI strip */}
          <div style={{ display: 'flex', gap: 20, marginTop: 16, paddingTop: 14,
            borderTop: '1px solid rgba(255,255,255,0.15)', flexWrap: 'wrap' }}>
            {[
              { label: t('advisor.kpi.portfolioCPI'), value: portfolio?.portCPI > 0 ? portfolio.portCPI.toFixed(3) : '—',
                color: portfolio?.portCPI >= 0.95 ? '#CBD8B0' : portfolio?.portCPI >= 0.80 ? D2.statusAmber : D2.orange },
              { label: t('advisor.kpi.portfolioSPI'), value: portfolio?.portSPI > 0 ? portfolio.portSPI.toFixed(3) : '—',
                color: portfolio?.portSPI >= 0.95 ? '#CBD8B0' : portfolio?.portSPI >= 0.80 ? D2.statusAmber : D2.orange },
              { label: t('advisor.kpi.avgDCMA'), value: portfolio?.avgDCMA > 0 ? `${portfolio.avgDCMA.toFixed(0)}/100` : '—',
                color: portfolio?.avgDCMA >= 80 ? '#CBD8B0' : portfolio?.avgDCMA >= 60 ? D2.statusAmber : D2.orange },
              { label: t('advisor.kpi.criticalProjects'), value: portfolio?.criticalProjects || 0, color: portfolio?.criticalProjects > 0 ? D2.red : '#CBD8B0' },
              { label: t('advisor.kpi.atRisk'), value: portfolio?.atRiskProjects || 0, color: portfolio?.atRiskProjects > 0 ? D2.statusAmber : '#CBD8B0' },
              { label: t('advisor.kpi.negFloatActs'), value: portfolio?.totalNegFloat || '✓ 0', color: portfolio?.totalNegFloat > 0 ? D2.red : '#CBD8B0' },
            ].map(k => (
              <div key={k.label}>
                <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: 1 }}>{k.label}</div>
                <div style={{ color: k.color, fontSize: 18, fontWeight: 700,
                  fontFamily: 'Calibri, sans-serif', marginTop: 2 }}>{k.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Two columns: Urgent Actions + Project Performance */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>

          {/* Urgent Actions */}
          <div style={{ background: '#fff', border: `1px solid ${D2.lightGreen}`,
            borderRadius: 8, padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: D2.darkGreen,
              letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12 }}>
🚨 {t('advisor.sections.urgent')} ({actions.length})
            </div>
            {actions.length === 0 ? (
              <div style={{ padding: '20px 0', textAlign: 'center', color: D2.statusGreen, fontWeight: 600 }}>
  ✓ {t('advisor.noUrgent')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 400, overflowY: 'auto' }}>
                {actions.map((a: any, i: number) => (
                  <div key={i}
                    onClick={() => setExpandedAction(expandedAction === i ? null : i)}
                    style={{ borderLeft: `3px solid ${ACTION_COLOR[a.type] || D2.green}`,
                      padding: '10px 12px', background: '#FAFAFA', borderRadius: '0 6px 6px 0',
                      cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <span style={{ fontSize: 14, flexShrink: 0 }}>{ACTION_ICON[a.type] || '▶'}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: D2.navy }}>{a.title}</div>
                        <div style={{ fontSize: 10, fontWeight: 600, marginTop: 1, display: 'flex', gap: 4 }}>
                          <span style={{ color: D2.green }}>{a.projectName}</span>
                          {a.source === 'live' && <span style={{ color: D2.blue }}>⚡</span>}
                        </div>
                        {expandedAction === i && (
                          <>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>{a.detail}</div>
                            <div style={{ marginTop: 6, padding: '6px 8px',
                              background: 'rgba(79,98,40,0.08)', borderRadius: 4,
                              fontSize: 11, color: D2.darkGreen, fontWeight: 600 }}>
                              → {a.action}
                            </div>
                          </>
                        )}
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                        {expandedAction === i ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Project Performance Matrix */}
          <div style={{ background: '#fff', border: `1px solid ${D2.lightGreen}`,
            borderRadius: 8, padding: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: D2.darkGreen,
              letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12 }}>
📊 {t('advisor.sections.matrix')}
            </div>
            <div style={{ overflowY: 'auto', maxHeight: 400 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ background: D2.green }}>
                    {[t('common.project'),'CPI','SPI','DCMA',t('common.actions'),t('common.status')].map(h => (
                      <th key={h} style={{ color: '#fff', fontWeight: 700, padding: '6px 8px',
                        textAlign: 'left', fontSize: 10 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p: any, i: number) => (
                    <tr key={p.id}
                      onClick={() => { setSelectedProject(p); load(p.id) }}
                      style={{ background: i % 2 === 0 ? '#fff' : D2.lightGrey,
                        borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = '#EEF4E0'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = i % 2 === 0 ? '#fff' : D2.lightGrey}>
                      <td style={{ padding: '7px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: 8, height: 8, borderRadius: '50%',
                            background: healthColor(p.healthColor), flexShrink: 0 }} />
                          <div>
                            <div style={{ fontWeight: 700, color: D2.navy, fontSize: 11 }}>{p.projectName}</div>
                            <div style={{ fontSize: 9, color: p.source === 'live' ? D2.blue : D2.green, fontWeight: 600 }}>
                              {p.source === 'live' ? '⚡ Live' : '↑ Upload'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 700,
                        color: p.cpi >= 0.95 ? D2.statusGreen : p.cpi >= 0.80 ? D2.statusAmber : D2.red }}>
                        {p.cpi > 0 ? p.cpi.toFixed(2) : '—'}
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 700,
                        color: p.spi >= 0.95 ? D2.statusGreen : p.spi >= 0.80 ? D2.statusAmber : D2.red }}>
                        {p.spi > 0 ? p.spi.toFixed(2) : '—'}
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 700,
                        color: p.dcmaScore >= 80 ? D2.statusGreen : p.dcmaScore >= 60 ? D2.statusAmber : D2.red }}>
                        {p.dcmaScore > 0 ? `${p.dcmaScore}/100` : '—'}
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 700,
                        color: p.actions.length > 0 ? D2.red : D2.statusGreen }}>
                        {p.actions.length > 0 ? `${p.actions.length} action${p.actions.length > 1 ? 's' : ''}` : '✓'}
                      </td>
                      <td style={{ padding: '7px 8px' }}>
                        <span style={{ background: `${healthColor(p.healthColor)}18`,
                          color: healthColor(p.healthColor), fontSize: 10, fontWeight: 700,
                          padding: '2px 7px', borderRadius: 4 }}>
                          {p.healthColor === 'red' ? t('advisor.healthLabel.critical') : p.healthColor === 'amber' ? t('advisor.healthLabel.atRisk') : t('advisor.healthLabel.healthy')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Positive Signals */}
        {positives.length > 0 && (
          <div style={{ background: 'rgba(25,107,36,0.06)', border: `1px solid ${D2.statusGreen}`,
            borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: D2.statusGreen,
              letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>
✓ {t('advisor.sections.positive')}
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {positives.map((pos: any, i: number) => (
                <div key={i} style={{ background: '#fff', border: `1px solid ${D2.lightGreen}`,
                  borderRadius: 6, padding: '8px 12px', fontSize: 12 }}>
                  <span style={{ fontWeight: 700, color: D2.navy }}>{pos.projectName}</span>
                  <span style={{ color: D2.statusGreen, marginLeft: 6 }}>— {pos.note}</span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

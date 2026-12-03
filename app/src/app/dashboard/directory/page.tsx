'use client'
import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from '@/lib/i18n'
import PhaseClassificationReport from '@/components/phase/PhaseClassificationReport'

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

type Tab = 'pending' | 'approved' | 'rejected'

interface Snapshot {
  id: number
  file_name: string
  project_id: string
  project_name: string
  data_date: string
  bac: number
  spi: number
  cpi: number
  dcma_score: number
  activity_count: number
  approval_status: string
  snapshot_type: string
  rejection_reason: string
  parent_snapshot_id: number | null
  submitted_at: string
  approved_at: string
  created_at: string
  is_baseline: boolean
}

function fmt(n: number) {
  if (!n || isNaN(n)) return 'USD 0'
  if (n >= 1e9) return `USD ${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `USD ${(n / 1e6).toFixed(1)}M`
  return `USD ${n.toLocaleString()}`
}

function dcmaColor(s: number) { return s >= 80 ? D2.statusGreen : s >= 60 ? D2.statusAmber : D2.statusRed }
function fmtDate(dateStr: string) {
  if (!dateStr) return '—'
  const clean = dateStr.toString().replace(/T.*$/, '').slice(0, 10)
  const d = new Date(clean + 'T00:00:00')
  if (isNaN(d.getTime())) return dateStr.slice(0, 10)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
function spiColor(v: number)  { return v >= 1.0 ? D2.statusGreen : v >= 0.85 ? D2.statusAmber : D2.statusRed }

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  const map: Record<string, { label: string; bg: string; color: string }> = {
    pending_review: { label: t('directory.status.pendingReview'),  bg: 'rgba(200,150,12,0.12)', color: D2.statusAmber },
    under_review:   { label: t('directory.status.underReview'),    bg: 'rgba(15,158,213,0.12)', color: D2.blue },
    approved:       { label: t('directory.status.approved'),        bg: 'rgba(25,107,36,0.12)', color: D2.statusGreen },
    rejected:       { label: t('directory.status.rejected'),        bg: 'rgba(192,0,0,0.12)',   color: D2.red },
  }
  const s = map[status] || { label: status, bg: '#eee', color: 'var(--text-muted)' }
  return (
    <span style={{ background: s.bg, color: s.color, fontWeight: 700, fontSize: 11,
      padding: '3px 10px', borderRadius: 4 }}>{s.label}</span>
  )
}

export default function DirectoryPage() {
  const router  = useRouter()
  const { t } = useTranslation()
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  const [tab, setTab]           = useState<Tab>('pending')
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [loading, setLoading]   = useState(true)
  const [actionId, setActionId] = useState<number | null>(null)
  const [rejectModal, setRejectModal] = useState<number | null>(null)
  // Phase Intelligence (additive): recognition report modal per snapshot
  const [phaseModal, setPhaseModal]     = useState<{ id: number; project: string } | null>(null)
  const [phaseData, setPhaseData]       = useState<any>(null)
  const [phaseLoading, setPhaseLoading] = useState(false)
  const openPhaseReport = async (id: number, project: string) => {
    setPhaseModal({ id, project }); setPhaseData(null); setPhaseLoading(true)
    try {
      const res = await fetch(`/api/phase/report?snapshot=${id}`)
      const json = await res.json()
      setPhaseData(json)
    } catch { setPhaseData({ available: false }) } finally { setPhaseLoading(false) }
  }
  const [rejectReason, setRejectReason] = useState('')
  const [processing, setProcessing] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const r = await fetch('/api/portfolio/snapshots')
    const d = await r.json()
    setSnapshots(d.snapshots || [])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const doAction = async (id: number, action: string, reason = '') => {
    setProcessing(true)
    setMsg(null)
    const r = await fetch('/api/portfolio/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, rejection_reason: reason }),
    })
    const d = await r.json()
    setProcessing(false)
    if (d.success) {
      setMsg({ type: 'ok', text: `Snapshot ${action}d successfully.` })
      setRejectModal(null)
      setRejectReason('')
      await load()
    } else {
      setMsg({ type: 'err', text: d.error || 'Action failed.' })
    }
  }

  const filtered = snapshots.filter(s => {
    if (tab === 'pending')  return !s.approval_status || s.approval_status === 'pending_review' || s.approval_status === 'under_review'
    if (tab === 'approved') return s.approval_status === 'approved'
    if (tab === 'rejected') return s.approval_status === 'rejected'
    return false
  })

  const tabs: { id: Tab; label: string; icon: string; count: number }[] = [
    { id: 'pending',  label: t('directory.tabs.pending'), icon: '⏳',
      count: snapshots.filter(s => !s.approval_status || s.approval_status === 'pending_review' || s.approval_status === 'under_review').length },
    { id: 'approved', label: t('directory.tabs.approved'), icon: '✓',
      count: snapshots.filter(s => s.approval_status === 'approved').length },
    { id: 'rejected', label: t('directory.tabs.rejected'), icon: '✖',
      count: snapshots.filter(s => s.approval_status === 'rejected').length },
  ]

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Header */}
      <div style={{ background: D2.green, borderRadius: 6, padding: '14px 20px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ color: 'white', fontSize: 11, fontWeight: 700,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>
            {t('directory.module')}
          </div>
          <div style={{ color: 'white', fontSize: 22, fontWeight: 700, fontFamily: 'Calibri, sans-serif' }}>
            {t('directory.title')}
          </div>
          <div style={{ color: 'white', fontSize: 13, marginTop: 3, opacity: 0.9 }}>
            {t('directory.subtitle')} · {snapshots.length} {t('directory.totalFiles')}
          </div>
        </div>
        <button onClick={() => router.push('/dashboard/upload')}
          style={{ background: 'white', color: D2.darkGreen, border: 'none', borderRadius: 4,
            padding: '8px 18px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
          {t('directory.uploadSchedule')}
        </button>
      </div>

      {/* Workflow explanation */}
      <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8,
        padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {[
          { icon: '↑', label: t('directory.workflow.upload'),   color: D2.navy },
          { icon: '→', label: '',                                color: 'var(--text-muted)' },
          { icon: '⏳', label: t('directory.workflow.pending'),  color: D2.statusAmber },
          { icon: '→', label: '',                                color: 'var(--text-muted)' },
          { icon: '🔍', label: t('directory.workflow.pmoManager'), color: D2.blue },
          { icon: '→', label: '',                                color: 'var(--text-muted)' },
          { icon: '✦', label: t('directory.workflow.pmoDirector'), color: D2.darkGreen },
          { icon: '→', label: '',                                color: 'var(--text-muted)' },
          { icon: '✓', label: t('directory.workflow.approved'),  color: D2.statusGreen },
        ].map((step, i) => (
          <span key={i} style={{ fontSize: step.label ? 12 : 14, fontWeight: step.label ? 700 : 400,
            color: step.color, display: 'flex', alignItems: 'center', gap: 4 }}>
            {step.icon}{step.label && <span>{step.label}</span>}
          </span>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: D2.navy, fontWeight: 600 }}>
          {t('directory.workflow.rejectedLoop')}
        </span>
      </div>

      {/* Status message */}
      {msg && (
        <div style={{ padding: '10px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600,
          background: msg.type === 'ok' ? 'rgba(25,107,36,0.1)' : 'rgba(192,0,0,0.1)',
          border: `1px solid ${msg.type === 'ok' ? D2.statusGreen : D2.red}`,
          color: msg.type === 'ok' ? D2.statusGreen : D2.red }}>
          {msg.type === 'ok' ? '✓' : '⚠'} {msg.text}
        </div>
      )}

      {/* Folder tabs */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 2 } as React.CSSProperties}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{
              padding: '10px 20px', borderRadius: 6, fontSize: 13, fontWeight: 700,
              cursor: 'pointer', border: 'none', display: 'flex', alignItems: 'center', gap: 8,
              background: tab === t.id ? D2.green : D2.lightGrey,
              color:      tab === t.id ? 'white'  : D2.navy,
              boxShadow:  tab === t.id ? '0 2px 6px rgba(0,0,0,0.15)' : 'none',
            }}>
            <span>{t.icon}</span>
            <span>{t.label}</span>
            <span style={{
              background: tab === t.id ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.1)',
              color: tab === t.id ? 'white' : D2.navy,
              fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 10,
            }}>{t.count}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <div className="w-8 h-8 border-2 rounded-full animate-spin"
            style={{ borderColor: 'var(--border)', borderTopColor: D2.green }} />
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ background: D2.lightGrey, border: '1px solid var(--border)', borderRadius: 8,
          padding: 48, textAlign: 'center' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>
            {tab === 'pending' ? '⏳' : tab === 'approved' ? '✓' : '✖'}
          </div>
          <p style={{ color: D2.navy, fontWeight: 600, fontSize: 14 }}>
            No {tab === 'pending' ? 'files awaiting review' : tab === 'approved' ? 'approved baselines' : 'rejected files'} yet.
          </p>
          {tab === 'pending' && (
            <button onClick={() => router.push('/dashboard/upload')}
              style={{ marginTop: 16, background: D2.green, color: 'white', border: 'none',
                borderRadius: 4, padding: '8px 20px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
              {t('directory.uploadFirst')}
            </button>
          )}
        </div>
      ) : isMobile ? (
        /* ── Mobile: Card view ── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((s) => (
            <div key={s.id} style={{ background: 'white', border: `1px solid ${D2.lightGreen}`,
              borderRadius: 8, padding: '12px 14px', boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
              {/* Card header row */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: D2.navy, fontWeight: 700, fontSize: 13,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.project_name || s.project_id || '—'}
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 2 }}>{s.file_name}</div>
                </div>
                <StatusBadge status={s.approval_status} />
              </div>
              {/* KPI row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 6, marginBottom: 8 }}>
                {[
                  { label: 'Type',  value: s.snapshot_type === 'baseline' ? '📋 BL' : '↻ UPD',
                    color: s.snapshot_type === 'baseline' ? D2.blue : D2.green },
                  { label: 'Date',  value: fmtDate(s.data_date), color: D2.navy },
                  { label: 'SPI',   value: s.is_baseline ? '—' : Number(s.spi).toFixed(2),
                    color: spiColor(Number(s.spi)) },
                  { label: 'CPI',   value: s.is_baseline ? '—' : Number(s.cpi).toFixed(2),
                    color: spiColor(Number(s.cpi)) },
                  { label: 'DCMA',  value: `${Number(s.dcma_score).toFixed(0)}/100`,
                    color: dcmaColor(Number(s.dcma_score)) },
                  { label: 'Acts',  value: Number(s.activity_count).toLocaleString(), color: D2.navy },
                  { label: 'BAC',   value: fmt(Number(s.bac)), color: D2.navy },
                ].map(k => (
                  <div key={k.label} style={{ background: D2.lightGrey, borderRadius: 4,
                    padding: '4px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', fontWeight: 600 }}>{k.label}</div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: k.color }}>{k.value}</div>
                  </div>
                ))}
              </div>
              {/* Rejection note */}
              {s.rejection_reason && (
                <div style={{ color: D2.red, fontSize: 10, marginBottom: 8,
                  background: 'rgba(192,0,0,0.06)', padding: '4px 8px', borderRadius: 4 }}>
                  ✖ {s.rejection_reason}
                </div>
              )}
              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button onClick={() => router.push(`/dashboard/projects?snapshot=${s.id}`)}
                  style={{ background: D2.blue, color: 'white', border: 'none', borderRadius: 4,
                    padding: '6px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  📋 DCMA
                </button>
                <button onClick={() => openPhaseReport(s.id, s.project_id || s.project_name || '')}
                  style={{ background: D2.green, color: 'white', border: 'none', borderRadius: 4,
                    padding: '6px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  ◈ Phase
                </button>
                {s.approval_status !== 'approved' && s.approval_status !== 'rejected' && (
                  <>
                    <button onClick={() => doAction(s.id, 'approve')} disabled={processing}
                      style={{ background: D2.statusGreen, color: 'white', border: 'none', borderRadius: 4,
                        padding: '6px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                      ✓ Approve
                    </button>
                    <button onClick={() => { setRejectModal(s.id); setRejectReason('') }}
                      style={{ background: D2.red, color: 'white', border: 'none', borderRadius: 4,
                        padding: '6px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                      ✖ Reject
                    </button>
                  </>
                )}
                {s.approval_status === 'rejected' && (
                  <button onClick={() => router.push(`/dashboard/upload?parent=${s.id}&type=baseline`)}
                    style={{ background: D2.navy, color: 'white', border: 'none', borderRadius: 4,
                      padding: '6px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                    ↑ Re-upload
                  </button>
                )}
                <a href={`/api/files/${s.id}`}
                  style={{ background: D2.darkGreen, color: 'white', borderRadius: 4,
                    padding: '6px 12px', fontSize: 11, fontWeight: 700, textDecoration: 'none' }}>
                  ↓ File
                </a>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ── Desktop: Table view ── */
        <div style={{ borderRadius: 6, overflow: 'hidden', border: `1px solid ${D2.green}` }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: D2.green }}>
                {[t('directory.table.project'), t('directory.table.type'), t('directory.table.dataDate'), t('directory.table.bac'), t('directory.table.spi'), t('directory.table.cpi'), t('directory.table.dcma'), t('directory.table.activities'), t('directory.table.status'), t('directory.table.actions')].map(h => (
                  <th key={h} style={{ color: 'white', fontWeight: 700, padding: '9px 10px',
                    textAlign: 'left', fontSize: 11, whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((s, i) => (
                <tr key={s.id}
                  style={{ background: i % 2 === 0 ? 'white' : D2.lightGrey,
                    borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 10px' }}>
                    <div style={{ color: D2.navy, fontWeight: 700, fontSize: 12 }}>
                      {s.project_name || s.project_id || '—'}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 2 }}>{s.file_name}</div>
                    {s.parent_snapshot_id && (
                      <div style={{ color: D2.blue, fontSize: 10, marginTop: 2 }}>
                        {t('directory.resubmission')} #{s.parent_snapshot_id}
                      </div>
                    )}
                    {s.rejection_reason && (
                      <div style={{ color: D2.red, fontSize: 10, marginTop: 3,
                        background: 'rgba(192,0,0,0.06)', padding: '2px 6px', borderRadius: 3 }}>
                        {t('directory.reason')}: {s.rejection_reason}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '10px 10px' }}>
                    <span style={{
                      background: s.snapshot_type === 'baseline' ? '#E8F4FB' : 'rgba(118,147,60,0.12)',
                      color: s.snapshot_type === 'baseline' ? D2.blue : D2.green,
                      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                    }}>
                      {s.snapshot_type === 'baseline' ? t('directory.type.baseline') : t('directory.type.update')}
                    </span>
                  </td>
                  <td style={{ padding: '10px 10px', color: D2.navy, fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>
                    {fmtDate(s.data_date)}
                  </td>
                  <td style={{ padding: '10px 10px', color: D2.navy, fontWeight: 700, fontFamily: 'Calibri, sans-serif', whiteSpace: 'nowrap' }}>
                    {fmt(Number(s.bac))}
                  </td>
                  <td style={{ padding: '10px 10px', fontWeight: 700, fontSize: 14,
                    fontFamily: 'Calibri, sans-serif', color: spiColor(Number(s.spi)) }}>
                    {s.is_baseline ? '—' : Number(s.spi).toFixed(3)}
                  </td>
                  <td style={{ padding: '10px 10px', fontWeight: 700, fontSize: 14,
                    fontFamily: 'Calibri, sans-serif', color: spiColor(Number(s.cpi)) }}>
                    {s.is_baseline ? '—' : Number(s.cpi).toFixed(3)}
                  </td>
                  <td style={{ padding: '10px 10px', fontWeight: 700, fontSize: 13,
                    color: dcmaColor(Number(s.dcma_score)) }}>
                    {Number(s.dcma_score).toFixed(0)}/100
                  </td>
                  <td style={{ padding: '10px 10px', color: D2.navy, fontWeight: 600 }}>
                    {Number(s.activity_count).toLocaleString()}
                  </td>
                  <td style={{ padding: '10px 10px' }}>
                    <StatusBadge status={s.approval_status} />
                  </td>
                  <td style={{ padding: '10px 10px' }}>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button onClick={() => router.push(`/dashboard/projects?snapshot=${s.id}`)}
                        style={{ background: D2.blue, color: 'white', border: 'none', borderRadius: 3,
                          padding: '4px 8px', fontSize: 10, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        📋 DCMA
                      </button>
                      <button onClick={() => openPhaseReport(s.id, s.project_id || s.project_name || '')}
                        style={{ background: D2.green, color: 'white', border: 'none', borderRadius: 3,
                          padding: '4px 8px', fontSize: 10, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        ◈ Phase
                      </button>
                      {s.approval_status !== 'approved' && s.approval_status !== 'rejected' && (
                        <>
                          <button onClick={() => doAction(s.id, 'approve')} disabled={processing}
                            style={{ background: D2.statusGreen, color: 'white', border: 'none', borderRadius: 3,
                              padding: '5px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            ✓ Approve
                          </button>
                          <button onClick={() => { setRejectModal(s.id); setRejectReason('') }}
                            style={{ background: D2.red, color: 'white', border: 'none', borderRadius: 3,
                              padding: '5px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            ✖ Reject
                          </button>
                        </>
                      )}
                      {s.approval_status === 'rejected' && (
                        <button
                          onClick={() => router.push(`/dashboard/upload?parent=${s.id}&type=baseline`)}
                          style={{ background: D2.navy, color: 'white', border: 'none', borderRadius: 3,
                            padding: '4px 8px', fontSize: 10, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          ↑ Re-upload
                        </button>
                      )}
                      <a href={`/api/files/${s.id}`}
                        style={{ background: D2.darkGreen, color: 'white', borderRadius: 3,
                          padding: '4px 8px', fontSize: 10, fontWeight: 700, textDecoration: 'none',
                          display: 'inline-block', whiteSpace: 'nowrap' }}>
                        ↓ File
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Phase Classification Report Modal (additive — §5.1) */}
      {phaseModal !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 50,
          overflowY: 'auto', padding: '40px 16px' }}
          onClick={() => setPhaseModal(null)}>
          <div style={{ background: 'var(--surface-1, white)', borderRadius: 8, maxWidth: 900,
            width: '100%', border: `2px solid ${D2.green}` }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 10px' }}>
              <button onClick={() => setPhaseModal(null)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer',
                  color: D2.navy, fontWeight: 700 }}>✕</button>
            </div>
            <div style={{ padding: '0 14px 14px' }}>
              {phaseLoading && (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  Loading phase classification…
                </div>
              )}
              {!phaseLoading && phaseData && !phaseData.available && (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  No phase classification stored for this snapshot yet — re-upload the file
                  (or run Recalculate) after the Phase Intelligence migration.
                </div>
              )}
              {!phaseLoading && phaseData && phaseData.available && (
                <PhaseClassificationReport report={phaseData.report}
                  snapshotId={phaseModal.id} projectCode={phaseModal.project} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: 'white', borderRadius: 8, padding: 28, maxWidth: 440,
            width: '100%', margin: '0 16px', border: `2px solid ${D2.red}` }}>
            <h3 style={{ color: D2.navy, fontWeight: 700, fontSize: 16, marginBottom: 12 }}>
              {t('directory.modal.title')}
            </h3>
            <p style={{ color: D2.navy, fontSize: 13, marginBottom: 12 }}>
              Provide a reason for rejection. The planner will see this and can re-upload a corrected version.
            </p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder={t('directory.modal.placeholder')}
              rows={4}
              style={{ width: '100%', padding: '10px 12px', border: `1px solid ${D2.red}`,
                borderRadius: 6, fontSize: 13, fontFamily: 'inherit', resize: 'vertical',
                outline: 'none', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button
                onClick={() => doAction(rejectModal, 'reject', rejectReason)}
                disabled={processing || !rejectReason.trim()}
                style={{ flex: 1, background: D2.red, color: 'white', border: 'none',
                  borderRadius: 4, padding: '10px 0', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
                {processing ? t('directory.modal.rejecting') : t('directory.modal.confirm')}
              </button>
              <button onClick={() => { setRejectModal(null); setRejectReason('') }}
                style={{ flex: 1, background: D2.lightGrey, color: D2.navy,
                  border: `1px solid var(--border)`, borderRadius: 4, padding: '10px 0',
                  fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

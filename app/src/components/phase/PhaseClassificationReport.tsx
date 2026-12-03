'use client'
/**
 * XPMO AI — Phase Classification Report panel (§5.1)
 * Rendered on the upload result and inside the Schedule Directory. Shows the
 * recognition report produced by the classification engine, with per-activity
 * correction controls that persist to the overrides tables (auto-applied to
 * all future uploads and live data of the same project).
 *
 * Self-contained: no changes to any existing component.
 */
import { useState } from 'react'

// D2 palette — matches the existing dashboard pages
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
}

const PHASE_ORDER = ['ENG', 'PRC', 'CON', 'COM', 'PMG', 'CLO', 'OTH']
const PHASES = PHASE_ORDER
const DISCIPLINES = ['CIV', 'STR', 'MEC', 'PIP', 'UTL', 'ELE', 'INS', 'ARC', 'HSE', 'GEN']
const DTYPES = ['', 'DWG', 'CALC', 'SPEC', 'SUB', 'FAB', 'DLV', 'INST', 'TEST', 'HND']

const PHASE_LABELS: Record<string, string> = {
  ENG: 'Engineering & Design', PRC: 'Procurement & Supply', CON: 'Construction',
  COM: 'Testing & Commissioning', PMG: 'Project Management', CLO: 'Close-Out', OTH: 'Other / Review',
}
const SOURCE_LABELS: Record<string, string> = {
  override: 'Human override', existing_code: 'Existing P6 code', wbs_inherited: 'WBS inherited',
  name_match: 'Name keyword', fuzzy: 'Fuzzy match', review_queue: 'Review queue',
}

interface PhaseReport {
  projectCode: string
  totalActivities: number
  totalBAC: number
  coverageBacPct: number
  coverageCountPct: number
  coverageBand: 'green' | 'amber' | 'red'
  primarySource: string
  projectTypeDetected: string
  reviewCount: number
  sourceSplit: { source: string; activityCount: number; bac: number; bacPct: number }[]
  phaseSplit: { phase: string; bac: number; bacPct: number; activityCount: number; countPct: number }[]
  disciplineSplit: { discipline: string; bac: number; bacPct: number; activityCount: number }[]
  phaseLikeTypes: { typeName: string; scope: string; accepted: boolean; reason: string; valueCount: number; mappedCount: number; distinctPhases: string[] }[]
  fuzzyMatches: { taskId: string; taskCode: string; taskName: string; target: string; score: number; phase: string; bac: number }[]
  unmatched: { taskId: string; taskCode: string; taskName: string; wbsPath: string; bac: number }[]
  nameConflicts: { id: string; kind: string; name: string; chosen: string; chosenToken: string; rejected: { phase: string; token: string }[] }[]
  levelAnomalies: { wbsId: string; name: string; level: number; phase: string; issue: string }[]
  sourceConflicts: { taskId: string; taskCode: string; codePhase: string; wbsPhase: string }[]
  correctionCandidates?: { taskId: string; taskCode: string; taskName: string; wbsPath: string; bac: number;
    currentPhase: string; proposedPhase: string; discipline: string; dtype: string; reason: string }[]
}

function fmtMoney(n: number): string {
  if (!n) return '0'
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(0)}K`
  return n.toLocaleString()
}

const bandColor = (b: string) => b === 'green' ? D2.statusGreen : b === 'amber' ? D2.statusAmber : D2.red

// ─── Small building blocks ──────────────────────────────────────────────────

function SectionBanner({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: D2.green, color: '#fff', fontWeight: 700, fontSize: 12,
      padding: '6px 12px', borderRadius: 6, letterSpacing: 0.4, textTransform: 'uppercase' }}>
      {children}
    </div>
  )
}

function Collapsible({ title, count, warn, children }: {
  title: string; count: number; warn?: boolean; children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  if (count === 0) return null
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '8px 12px', background: warn ? 'rgba(212,160,23,0.10)' : 'var(--surface-1)',
          border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, color: D2.navy }}>
        <span>{title} ({count})</span>
        <span style={{ color: 'var(--text-muted)' }}>{open ? '▾' : '▸'}</span>
      </button>
      {open && <div style={{ padding: 12 }}>{children}</div>}
    </div>
  )
}

// ─── Correction row (per unmatched / low-confidence activity) ───────────────

function CorrectionRow({ item, snapshotId, projectCode, onSaved }: {
  item: { taskCode: string; taskName: string; wbsPath?: string; bac: number; phase?: string }
  snapshotId?: number
  projectCode?: string
  onSaved?: () => void
}) {
  const [phase, setPhase] = useState(item.phase ?? 'OTH')
  const [disc, setDisc] = useState('')
  const [dtype, setDtype] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')

  const apply = async () => {
    if (!projectCode) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/phase/overrides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectCode, snapshotId, kind: 'activity', name: item.taskName,
          phase, discipline: disc || undefined, dtype: dtype || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) { setErr(json.error || 'Failed'); return }
      setSaved(true)
      onSaved?.()
    } catch {
      setErr('Network error')
    } finally {
      setBusy(false)
    }
  }

  const sel: React.CSSProperties = { fontSize: 11, padding: '3px 4px', borderRadius: 4,
    border: '1px solid var(--border)', background: 'var(--surface-1)', color: D2.navy }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0',
      borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 260px', minWidth: 200 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: D2.navy }}>
          {item.taskCode} — {item.taskName}
        </div>
        {item.wbsPath && (
          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{item.wbsPath}</div>
        )}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: D2.orange, minWidth: 60, textAlign: 'right' }}>
        {fmtMoney(item.bac)}
      </div>
      {saved ? (
        <span style={{ fontSize: 11, fontWeight: 700, color: D2.statusGreen }}>✓ Saved</span>
      ) : (
        <>
          <select value={phase} onChange={e => setPhase(e.target.value)} style={sel} aria-label="Phase">
            {PHASES.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={disc} onChange={e => setDisc(e.target.value)} style={sel} aria-label="Discipline">
            <option value="">DISC…</option>
            {DISCIPLINES.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={dtype} onChange={e => setDtype(e.target.value)} style={sel} aria-label="Deliverable type">
            {DTYPES.map(d => <option key={d} value={d}>{d || 'DTYPE…'}</option>)}
          </select>
          <button onClick={apply} disabled={busy || !projectCode}
            style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 4, border: 'none',
              background: busy ? '#aaa' : D2.green, color: '#fff', cursor: busy ? 'wait' : 'pointer' }}>
            {busy ? '…' : 'Apply'}
          </button>
        </>
      )}
      {err && <span style={{ fontSize: 10, color: D2.red }}>{err}</span>}
    </div>
  )
}

type ReviewItem = {
  taskId: string; taskCode: string; taskName: string; wbsPath?: string
  bac: number; phase?: string; currentPhase?: string; reason: string; reviewed?: boolean
}

function ReviewMatrix({ items, snapshotId, projectCode, onSaved }: {
  items: ReviewItem[]; snapshotId?: number; projectCode?: string; onSaved: (count: number) => void
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(items.filter(i => !i.reviewed).map(i => i.taskId)))
  const [decisions, setDecisions] = useState<Record<string, { phase: string; discipline: string; dtype: string }>>(
    () => Object.fromEntries(items.map(i => [i.taskId, { phase: i.phase ?? 'OTH', discipline: '', dtype: '' }]))
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!items.length) return null

  const update = (id: string, patch: Partial<{ phase: string; discipline: string; dtype: string }>) =>
    setDecisions(current => ({ ...current, [id]: { ...current[id], ...patch } }))
  const toggle = (id: string) => setSelected(current => {
    const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next
  })
  const apply = async () => {
    if (!projectCode || !selected.size) return
    setBusy(true); setMessage('')
    let saved = 0
    try {
      for (const item of items.filter(i => selected.has(i.taskId))) {
        const d = decisions[item.taskId]
        const res = await fetch('/api/phase/overrides', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectCode, snapshotId, kind: 'activity', name: item.taskName,
            phase: d.phase, discipline: d.discipline || undefined, dtype: d.dtype || undefined }),
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || `Failed at ${item.taskCode}`)
        saved++
      }
      setSelected(new Set()); onSaved(saved); setMessage(`✓ ${saved} decision${saved === 1 ? '' : 's'} saved`)
    } catch (e) { setMessage(`⚠ ${e instanceof Error ? e.message : 'Unable to save decisions'}`) }
    finally { setBusy(false) }
  }
  const sel: React.CSSProperties = { width: '100%', minWidth: 76, fontSize: 11, padding: '5px 4px',
    borderRadius: 4, border: '1px solid var(--border)', background: 'var(--surface-1)', color: D2.navy }
  const cell: React.CSSProperties = { ...({ fontSize: 11, padding: '7px 8px', verticalAlign: 'top',
    borderBottom: '1px solid var(--border)', color: D2.navy } as React.CSSProperties) }

  return <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
    <div style={{ padding: '10px 12px', background: 'rgba(212,160,23,0.10)', display: 'flex',
      gap: 12, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
      <div><b style={{ color: D2.navy, fontSize: 12 }}>Code decision checklist</b>
        <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>Check rows, compare WBS evidence with the proposed code, then apply the approved choice.</div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {message && <span style={{ fontSize: 11, fontWeight: 700, color: message.startsWith('✓') ? D2.statusGreen : D2.red }}>{message}</span>}
        <button disabled={busy || !selected.size || !projectCode} onClick={apply}
          style={{ border: 0, borderRadius: 5, padding: '6px 12px', background: busy ? '#aaa' : D2.green,
            color: '#fff', fontSize: 11, fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>
          {busy ? 'Applying…' : `Apply selected (${selected.size})`}
        </button>
      </div>
    </div>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 980, borderCollapse: 'collapse' }}>
      <thead><tr>
        <th style={{ ...cell, width: 34 }}><input type="checkbox" aria-label="Select all decisions"
          checked={selected.size === items.length} onChange={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map(i => i.taskId)))} /></th>
        {['Activity', 'WBS evidence', 'Analysis', 'Phase', 'Discipline', 'Type', 'BAC'].map(h =>
          <th key={h} style={{ ...cell, background: D2.darkGreen, color: '#fff', textAlign: h === 'BAC' ? 'right' : 'left' }}>{h}</th>)}
      </tr></thead>
      <tbody>{items.map(item => {
        const d = decisions[item.taskId]
        return <tr key={item.taskId} style={{ opacity: selected.has(item.taskId) || item.reviewed ? 1 : .62,
          background: item.reviewed ? 'rgba(25,107,36,.045)' : undefined }}>
          <td style={cell}><input type="checkbox" checked={selected.has(item.taskId)} onChange={() => toggle(item.taskId)} aria-label={`Select ${item.taskCode}`} /></td>
          <td style={{ ...cell, minWidth: 190 }}><b>{item.taskCode}</b><div>{item.taskName}</div>
            {item.reviewed && <span style={{ color: D2.statusGreen, fontSize: 9, fontWeight: 700 }}>✓ REVIEWED</span>}</td>
          <td style={{ ...cell, minWidth: 230, color: 'var(--text-muted)' }}>{item.wbsPath || 'No WBS evidence'}</td>
          <td style={{ ...cell, minWidth: 150 }}>
            <b>{item.currentPhase ? `${item.currentPhase} → ${item.phase}` : item.phase ?? 'Missing'}</b>
            <div style={{ color: D2.orange }}>{item.reason}</div>
          </td>
          <td style={cell}><select value={d.phase} onChange={e => update(item.taskId, { phase: e.target.value })} style={sel}>{PHASES.map(p => <option key={p}>{p}</option>)}</select></td>
          <td style={cell}><select value={d.discipline} onChange={e => update(item.taskId, { discipline: e.target.value })} style={sel}><option value="">Keep</option>{DISCIPLINES.map(v => <option key={v}>{v}</option>)}</select></td>
          <td style={cell}><select value={d.dtype} onChange={e => update(item.taskId, { dtype: e.target.value })} style={sel}>{DTYPES.map(v => <option key={v} value={v}>{v || 'Keep'}</option>)}</select></td>
          <td style={{ ...cell, textAlign: 'right', fontWeight: 700 }}>{fmtMoney(item.bac)}</td>
        </tr>
      })}</tbody>
    </table></div>
  </div>
}

// ─── Main panel ─────────────────────────────────────────────────────────────

export default function PhaseClassificationReport({ report, snapshotId, projectCode, defaultOpen = true }: {
  report: PhaseReport
  snapshotId?: number
  projectCode?: string
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [savedCount, setSavedCount] = useState(0)
  if (!report) return null

  const proj = projectCode ?? report.projectCode
  const cov = report.coverageBacPct
  const covColor = bandColor(report.coverageBand)
  const acceptedTypes = report.phaseLikeTypes.filter(t => t.accepted)
  const rejectedTypes = report.phaseLikeTypes.filter(t => !t.accepted)
  const phaseRows = [...report.phaseSplit].sort(
    (a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase))
  const reviewItems: ReviewItem[] = [
    ...(report.correctionCandidates ?? []).map(c => ({ ...c, currentPhase: c.currentPhase,
      phase: c.proposedPhase, reviewed: (c as any).decisionStatus === 'corrected', reason: 'WBS-authoritative correction' })),
    ...report.unmatched.map(u => ({ ...u, phase: 'OTH', reason: 'Missing code' })),
    ...report.fuzzyMatches.map(f => ({ ...f, wbsPath: `Matched “${f.target}” at ${f.score}%`, reason: 'Proposed — verify' })),
  ]

  const th: React.CSSProperties = { textAlign: 'left', fontSize: 10, fontWeight: 700, color: '#fff',
    background: D2.darkGreen, padding: '5px 10px', textTransform: 'uppercase', letterSpacing: 0.4 }
  const td: React.CSSProperties = { fontSize: 12, padding: '5px 10px', color: D2.navy,
    borderBottom: '1px solid var(--border)' }

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Title bar */}
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: D2.green, color: '#fff', padding: '10px 16px', border: 'none', cursor: 'pointer' }}>
        <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: 0.3 }}>
          ◈ Phase Classification Report{proj ? ` — ${proj}` : ''}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 700, background: covColor, borderRadius: 10,
            padding: '2px 10px' }}>
            {cov.toFixed(1)}% BAC classified
          </span>
          <span>{open ? '▾' : '▸'}</span>
        </span>
      </button>

      {open && (
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Coverage gauge + detection summary */}
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4,
                textTransform: 'uppercase' }}>Coverage (BAC-weighted)</div>
              <div style={{ height: 14, background: D2.lightGrey, borderRadius: 7, overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(cov, 100)}%`, height: '100%', background: covColor }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10,
                color: 'var(--text-muted)', marginTop: 2 }}>
                <span>red &lt;70</span><span>amber 70–89</span><span>green ≥90</span>
              </div>
            </div>
            {[
              { label: 'Primary source', value: SOURCE_LABELS[report.primarySource] ?? report.primarySource },
              { label: 'Project type', value: report.projectTypeDetected },
              { label: 'Activities', value: report.totalActivities.toLocaleString() },
              { label: 'Needs review', value: String(Math.max(report.reviewCount - savedCount, 0)) },
            ].map(kpi => (
              <div key={kpi.label} style={{ minWidth: 110 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  {kpi.label}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: D2.navy }}>{kpi.value}</div>
              </div>
            ))}
          </div>

          {/* Per-phase table */}
          <div>
            <SectionBanner>Phase split</SectionBanner>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 6 }}>
              <thead><tr>
                <th style={th}>Phase</th><th style={th}>Description</th>
                <th style={{ ...th, textAlign: 'right' }}>BAC</th>
                <th style={{ ...th, textAlign: 'right' }}>% BAC</th>
                <th style={{ ...th, textAlign: 'right' }}>Acts</th>
                <th style={{ ...th, textAlign: 'right' }}>% Acts</th>
              </tr></thead>
              <tbody>
                {phaseRows.map(p => (
                  <tr key={p.phase}>
                    <td style={{ ...td, fontWeight: 700 }}>{p.phase}</td>
                    <td style={td}>{PHASE_LABELS[p.phase] ?? ''}</td>
                    <td style={{ ...td, textAlign: 'right', color: D2.navy, fontWeight: 600 }}>{fmtMoney(p.bac)}</td>
                    <td style={{ ...td, textAlign: 'right', fontWeight: 700,
                      color: p.phase === 'OTH' && p.bacPct > 0 ? D2.red : D2.green }}>{p.bacPct.toFixed(1)}%</td>
                    <td style={{ ...td, textAlign: 'right' }}>{p.activityCount}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{p.countPct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Source + discipline splits */}
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 260px' }}>
              <SectionBanner>Detection sources</SectionBanner>
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {report.sourceSplit.map(s => (
                  <div key={s.source} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: D2.navy }}>
                      {SOURCE_LABELS[s.source] ?? s.source}
                      {s.source === 'fuzzy' && ' ⚠'}
                    </span>
                    <span style={{ fontWeight: 700, color: D2.navy }}>
                      {s.activityCount} acts · {s.bacPct.toFixed(1)}% BAC
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ flex: '1 1 260px' }}>
              <SectionBanner>Top disciplines (BAC)</SectionBanner>
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {report.disciplineSplit.slice(0, 6).map(d => (
                  <div key={d.discipline} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: D2.navy, width: 34 }}>{d.discipline}</span>
                    <div style={{ flex: 1, height: 10, background: D2.lightGrey, borderRadius: 5, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(d.bacPct, 100)}%`, height: '100%', background: D2.blue }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: D2.navy, width: 46, textAlign: 'right' }}>
                      {d.bacPct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {reviewItems.length > 0 && <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '10px 12px', background: 'rgba(212,160,23,.10)' }}>
              <b style={{ color: D2.navy, fontSize: 12 }}>{reviewItems.length.toLocaleString()} proposed assignments ready for Excel review</b>
              <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 3 }}>The browser shows a preview only. Download the controlled Excel above, correct decisions in Excel, then upload it for validation and adoption.</div>
            </div>
            <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse' }}>
              <thead><tr>{['Activity','WBS evidence','Existing','Proposed','Status'].map(h => <th key={h} style={{ ...th, textAlign: 'left' }}>{h}</th>)}</tr></thead>
              <tbody>{reviewItems.slice(0, 12).map(item => <tr key={item.taskId}>
                <td style={td}><b>{item.taskCode}</b><div>{item.taskName}</div></td>
                <td style={td}>{item.wbsPath || '—'}</td><td style={td}>{item.currentPhase || 'Missing'}</td>
                <td style={{ ...td, fontWeight: 700, color: D2.green }}>{item.phase}</td>
                <td style={td}>{item.reviewed ? <span style={{ color: D2.statusGreen, fontWeight: 700 }}>✓ Reviewed</span> : <span style={{ color: D2.orange, fontWeight: 700 }}>Excel review</span>}</td>
              </tr>)}</tbody>
            </table></div>
            {reviewItems.length > 12 && <div style={{ padding: 8, textAlign: 'center', fontSize: 10, color: 'var(--text-muted)' }}>Previewing 12 of {reviewItems.length.toLocaleString()} rows. The Excel register contains all rows.</div>}
          </div>}

          {/* Level anomalies */}
          <Collapsible title="WBS level anomalies" count={report.levelAnomalies.length} warn>
            {report.levelAnomalies.map((a, i) => (
              <div key={i} style={{ fontSize: 12, color: D2.navy, padding: '4px 0',
                borderBottom: '1px solid var(--border)' }}>
                {a.issue === 'phase_missing'
                  ? <>⚠ Phase <b>{a.phase}</b> not detected anywhere in the schedule</>
                  : <>⚠ Phase <b>{a.phase}</b> found at level {a.level}: “{a.name}” — expected at L1–L3</>}
              </div>
            ))}
          </Collapsible>

          {/* Source conflicts */}
          <Collapsible title="Code vs WBS conflicts" count={report.sourceConflicts.length} warn>
            {report.sourceConflicts.map((c, i) => (
              <div key={i} style={{ fontSize: 12, color: D2.navy, padding: '4px 0',
                borderBottom: '1px solid var(--border)' }}>
                {c.taskCode}: activity code says <b>{c.codePhase}</b>, WBS position says <b>{c.wbsPhase}</b>
              </div>
            ))}
          </Collapsible>

          {/* Name conflicts */}
          <Collapsible title="Multi-phase name conflicts" count={report.nameConflicts.length}>
            {report.nameConflicts.map((c, i) => (
              <div key={i} style={{ fontSize: 12, color: D2.navy, padding: '4px 0',
                borderBottom: '1px solid var(--border)' }}>
                [{c.kind}] “{c.name}” → <b>{c.chosen}</b> via “{c.chosenToken}” (earliest keyword);
                also matched {c.rejected.map(r => `${r.phase} (“${r.token}”)`).join(', ')}
              </div>
            ))}
          </Collapsible>

          {/* Code type detection */}
          <Collapsible title="Activity code types analysed" count={report.phaseLikeTypes.length}>
            {acceptedTypes.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                {acceptedTypes.map(t => (
                  <div key={t.typeName + t.scope} style={{ fontSize: 12, color: D2.statusGreen, padding: '3px 0' }}>
                    ✓ <b>{t.typeName}</b> ({t.scope}) — {t.reason}
                  </div>
                ))}
              </div>
            )}
            {rejectedTypes.map(t => (
              <div key={t.typeName + t.scope} style={{ fontSize: 12, color: 'var(--text-muted)', padding: '3px 0' }}>
                ✗ {t.typeName} ({t.scope}) — {t.reason}
              </div>
            ))}
          </Collapsible>
        </div>
      )}
    </div>
  )
}

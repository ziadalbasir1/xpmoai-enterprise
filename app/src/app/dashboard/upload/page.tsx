'use client'
import { useState, useCallback, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from '@/lib/i18n'
import PhaseClassificationReport from '@/components/phase/PhaseClassificationReport'

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error'

function UploadPageInner() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const parentId     = searchParams.get('parent')   // set when re-uploading a rejected file
  const defaultType  = (searchParams.get('type') as 'baseline' | 'update') || 'baseline'

  const [file, setFile]               = useState<File | null>(null)
  const [name, setName]               = useState('')
  const [snapshotType, setSnapshotType] = useState<'baseline' | 'update'>(defaultType)
  const [status, setStatus]           = useState<UploadStatus>('idle')
  const [message, setMessage]         = useState('')
  const [dragOver, setDragOver]       = useState(false)
  const { t } = useTranslation()
  const [result, setResult]           = useState<{ total_projects: number; total_activities: number; bac: number; spi: number; cpi: number } | null>(null)
  const [evFile, setEvFile]           = useState<File | null>(null)
  const [evBusy, setEvBusy]           = useState(false)
  const [evMsg, setEvMsg]             = useState('')
  const [evErr, setEvErr]             = useState('')
  // Phase Intelligence (additive): recognition report returned by the upload API
  const [phaseReport, setPhaseReport] = useState<any>(null)
  const [phaseSnapId, setPhaseSnapId] = useState<number | undefined>(undefined)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files[0]
    if (dropped) {
      setFile(dropped)
      if (!name) setName(dropped.name.replace(/\.(xer|xlsx|xls)$/i, ''))
    }
  }, [name])

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    if (picked) {
      setFile(picked)
      if (!name) setName(picked.name.replace(/\.(xer|xlsx|xls)$/i, ''))
    }
  }

  const handleUpload = async () => {
    if (!file) return
    setStatus('uploading')
    setMessage('')

    const formData = new FormData()
    formData.append('file', file)
    formData.append('name', name || file.name)
    formData.append('snapshot_type', snapshotType)
    if (parentId) formData.append('parent_snapshot_id', parentId)

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const json = await res.json()

      if (!res.ok) {
        setStatus('error')
        setMessage(json.error || 'Upload failed')
        return
      }

      setStatus('success')
      setResult(json.summary)
      setMessage('File processed successfully!')
      // Additive: phase classification report (single-file uploads; ZIPs show per-file reports in the Directory)
      setPhaseReport(json.phase ?? null)
      setPhaseSnapId(typeof json.snapshotId === 'number' ? json.snapshotId : undefined)
    } catch {
      setStatus('error')
      setMessage('Network error — please try again')
    }
  }

  const handleEvUpload = async () => {
    if (!evFile) return
    setEvBusy(true); setEvMsg(''); setEvErr('')
    const fd = new FormData()
    fd.append('file', evFile)
    try {
      const res = await fetch('/api/upload/ev', { method: 'POST', body: fd })
      const json = await res.json()
      if (!res.ok) { setEvErr(json.error || 'EV update failed'); return }
      setEvMsg(`✓ ${json.snapshotsUpdated} snapshot(s) updated from ${json.projectsInFile} project(s) in the file${json.unmatchedInFile ? ` · ${json.unmatchedInFile} project(s) in the file had no matching snapshot` : ''}`)
      setEvFile(null)
    } catch {
      setEvErr('Network error — please try again')
    } finally {
      setEvBusy(false)
    }
  }

  const fmt = (n: number) => {
    if (n >= 1_000_000_000) return `SAR ${(n / 1_000_000_000).toFixed(2)}B`
    if (n >= 1_000_000)     return `SAR ${(n / 1_000_000).toFixed(1)}M`
    return `SAR ${n.toLocaleString()}`
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div>
        <div className="section-title mb-1">{t('upload.scheduleControl')}</div>
        <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>
          {t('upload.uploadSchedule','Upload Schedule')}
          {parentId && <span className="text-base font-normal ml-3" style={{ color: 'var(--accent-gold)' }}>
{t('upload.reuploadFor')} #{parentId}
          </span>}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          Upload a P6 XER or XML file. Baselines go through DCMA review before approval.
        </p>
      </div>

      {/* Persistent handoff to the current uploaded schedule analysis. */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Uploaded schedule
            </div>
            <div className="mt-1 font-semibold text-slate-800">
              Snapshot #29 is ready for activity-code review.
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Analyse, correct and approve the proposed phase and discipline codes.
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push('/dashboard/projects?snapshot=29&tab=actions')}
            className="shrink-0 rounded-lg bg-[#2d5a27] px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-[#244a20]"
          >
            Analyse Codes →
          </button>
        </div>
      </div>

      {/* Schedule type selector */}
      {status !== 'success' && (
        <div>
          <div className="text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
            {t('upload.typeLabel')}
          </div>
          <div className="flex gap-3">
            {([
              { value: 'baseline', label: `📋 ${t('upload.typeBaseline')}`, desc: 'New baseline schedule — requires DCMA review and approval' },
              { value: 'update',   label: `↻ ${t('upload.typeUpdate','Update')}`, desc: 'Progress update against an approved baseline' },
            ] as const).map(opt => (
              <button key={opt.value} onClick={() => setSnapshotType(opt.value)}
                className="flex-1 p-4 rounded-lg text-left transition-all"
                style={{
                  border: snapshotType === opt.value ? '2px solid var(--brand-primary)' : '2px solid var(--border)',
                  background: snapshotType === opt.value ? 'rgba(45,90,39,0.06)' : 'var(--surface-1)',
                }}>
                <div className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{opt.label}</div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Drop zone */}
      {status !== 'success' && (
        <div
          onDrop={handleDrop}
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onClick={() => document.getElementById('file-input')?.click()}
          className="card p-10 flex flex-col items-center justify-center cursor-pointer transition-all"
          style={{
            border: dragOver ? '2px dashed var(--brand-primary)' : '2px dashed var(--border)',
            background: dragOver ? 'rgba(45,90,39,0.05)' : 'transparent',
            minHeight: 200,
          }}>
          <input id="file-input" type="file" accept=".xer,.xlsx,.xls" className="hidden" onChange={handleFile} />
          <div className="text-4xl mb-4">📁</div>
          {file ? (
            <>
              <div className="font-medium" style={{ color: 'var(--brand-primary)' }}>{file.name}</div>
              <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                {(file.size / 1024).toFixed(0)} KB — click to change
              </div>
            </>
          ) : (
            <>
              <div className="font-medium" style={{ color: 'var(--text-primary)' }}>{t('upload.dropXer')}</div>
              <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{t('upload.dropXerSub')}</div>
            </>
          )}
        </div>
      )}

      {/* Snapshot name */}
      {file && status !== 'success' && (
        <div>
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
            {t('upload.snapshotName')}
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Q2 2025 Portfolio Update"
            className="input"
          />
        </div>
      )}

      {/* Error message */}
      {status === 'error' && (
        <div className="rounded-lg px-4 py-3 text-sm"
          style={{ background: 'rgba(139,26,26,0.10)', border: '1px solid rgba(139,26,26,0.25)', color: 'var(--accent-red)' }}>
          ⚠ {message}
        </div>
      )}

      {/* Success result */}
      {status === 'success' && result && (
        <div className="card p-6 space-y-4">
          <div className="text-sm font-medium" style={{ color: '#2d5a27' }}>{t('upload.uploadSuccessMsg')}</div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Projects',    value: result.total_projects },
              { label: 'Activities',  value: result.total_activities.toLocaleString() },
              { label: 'BAC',         value: fmt(result.bac) },
              { label: 'SPI / CPI',   value: `${result.spi.toFixed(3)} / ${result.cpi.toFixed(3)}` },
            ].map(s => (
              <div key={s.label} className="kpi-card">
                <div className="section-title">{s.label}</div>
                <div className="font-display font-bold text-xl mt-1" style={{ color: 'var(--brand-primary)' }}>{s.value}</div>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-green-200 bg-green-50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-green-700">Next step</div>
            <div className="mt-1 text-sm font-semibold text-slate-700">
              Review the generated activity-code analysis, correct proposals, and prepare the controlled Excel package.
            </div>
          </div>
          <button
            onClick={() => router.push(phaseSnapId
              ? `/dashboard/projects?snapshot=${phaseSnapId}&tab=actions`
              : '/workspace/data-organizer?source=upload')}
            className="w-full rounded-lg bg-[#2d5a27] px-4 py-3 text-sm font-black text-white">
            Continue to Code Analysis →
          </button>
          <button onClick={() => router.push('/dashboard')} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">
            {t('upload.viewDashboard')}
          </button>
        </div>
      )}

      {/* Phase Classification Report (additive panel — §5.1) */}
      {status === 'success' && phaseReport && (
        <PhaseClassificationReport report={phaseReport} snapshotId={phaseSnapId} />
      )}

      {/* Upload button */}
      {file && status !== 'success' && (
        <button
          onClick={handleUpload}
          disabled={status === 'uploading'}
          className="btn-primary w-full flex items-center justify-center gap-2">
          {status === 'uploading' ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
{t('upload.processingFile')}
            </>
          ) : `Upload ${file.name}`}
        </button>
      )}

      {/* Weekly P6 EV Update */}
      <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 20, background: 'var(--surface-1)' }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#1E3D1A', marginBottom: 6 }}>
          Weekly P6 EV Update
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
          Upload the P6 Projects EV export (Excel or CSV) to apply P6&apos;s own calculated values
          — SPI, CPI, Earned Value, Planned Value, AC, EAC — to all matching projects at once.
          Recommended every Saturday after the weekly update cycle.
        </p>
        <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt"
          onChange={e => setEvFile(e.target.files?.[0] || null)}
          style={{ fontSize: 12, marginBottom: 10, display: 'block' }} />
        {evErr && <div style={{ fontSize: 12, color: '#8B1A1A', marginBottom: 8 }}>⚠ {evErr}</div>}
        {evMsg && <div style={{ fontSize: 12, color: '#196B24', fontWeight: 600, marginBottom: 8 }}>{evMsg}</div>}
        <button onClick={handleEvUpload} disabled={!evFile || evBusy}
          className="w-full py-2 rounded-lg text-sm font-bold text-white"
          style={{ background: !evFile || evBusy ? '#aaa' : '#0E2841', cursor: !evFile || evBusy ? 'not-allowed' : 'pointer', border: 'none' }}>
          {evBusy ? 'Updating…' : 'Apply P6 EV Data'}
        </button>
      </div>

      {/* Back link */}
      <button
        onClick={() => router.push('/dashboard/directory')}
        className="text-sm w-full text-center"
        style={{ color: 'var(--text-muted)' }}>
{t('upload.backToDirectory')}
      </button>
    </div>
  )
}

export default function UploadPage() {
  return (
    <Suspense>
      <UploadPageInner />
    </Suspense>
  )
}

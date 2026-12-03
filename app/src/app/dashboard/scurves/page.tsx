'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useTranslation } from '@/lib/i18n'
import EpsSelector from '@/components/EpsSelector'
import SearchableCheckboxSelector from '@/components/selectors/SearchableCheckboxSelector'
import {SCURVE_AXIS_TICK,SCURVE_THEME} from '@/components/charts/scurveTheme'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Project {
  projectId: number
  projectName: string
  projectTitle: string
  contractor: string
  dataDate: string
  plannedStart: string
  scheduledFinish: string
  activityCount: number
  completeCount: number
  activeCount: number
  bac: number
  bcwp: number
  bcws: number
  ac: number
  eac: number
  spi: number
  cpi: number
  cpiFlag?: string
  pctComplete: number
  rag: string
  currency: string
}

interface SCurvePoint {
  period: string      // display label e.g. "Jan 23"
  periodicPlanned: number
  periodicActual: number | null
  periodicEarned: number | null
  plannedCum: number
  earnedCum: number | null
  actualCum: number | null
}

// ─── Design tokens ────────────────────────────────────────────────────────────

const D2 = {
  green:       '#2D5A27',
  darkGreen:   '#1E3D1A',
  lightGreen:  '#CBD8B0',
  navy:        '#0E2841',
  lightGrey:   '#F2F2F2',
  orange:      '#237B8B',
  blue:        '#1F4E79',
  purple:      '#7030A0',
  red:         '#8B1A1A',
  statusGreen: '#196B24',
  statusAmber: '#258B88',
  chartPlanned:   '#2D5A27',
  chartEarned:    '#8B1A1A',
  chartActual:    '#1F4E79',
  chartRemaining: '#237B8B',
  todayLine:      '#6B7280',
}

// ─── Formatters ───────────────────────────────────────────────────────────────

const fmt = (n: number, currency = 'SAR') => {
  if (!n || isNaN(n)) return '—'
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(0)}K`
  return `${sign}${abs.toFixed(0)}`
}

const fmtAxis = (n: number) => {
  if (!n || isNaN(n)) return '0'
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${(abs / 1e9).toFixed(1)}B`
  if (abs >= 1e6) return `${(abs / 1e6).toFixed(1)}M`
  if (abs >= 1e3) return `${(abs / 1e3).toFixed(0)}K`
  return `${abs.toFixed(0)}`
}

const ragColor = (rag: string) => {
  if (rag === 'green') return D2.statusGreen
  if (rag === 'red')   return D2.red
  return D2.statusAmber
}

const cpiColor = (cpi: number) => {
  if (cpi >= 0.95) return D2.statusGreen
  if (cpi >= 0.80) return D2.statusAmber
  return D2.red
}

// ─── Convert raw DB/bridge rows → SCurvePoint[] ───────────────────────────────
// Input rows: { period/date/month: string, plannedCum, earnedCum, actualCum }
// We derive periodic deltas from consecutive cumulative values.

function buildCurvePoints(rows: any[]): SCurvePoint[] {
  if (!rows || rows.length === 0) return []

  return rows.map((r, i) => {
    const prev        = i > 0 ? rows[i - 1] : null
    const plannedCum  = Number(r.plannedCum  ?? r.planned_cum  ?? 0)
    const earnedRaw   = r.earnedCum !== undefined ? r.earnedCum : r.earned_cum
    const actualRaw   = r.actualCum !== undefined ? r.actualCum : r.actual_cum
    const earnedCum   = earnedRaw == null ? null : Number(earnedRaw)
    const actualCum   = actualRaw == null ? null : Number(actualRaw)
    const prevPlanned = prev ? Number(prev.plannedCum ?? prev.planned_cum ?? 0) : 0
    const prevActualRaw = prev ? (prev.actualCum !== undefined ? prev.actualCum : prev.actual_cum) : 0
    const prevEarnedRaw = prev ? (prev.earnedCum !== undefined ? prev.earnedCum : prev.earned_cum) : 0
    const prevActual  = prevActualRaw == null ? null : Number(prevActualRaw)
    const prevEarned  = prevEarnedRaw == null ? null : Number(prevEarnedRaw)

    // Period label: prefer pre-formatted month string, else format from date
    let period = r.period ?? r.month ?? ''
    if (!period && (r.date || r.period_date)) {
      const d = new Date(r.date ?? r.period_date)
      period = d.toLocaleString('en', { month: 'short', year: '2-digit' })
    }

    return {
      period,
      periodicPlanned: Math.max(0, plannedCum - prevPlanned),
      periodicActual:  actualCum == null || prevActual == null ? null : Math.max(0, actualCum - prevActual),
      periodicEarned:  earnedCum == null || prevEarned == null ? null : Math.max(0, earnedCum - prevEarned),
      plannedCum,
      earnedCum,
      actualCum,
    }
  })
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────

const SCurveTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: SCURVE_THEME.tooltip.backgroundColor, border: SCURVE_THEME.tooltip.border,
      borderRadius: 6, padding: '10px 14px', fontSize: 12,
      boxShadow: '0 2px 8px rgba(0,0,0,0.15)', minWidth: 210,
    }}>
      <div style={{ fontWeight: 700, color: SCURVE_THEME.axis, marginBottom: 6 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 2 }}>
          <span style={{ color: p.color }}>{p.name}</span>
          <span style={{ fontWeight: 600, color: SCURVE_THEME.axis }}>{fmtAxis(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SCurvesPage() {
  const [projects, setProjects]         = useState<Project[]>([])
  const [scurveData, setScurveData]     = useState<SCurvePoint[]>([])
  const [disciplineOptions,setDisciplineOptions]=useState<Array<{value:string;label:string;description?:string}>>([])
  const [selectedDisciplines,setSelectedDisciplines]=useState<string[]>(['all'])
  const [phaseOptions,setPhaseOptions]=useState<Array<{value:string;label:string;description?:string}>>([])
  const [selectedPhases,setSelectedPhases]=useState<string[]>(['all'])
  const [selectedYear,setSelectedYear]=useState('')
  const [comparisonCurves,setComparisonCurves]=useState<Array<{discipline:string;data:SCurvePoint[]}>>([])
  const [selectedId, setSelectedId]     = useState<number | null>(null)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [loading, setLoading]           = useState(true)
  const [scurveLoading, setScurveLoading] = useState(false)
  const [scurveError, setScurveError]   = useState('')
  const [error, setError]               = useState('')
  const [search, setSearch]             = useState('')
  const [ragFilter, setRagFilter]       = useState('all')
  const [sortField, setSortField]       = useState<keyof Project>('projectName')
  const [sortDir, setSortDir]           = useState<'asc' | 'desc'>('asc')
  const [dataSource, setDataSource]     = useState<'live' | 'upload'>('upload')
  const [isMobile, setIsMobile]         = useState(false)
  const [chartFullscreen, setChartFullscreen] = useState(false)
  const [shownEps, setShownEps]         = useState<Set<string>>(new Set())
  const [shownGroups, setShownGroups]   = useState<Set<string>>(new Set())
  const { t } = useTranslation()
  useEffect(()=>{
    const saved=localStorage.getItem('xpmo-data-source')||localStorage.getItem('xpmoai-source')
    setDataSource(saved==='live'?'live':'upload')
    const listener=(event:Event)=>{
      const source=(event as CustomEvent<'live'|'upload'>).detail
      if(source==='live'||source==='upload')setDataSource(source)
    }
    window.addEventListener('xpmo-data-source-change',listener)
    return()=>window.removeEventListener('xpmo-data-source-change',listener)
  },[])
  const changeDataSource=(source:'live'|'upload')=>{
    localStorage.setItem('xpmo-data-source',source)
    localStorage.setItem('xpmoai-source',source)
    window.dispatchEvent(new CustomEvent('xpmo-data-source-change',{detail:source}))
  }
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // ── Load project list ──────────────────────────────────────────────────────

  const loadProjects = useCallback(async () => {
    setLoading(true)
    setError('')
    setSelectedId(null)
    setSelectedProject(null)
    setScurveData([])

    try {
      let data: Project[] = []

      if (dataSource === 'live') {
        if (shownEps.size === 0) { setProjects([]); setLoading(false); return }
        const res = await fetch(`/api/live/projects?eps=${encodeURIComponent(Array.from(shownEps).join(','))}`)
        if (!res.ok) throw new Error('Bridge unavailable')
        const json = await res.json()
        data = (json.projects || []).map((p: any) => ({
          projectId:      p.projectId,
          projectName:    p.projectName,
          projectTitle:   p.projectTitle || p.projectName,
          contractor:     p.contractor || '',
          dataDate:       p.dataDate || '',
          plannedStart:   p.plannedStart || '',
          scheduledFinish: p.scheduledFinish || '',
          activityCount:  p.activityCount || 0,
          completeCount:  p.completeCount || 0,
          activeCount:    p.activeCount || 0,
          bac:  p.bac  || 0,
          bcwp: p.bcwp || 0,
          bcws: p.bcws || 0,
          ac:   p.ac   || 0,
          eac:  p.eac  || 0,
          spi:  p.spi  || 0,
          cpi:  p.cpi  || 0,
          pctComplete: p.pctComplete || 0,
          rag: p.rag || (p.cpi >= 0.95 ? 'green' : p.cpi >= 0.80 ? 'amber' : 'red'),
          currency: p.currency || 'SAR',
        }))
      } else {
        if (shownGroups.size === 0) { setProjects([]); setLoading(false); return }
        const res = await fetch(`/api/portfolio/snapshots?group=${encodeURIComponent(Array.from(shownGroups).join(','))}`)
        if (!res.ok) throw new Error('Failed to load snapshots')
        const json = await res.json()
        data = (json.snapshots || [])
          .map((s: any) => ({
            projectId:       s.id,
            projectName:     s.project_id || s.filename || s.file_name,
            projectTitle:    s.project_name || s.project_id || s.file_name,
            contractor:      '',
            dataDate:        s.data_date || '',
            plannedStart:    s.planned_start || '',
            scheduledFinish: s.scheduled_finish || '',
            activityCount:   s.total_activities || s.activity_count || 0,
            completeCount:   s.complete_activities || s.complete_count || 0,
            activeCount:     s.active_activities || s.active_count || 0,
            bac:  Number(s.bac)  || 0,
            bcwp: Number(s.bcwp) || 0,
            bcws: Number(s.bcws) || 0,
            ac:   Number(s.acwp ?? s.ac) || 0,
            eac:  Number(s.eac)  || 0,
            spi:  Number(s.spi)  || 0,
            cpi:  Number(s.cpi)  || 0,
            pctComplete: Number(s.pct_complete ?? s.percent_complete) || 0,
            rag: Number(s.spi) >= 1.0 && Number(s.cpi) >= 0.95 ? 'green'
               : Number(s.spi) >= 0.75 || Number(s.cpi) >= 0.85 ? 'amber'
               : 'red',
            currency: s.currency || 'USD',
          }))
      }

      setProjects(data)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [dataSource, shownEps, shownGroups])

  useEffect(() => { loadProjects() }, [loadProjects])

  useEffect(()=>{
    if(dataSource!=='live'||!selectedId){setDisciplineOptions([]);setSelectedDisciplines(['all']);return}
    const controller=new AbortController()
    fetch(`/api/live/disciplines?project_ids=${selectedId}`,{signal:controller.signal,cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error();const data=await response.json();setDisciplineOptions((data.disciplines||[]).map((item:{code:string;name:string})=>({value:String(item.code),label:`${item.code} — ${item.name}`,description:item.name})));setSelectedDisciplines(current=>current.filter(value=>value==='all'||(data.disciplines||[]).some((item:{code:string})=>item.code===value)).slice(0,2))}).catch(()=>{if(!controller.signal.aborted)setDisciplineOptions([])})
    return()=>controller.abort()
  },[dataSource,selectedId])

  useEffect(()=>{
    if(dataSource!=='live'||!selectedId){setPhaseOptions([]);setSelectedPhases(['all']);return}
    const controller=new AbortController()
    fetch(`/api/live/phases?project_ids=${selectedId}`,{signal:controller.signal,cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error();const data=await response.json();setPhaseOptions((data.phases||[]).map((item:{code:string;name:string})=>({value:String(item.code),label:`${item.code} — ${item.name}`,description:item.name})));setSelectedPhases(current=>current.filter(value=>value==='all'||(data.phases||[]).some((item:{code:string})=>item.code===value)).slice(0,1))}).catch(()=>{if(!controller.signal.aborted)setPhaseOptions([])})
    return()=>controller.abort()
  },[dataSource,selectedId])

  // ── Load S-Curve for selected project ────────────────────────────────────

  useEffect(() => {
    if (!selectedId) return

    setScurveLoading(true)
    setScurveData([])
    setComparisonCurves([])
    setScurveError('')

    const fetchScurve = async () => {
      try {
        let rows: any[] = []

        if (dataSource === 'live') {
          // Live: bridge returns { scurve: [{ month, plannedCum, actualCum, earnedCum }] }
          const scopes=selectedDisciplines.includes('all')||selectedDisciplines.length===0?['']:selectedDisciplines
          const phase=selectedPhases.includes('all')?'':selectedPhases[0]||''
          const results=await Promise.all(scopes.map(async discipline=>{const query=new URLSearchParams();if(discipline)query.set('discipline',discipline);if(phase)query.set('phase',phase);if(selectedYear)query.set('year',selectedYear);const res=await fetch(`/api/live/scurve/${selectedId}${query.size?`?${query}`:''}`);if(!res.ok){const j=await res.json().catch(()=>({}));throw new Error(j.error||`Bridge error (${res.status})`)}return {discipline:discipline||'All Disciplines',json:await res.json()}}))
          const json = results[0].json
          // Bridge returns cumulative values in thousands — restore to raw
          // currency units so the M/B-aware axis renders correctly (matches
          // the upload path, which stores raw SAR).
          rows = (json.scurve || []).map((r: any) => ({
            ...r,
            plannedCum: Number(r.plannedCum ?? r.planned_cum ?? 0) * 1000,
            earnedCum:  (r.earnedCum !== undefined ? r.earnedCum : r.earned_cum) == null ? null : Number(r.earnedCum !== undefined ? r.earnedCum : r.earned_cum) * 1000,
            actualCum:  (r.actualCum !== undefined ? r.actualCum : r.actual_cum) == null ? null : Number(r.actualCum !== undefined ? r.actualCum : r.actual_cum) * 1000,
          }))
          if(results.length===2)setComparisonCurves(results.map(result=>({discipline:result.discipline,data:buildCurvePoints((result.json.scurve||[]).map((r:any)=>({...r,plannedCum:Number(r.plannedCum??r.planned_cum??0)*1000,earnedCum:(r.earnedCum!==undefined?r.earnedCum:r.earned_cum)==null?null:Number(r.earnedCum!==undefined?r.earnedCum:r.earned_cum)*1000,actualCum:(r.actualCum!==undefined?r.actualCum:r.actual_cum)==null?null:Number(r.actualCum!==undefined?r.actualCum:r.actual_cum)*1000})))})))
        } else {
          // Upload: /api/portfolio/project?snapshot=ID returns { scurve: [{ date, plannedCum, earnedCum, actualCum }] }
          const res = await fetch(`/api/portfolio/project?snapshot=${selectedId}`)
          if (!res.ok) {
            const j = await res.json().catch(() => ({}))
            throw new Error(j.error || 'Failed to load project data')
          }
          const json = await res.json()
          rows = json.scurve || []
        }

        setScurveData(buildCurvePoints(rows))
      } catch (e: any) {
        setScurveData([])
        setScurveError(e?.message || 'Failed to load S-Curve data')
      } finally {
        setScurveLoading(false)
      }
    }

    fetchScurve()
  }, [selectedId, dataSource, selectedDisciplines,selectedPhases,selectedYear])

  const displayScurveData=useMemo(()=>{
    if(comparisonCurves.length!==2)return scurveData
    const periods=new Map<string,Record<string,string|number|null>>()
    comparisonCurves.forEach((curve,index)=>curve.data.forEach(point=>{const row=periods.get(point.period)||{period:point.period};row[`d${index}Planned`]=point.plannedCum;row[`d${index}Earned`]=point.earnedCum;row[`d${index}Actual`]=point.actualCum;periods.set(point.period,row)}))
    return [...periods.values()]
  },[comparisonCurves,scurveData])

  // ── Filtering + sorting ───────────────────────────────────────────────────

  const filtered = projects
    .filter(p => {
      const q = search.toLowerCase()
      const matchSearch = !q
        || p.projectName.toLowerCase().includes(q)
        || p.projectTitle.toLowerCase().includes(q)
        || p.contractor.toLowerCase().includes(q)
      const matchRag = ragFilter === 'all' || p.rag === ragFilter
      return matchSearch && matchRag
    })
    .sort((a, b) => {
      const av = a[sortField], bv = b[sortField]
      if (typeof av === 'number' && typeof bv === 'number')
        return sortDir === 'asc' ? av - bv : bv - av
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })

  const handleSort = (field: keyof Project) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  const handleSelectProject = (p: Project) => {
    setSelectedId(p.projectId)
    setSelectedProject(p)
  }

  // Data date reference line
  const dataDateLabel = selectedProject?.dataDate
    ? (() => {
        const d = new Date(selectedProject.dataDate)
        return d.toLocaleString('en', { month: 'short', year: '2-digit' })
      })()
    : null

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#F8F9FA', overflow: 'hidden' }}>

      {/* ── Header ── */}
      <div style={{
        background: D2.green, color: '#fff', padding: '0 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 52, flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: 2, opacity: 0.8 }}>{t('scurves.module')}</span>
          <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.3)' }} />
          <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: 0.5 }}>{t('scurves.title')}</span>
          {selectedProject && (
            <>
              <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.3)' }} />
              <span style={{ fontSize: 13, opacity: 0.9,
                maxWidth: isMobile ? 160 : 420,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                display: 'block' }}
                title={`${selectedProject.projectName} — ${selectedProject.projectTitle}`}>
                {selectedProject.projectName}
                {selectedProject.projectTitle !== selectedProject.projectName ? ` — ${selectedProject.projectTitle}` : ''}
              </span>
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', borderRadius: 6, overflow: 'hidden' }}>
            {(['upload', 'live'] as const).map(src => (
              <button key={src} onClick={() => changeDataSource(src)} style={{
                padding: '5px 14px', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600,
                background: dataSource === src ? '#fff' : 'transparent',
                color: dataSource === src ? D2.green : '#fff',
                transition: 'all 0.15s',
              }}>
                {src === 'live' ? t('scurves.live') : t('scurves.uploadMode')}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 12, opacity: 0.8 }}>
            {projects.length} projects{selectedProject?.dataDate ? ` · ${selectedProject.dataDate.slice(0, 10)}` : ''}
          </span>
        </div>
      </div>

      {/* ── EPS Show/Hide selector ── */}
      <div style={{ padding: '12px 24px 0', flexShrink: 0, position: 'relative', zIndex: 30 }}>
        <EpsSelector
          mode={dataSource === 'live' ? 'live' : 'upload'}
          shown={dataSource === 'live' ? shownEps : shownGroups}
          onChange={next => (dataSource === 'live' ? setShownEps(next) : setShownGroups(next))}
        />
      </div>

      {/* ── Chart Section ── */}
      <div style={{
        background: '#5a151b', borderBottom: '2px solid #7f2931', color: '#fff7f7',
        padding: isMobile ? '10px 12px 12px' : '14px 24px 16px', flexShrink: 0,
      }}>
        {/* Project selector + KPI strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: '#ffe7e9', letterSpacing: 1 }}>
            {t('scurves.selectProject')}
          </label>
          <div style={{minWidth:320,maxWidth:520,flex:'1 1 360px'}}><SearchableCheckboxSelector
            label={t('scurves.selectProject')}
            options={projects.map(project=>({value:String(project.projectId),label:project.projectName,description:project.projectTitle!==project.projectName?project.projectTitle:undefined,meta:project.dataDate?.slice(0,10)}))}
            selected={selectedId?[String(selectedId)]:[]}
            onChange={values=>{const project=projects.find(item=>item.projectId===Number(values[0]));if(project)handleSelectProject(project);else setSelectedId(null)}}
            multiple={false} placeholder={t('scurves.selectPlaceholder')}
          /></div>
          {dataSource==='live'&&selectedId&&<div style={{minWidth:320,maxWidth:560,flex:'1 1 380px'}}><SearchableCheckboxSelector
            label="Disciplines" options={disciplineOptions} selected={selectedDisciplines}
            onChange={setSelectedDisciplines} maximum={2} allOption={{value:'all',label:'All Disciplines'}}
            placeholder="All or up to two disciplines" emptyMessage="No assigned disciplines are available for this project."
          /></div>}
          {dataSource==='live'&&selectedId&&<div style={{minWidth:300,maxWidth:500,flex:'1 1 340px'}}><SearchableCheckboxSelector label="Phases" options={phaseOptions} selected={selectedPhases} onChange={setSelectedPhases} maximum={1} allOption={{value:'all',label:'All Phases'}} placeholder="All or one phase" emptyMessage="No assigned phases are available for this project." /></div>}
          {dataSource==='live'&&selectedId&&<label style={{fontSize:11,fontWeight:700,color:'#ffe7e9'}}>CALENDAR YEAR<select value={selectedYear} onChange={event=>setSelectedYear(event.target.value)} style={{display:'block',height:40,minWidth:150,marginTop:4,border:'1px solid #CBD5E1',borderRadius:6,padding:'0 10px',background:'#fff',color:'#0e2841'}}><option value="">All Years</option>{Array.from({length:21},(_,i)=>String(new Date().getFullYear()+5-i)).map(year=><option key={year} value={year}>{year}</option>)}</select></label>}

          {selectedProject && (
            <div style={{ display: 'flex', gap: isMobile ? 8 : 14, marginLeft: 8,
              overflowX: isMobile ? 'auto' : 'visible',
              WebkitOverflowScrolling: 'touch',
              flexWrap: isMobile ? 'nowrap' : 'wrap',
              paddingBottom: isMobile ? 4 : 0 } as React.CSSProperties}>
              {[
                { label: 'BAC',  value: fmt(selectedProject.bac,  selectedProject.currency), color: D2.navy },
                { label: 'BCWS (PV)', value: fmt(selectedProject.bcws, selectedProject.currency), color: D2.blue },
                { label: 'BCWP (EV)', value: fmt(selectedProject.bcwp, selectedProject.currency), color: D2.green },
                { label: 'ACWP (AC)', value: fmt(selectedProject.ac,   selectedProject.currency), color: D2.orange },
                { label: 'EAC',  value: fmt(selectedProject.eac,  selectedProject.currency), color: selectedProject.eac > selectedProject.bac ? D2.red : D2.statusGreen },
                { label: 'SPI',  value: selectedProject.spi > 0 ? selectedProject.spi.toFixed(3) : '—', color: selectedProject.spi >= 0.95 ? D2.statusGreen : D2.statusAmber },
                { label: 'CPI',  value: selectedProject.cpi > 0 ? selectedProject.cpi.toFixed(3) : '—', color: cpiColor(selectedProject.cpi) },
              ].map(k => (
                <div key={k.label} style={{ textAlign: 'center', flexShrink: 0,
                  minWidth: isMobile ? 48 : undefined,
                  background: isMobile ? D2.lightGrey : 'transparent',
                  borderRadius: isMobile ? 4 : 0,
                  padding: isMobile ? '4px 6px' : 0 }}>
                  <div style={{ fontSize: 9, color: '#f4cbd0', fontWeight: 600, letterSpacing: 0.5 }}>{k.label}</div>
                  <div style={{ fontSize: isMobile ? 12 : 13, fontWeight: 700, color: '#fff7f7' }}>{k.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chart */}
        {/* Full-screen chart overlay */}
        {chartFullscreen && scurveData.length > 0 && (
          <div style={{ position: 'fixed', inset: 0, background: SCURVE_THEME.background, zIndex: 9999,
            display: 'flex', flexDirection: 'column' }}>
            <div style={{ background: D2.green, padding: '10px 16px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <span style={{ color: 'white', fontWeight: 700, fontSize: 13 }}>
                {selectedProject?.projectName} — S-Curve
              </span>
              <button onClick={() => setChartFullscreen(false)}
                style={{ background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none',
                  borderRadius: 4, padding: '6px 14px', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
                {t('scurves.closeFullScreen')}
              </button>
            </div>
            <div style={{ flex: 1, padding: '12px', background: SCURVE_THEME.background }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={displayScurveData as SCurvePoint[]} margin={{ top: 18, right: 34, left: 34, bottom: 42 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={SCURVE_THEME.grid} />
                  <XAxis dataKey="period" tick={SCURVE_AXIS_TICK} axisLine={{stroke:SCURVE_THEME.grid}} tickLine={false} angle={-35} textAnchor="end" height={58} interval="preserveStartEnd" />
                  <YAxis yAxisId="bar" tick={SCURVE_AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={fmtAxis} width={64} />
                  <YAxis yAxisId="line" orientation="right" tick={SCURVE_AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={fmtAxis} width={64} />
                  <Tooltip content={<SCurveTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4, color:SCURVE_THEME.axis }} />
                  {dataDateLabel && (
                    <ReferenceLine yAxisId="bar" x={dataDateLabel} stroke={D2.todayLine} strokeWidth={2}
                      label={{ value: 'Data Date', position: 'top', fontSize: 9, fill: D2.red }} />
                  )}
                  {comparisonCurves.length===2?comparisonCurves.flatMap((curve,index)=>[
                    <Line key={`${curve.discipline}-pv-full`} yAxisId="line" type="monotone" dataKey={`d${index}Planned`} name={`${curve.discipline} PV`} stroke={index?SCURVE_THEME.comparison[0]:SCURVE_THEME.planned} strokeWidth={2.5} dot={false}/>,
                    <Line key={`${curve.discipline}-ev-full`} yAxisId="line" type="monotone" dataKey={`d${index}Earned`} name={`${curve.discipline} EV`} stroke={index?SCURVE_THEME.comparison[1]:SCURVE_THEME.earned} strokeWidth={2.5} dot={false}/>,
                    <Line key={`${curve.discipline}-ac-full`} yAxisId="line" type="monotone" dataKey={`d${index}Actual`} name={`${curve.discipline} AC`} stroke={index?SCURVE_THEME.comparison[2]:SCURVE_THEME.actual} strokeWidth={2.5} dot={false} strokeDasharray="4 2"/>,
                  ]):<><Bar yAxisId="bar" dataKey="periodicPlanned" name={t('scurves.chart.periodicPlannedShort')} fill={SCURVE_THEME.planned} opacity={0.28} radius={[2,2,0,0]}/><Bar yAxisId="bar" dataKey="periodicActual" name={t('scurves.chart.periodicActualShort')} fill={SCURVE_THEME.actual} opacity={0.32} radius={[2,2,0,0]}/><Line yAxisId="line" type="monotone" dataKey="plannedCum" name={t('scurves.chart.cumBcwsShort')} stroke={SCURVE_THEME.planned} strokeWidth={2.5} dot={false}/><Line yAxisId="line" type="monotone" dataKey="earnedCum" name={t('scurves.chart.cumBcwpShort')} stroke={SCURVE_THEME.earned} strokeWidth={2.5} dot={false}/><Line yAxisId="line" type="monotone" dataKey="actualCum" name={t('scurves.chart.cumAcShort')} stroke={SCURVE_THEME.actual} strokeWidth={2.5} dot={false} strokeDasharray="4 2"/></>}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        {scurveLoading ? (
          <div style={{ height: isMobile ? 260 : 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: D2.darkGreen, gap: 10 }}>
            <div style={{ width: 20, height: 20, border: `2px solid ${D2.lightGreen}`, borderTopColor: D2.green, borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            Loading S-Curve data...
          </div>
        ) : scurveError ? (
          <div style={{ height: isMobile ? 200 : 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: D2.red, flexDirection: 'column', gap: 8, padding: '0 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 32 }}>⚠️</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Couldn’t load the S-Curve</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 480 }}>{scurveError}</div>
          </div>
        ) : scurveData.length === 0 ? (
          <div style={{ height: isMobile ? 200 : 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 32 }}>📈</div>
            <div style={{ fontSize: 13 }}>
              {selectedId ? t('scurves.noData') : t('scurves.selectFirst')}
            </div>
          </div>
        ) : (
          <>
            {/* Expand chart button (mobile) */}
            {isMobile && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
                <button onClick={() => setChartFullscreen(true)}
                  style={{ background: D2.darkGreen, color: 'white', border: 'none',
                    borderRadius: 4, padding: '5px 12px', fontSize: 11, fontWeight: 700,
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                  {t('scurves.fullScreen')}
                </button>
              </div>
            )}
            <div style={{background:SCURVE_THEME.background,borderRadius:8,padding:'10px 8px 2px',width:'100%'}}><ResponsiveContainer width="100%" height={isMobile ? 320 : 400}>
              <ComposedChart data={displayScurveData as SCurvePoint[]}
                margin={isMobile
                  ? { top: 12, right: 12, left: 22, bottom: 42 }
                  : { top: 16, right: 72, left: 62, bottom: 38 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={SCURVE_THEME.grid} />
                <XAxis dataKey="period" tick={{...SCURVE_AXIS_TICK,fontSize:isMobile?8:10}}
                  axisLine={{stroke:SCURVE_THEME.grid}} tickLine={false} angle={-35} textAnchor="end"
                  height={56} interval="preserveStartEnd" />
                <YAxis
                  yAxisId="bar"
                  tick={{...SCURVE_AXIS_TICK,fontSize:isMobile?8:10}}
                  axisLine={false} tickLine={false}
                  tickFormatter={fmtAxis}
                  width={isMobile ? 30 : undefined}
                  label={isMobile ? undefined : { value: 'Periodic', angle: -90, position: 'insideLeft', offset: -45, style: { fontSize: 10, fill: SCURVE_THEME.muted } }}
                />
                <YAxis
                  yAxisId="line"
                  orientation="right"
                  tick={{...SCURVE_AXIS_TICK,fontSize:isMobile?8:10}}
                  axisLine={false} tickLine={false}
                  tickFormatter={fmtAxis}
                  width={isMobile ? 30 : undefined}
                  label={isMobile ? undefined : { value: 'Cumulative', angle: 90, position: 'insideRight', offset: -45, style: { fontSize: 10, fill: SCURVE_THEME.muted } }}
                />
                <Tooltip content={<SCurveTooltip />} />
                <Legend wrapperStyle={{ fontSize: isMobile ? 9 : 11, color:SCURVE_THEME.axis }} />
                {dataDateLabel && (
                  <ReferenceLine
                    yAxisId="bar" x={dataDateLabel} stroke={D2.todayLine} strokeWidth={2}
                    label={{ value: 'Data Date', position: 'top', fontSize: isMobile ? 8 : 10, fill: D2.red }}
                  />
                )}
                {comparisonCurves.length===2?comparisonCurves.flatMap((curve,index)=>[
                  <Line key={`${curve.discipline}-pv`} yAxisId="line" type="monotone" dataKey={`d${index}Planned`} name={`${curve.discipline} PV`} stroke={index?SCURVE_THEME.comparison[0]:SCURVE_THEME.planned} strokeWidth={2.5} dot={false}/>,
                  <Line key={`${curve.discipline}-ev`} yAxisId="line" type="monotone" dataKey={`d${index}Earned`} name={`${curve.discipline} EV`} stroke={index?SCURVE_THEME.comparison[1]:SCURVE_THEME.earned} strokeWidth={2.5} dot={false}/>,
                  <Line key={`${curve.discipline}-ac`} yAxisId="line" type="monotone" dataKey={`d${index}Actual`} name={`${curve.discipline} AC`} stroke={index?SCURVE_THEME.comparison[2]:SCURVE_THEME.actual} strokeWidth={2.5} dot={false} strokeDasharray="4 2"/>,
                ]):<><Bar yAxisId="bar" dataKey="periodicPlanned" name={isMobile?t('scurves.chart.periodicPlannedShort'):t('scurves.chart.periodicPlanned')} fill={SCURVE_THEME.planned} opacity={0.28} radius={[2,2,0,0]}/><Bar yAxisId="bar" dataKey="periodicActual" name={isMobile?t('scurves.chart.periodicActualShort'):t('scurves.chart.periodicActual')} fill={SCURVE_THEME.actual} opacity={0.32} radius={[2,2,0,0]}/><Line yAxisId="line" type="monotone" dataKey="plannedCum" name={isMobile?t('scurves.chart.cumBcwsShort'):t('scurves.chart.cumBcws')} stroke={SCURVE_THEME.planned} strokeWidth={2.5} dot={false}/><Line yAxisId="line" type="monotone" dataKey="earnedCum" name={isMobile?t('scurves.chart.cumBcwpShort'):t('scurves.chart.cumBcwp')} stroke={SCURVE_THEME.earned} strokeWidth={2.5} dot={false}/><Line yAxisId="line" type="monotone" dataKey="actualCum" name={isMobile?t('scurves.chart.cumAcShort'):t('scurves.chart.cumAc')} stroke={SCURVE_THEME.actual} strokeWidth={2.5} dot={false} strokeDasharray="4 2"/></>}
              </ComposedChart>
            </ResponsiveContainer></div>
          </>
        )}
      </div>

      {/* ── Project Table ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '12px 24px 16px' }}>

        {/* Filters */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10,
          padding: '8px 12px', background: '#fff', borderRadius: 6,
          border: `2px solid ${D2.green}`, boxShadow: '0 1px 3px rgba(14,40,65,0.10)', flexShrink: 0,
        }}>
          <input
            placeholder={t('scurves.filter.search')}
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              border: `1.5px solid ${D2.green}`, borderRadius: 4,
              padding: '5px 10px', fontSize: 12, width: 220, color: D2.navy,
            }}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            {[{k:'all',l:t('scurves.filter.all')},{k:'green',l:t('scurves.filter.green')},{k:'amber',l:t('scurves.filter.amber')},{k:'red',l:t('scurves.filter.red')}].map(({k:r,l:rl}) => (
              <button key={r} onClick={() => setRagFilter(r)} style={{
                padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600,
                border: `1px solid ${ragFilter === r ? ragColor(r) : '#ddd'}`,
                background: ragFilter === r ? ragColor(r) : '#fff',
                color: ragFilter === r ? '#fff' : '#666',
                cursor: 'pointer',
              }}>
                {r === 'all' ? 'All' : r.charAt(0).toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
          <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
            {filtered.length} of {projects.length} projects
          </div>
        </div>

        {/* Table header */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '160px 1fr 90px 90px 90px 90px 70px 70px 80px 100px',
          background: D2.green, color: '#fff', fontSize: 10, fontWeight: 700,
          letterSpacing: 0.8, padding: '6px 10px', borderRadius: '4px 4px 0 0', flexShrink: 0,
        }}>
          {['PROJECT', 'TITLE', 'BAC', 'BCWP (EV)', 'ACWP (AC)', 'EAC', 'SPI', 'CPI', '% COMP', 'PROGRESS'].map((h, i) => (
            <div
              key={h}
              style={{ cursor: 'pointer', userSelect: 'none' }}
              onClick={() => handleSort(
                (['projectName','projectTitle','bac','bcwp','ac','eac','spi','cpi','pctComplete','rag'] as (keyof Project)[])[i]
              )}
            >
              {h} {sortField === (['projectName','projectTitle','bac','bcwp','ac','eac','spi','cpi','pctComplete','rag'] as (keyof Project)[])[i]
                ? (sortDir === 'asc' ? '↑' : '↓') : ''}
            </div>
          ))}
        </div>

        {/* Scrollable table body */}
        <div style={{ flex: 1, overflowY: 'auto', border: `1px solid ${D2.lightGreen}`, borderTop: 'none', borderRadius: '0 0 4px 4px' }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: D2.darkGreen }}>Loading projects...</div>
          ) : error ? (
            <div style={{ padding: 40, textAlign: 'center', color: D2.red }}>{error}<br/><span style={{fontSize:11, color:'var(--text-muted)'}}>Make sure the bridge is running and BRIDGE_URL is set.</span></div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              {projects.length === 0
                ? ((dataSource === 'live' ? shownEps : shownGroups).size === 0
                    ? 'Open the group selector above and tick a group to load projects.'
                    : dataSource === 'upload' ? 'No snapshots in the selected groups. Upload a schedule first.' : 'No projects found in the selected EPS groups.')
                : 'No projects match filter'}
            </div>
          ) : (
            filtered.map((p, idx) => {
              const isSelected = p.projectId === selectedId
              const completeW  = p.activityCount > 0 ? (p.completeCount / p.activityCount) * 100 : 0
              const activeW    = p.activityCount > 0 ? (p.activeCount   / p.activityCount) * 100 : 0

              return (
                <div
                  key={p.projectId}
                  onClick={() => handleSelectProject(p)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '160px 1fr 90px 90px 90px 90px 70px 70px 80px 100px',
                    padding: '6px 10px', fontSize: 11, cursor: 'pointer',
                    background: isSelected ? '#EEF4E0' : idx % 2 === 0 ? '#fff' : '#FAFAFA',
                    borderBottom: '1px solid var(--border)',
                    borderLeft: isSelected ? `3px solid ${D2.green}` : '3px solid transparent',
                    alignItems: 'center',
                  }}
                  onMouseEnter={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = '#F5F8EC' }}
                  onMouseLeave={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = idx % 2 === 0 ? '#fff' : '#FAFAFA' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: ragColor(p.rag) }} />
                    <span style={{ fontWeight: 700, color: D2.navy }}>{p.projectName}</span>
                  </div>
                  <div>
                    <div style={{ color: D2.navy, fontWeight: 500 }}>{p.projectTitle}</div>
                    {p.contractor && <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>{p.contractor}</div>}
                  </div>
                  <div style={{ color: D2.navy,        fontWeight: 600, textAlign: 'right' }}>{fmt(p.bac,  '')}</div>
                  <div style={{ color: D2.green,        textAlign: 'right' }}>{fmt(p.bcwp, '')}</div>
                  <div style={{ color: D2.orange,       textAlign: 'right' }}>{fmt(p.ac,   '')}</div>
                  <div style={{ color: p.eac > p.bac ? D2.red : D2.statusGreen, textAlign: 'right' }}>{fmt(p.eac, '')}</div>
                  <div style={{ textAlign: 'center', fontWeight: 700, color: p.spi >= 0.95 ? D2.statusGreen : p.spi >= 0.80 ? D2.statusAmber : D2.red }}>
                    {p.spi > 0 ? p.spi.toFixed(2) : '—'}
                  </div>
                  <div style={{ textAlign: 'center', fontWeight: 700, color: cpiColor(p.cpi) }}>
                    {p.cpi > 0 ? p.cpi.toFixed(2) : '—'}
                  </div>
                  <div style={{ textAlign: 'center', fontWeight: 600, color: D2.navy }}>
                    {p.pctComplete.toFixed(1)}%
                  </div>
                  <div style={{ display: 'flex', height: 10, borderRadius: 3, overflow: 'hidden', background: '#E5E5E5' }}>
                    <div style={{ width: `${completeW}%`, background: D2.statusGreen }} />
                    <div style={{ width: `${activeW}%`,   background: D2.statusAmber }} />
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}

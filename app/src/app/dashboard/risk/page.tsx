'use client'
import { useState, useEffect, useCallback } from 'react'
import { useDataSource } from '@/lib/datasource-context'
import { useTranslation } from '@/lib/i18n'
import EpsSelector from '@/components/EpsSelector'
import ReportingWorkspace from '@/components/v13/ReportingWorkspace'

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

// ── 4-tier status (XPMO standard) ────────────────────────────────────────
function projectStatus(ac: number, cpi: number) {
  if (ac === 0)  return { label: 'Not Started', color: 'var(--text-muted)' }
  if (cpi < 0.9) return { label: 'At Risk',          color: D2.red }
  if (cpi < 1.0) return { label: 'Needs Attention',  color: D2.statusAmber }
  return           { label: 'On Track',         color: D2.statusGreen }
}

// ── Derive risks from a project's KPIs ───────────────────────────────────
function deriveRisks(p: any) {
  const risks: any[] = []
  const { id, projectName, cpi = 0, spi = 0, bac = 0, ac = 0,
          bcwp = 0, bcws = 0, eac = 0, dcmaScore = 0,
          delayDays = 0, delayStatus = '', hasResources = true,
          hasCosts = true, costPattern = '', isBaseline = false } = p

  const push = (name: string, detail: string, prob: number, iBand: number, cat: string) => {
    const pBand = prob < 0.2 ? 1 : prob < 0.4 ? 2 : prob < 0.6 ? 3 : prob < 0.8 ? 4 : 5
    const score = pBand * iBand
    risks.push({ id, projectName, name, detail, prob, pBand, iBand, score, category: cat,
      rag: score >= 15 ? 'red' : score >= 6 ? 'amber' : 'green' })
  }

  // Project status
  if (ac === 0)
    push('Status: Not Started — No actuals recorded',
      'Verify project has commenced and actuals are being reported.', 0.60, 2, 'EVM')
  else if (cpi < 0.9)
    push(`Status: At Risk — CPI ${cpi.toFixed(3)}`,
      `Cost performance below 0.9 threshold. Corrective action required.`, 0.80, 4, 'EVM')
  else if (cpi < 1.0)
    push(`Status: Needs Attention — CPI ${cpi.toFixed(3)}`,
      'Cost performance slightly below budget. Monitor closely.', 0.55, 3, 'EVM')
  else if (cpi > 0)
    push(`Status: On Track — CPI ${cpi.toFixed(3)}`,
      'Cost performance within acceptable range.', 0.10, 1, 'EVM')

  // CV = BCWP - AC
  const cv = bcwp - ac
  if (ac > 0 && cv < 0) {
    const cvPct = bac > 0 ? Math.abs(cv / bac) * 100 : 0
    push(`Cost Variance: ${cvPct.toFixed(1)}% under earned value`,
      'Spending more than work accomplished.',
      cvPct > 15 ? 0.80 : 0.60, cvPct > 15 ? 4 : 3, 'Cost')
  }

  // SV = BCWP - BCWS
  const sv = bcwp - bcws
  if (bcws > 0 && sv < 0) {
    const svPct = bac > 0 ? Math.abs(sv / bac) * 100 : 0
    push(`Schedule Variance: ${svPct.toFixed(1)}% behind plan`,
      'Earned value below planned value.',
      svPct > 15 ? 0.80 : 0.60, svPct > 15 ? 4 : 3, 'Schedule')
  }

  // SPI
  if (spi > 0 && spi < 0.75)
    push(`Severe Schedule Slippage — SPI ${spi.toFixed(3)}`,
      'Recovery plan required.', 0.80, 4, 'Schedule')
  else if (spi > 0 && spi < 0.90)
    push(`Schedule Underperformance — SPI ${spi.toFixed(3)}`,
      'Behind planned value. Intervention needed.', 0.60, 3, 'Schedule')

  // Budget utilisation
  const util = bac > 0 ? (ac / bac) * 100 : 0
  if (util > 100)
    push(`Budget Exceeded — ${util.toFixed(1)}% utilisation`,
      'Actual costs exceed Budget at Completion.', 0.90, 5, 'Cost')
  else if (util > 91)
    push(`Budget Nearly Exhausted — ${util.toFixed(1)}%`,
      'Approaching budget limit with work remaining.', 0.70, 4, 'Cost')

  // EAC vs BAC
  if (eac > bac && bac > 0) {
    const ovr = ((eac / bac) - 1) * 100
    push(`EAC exceeds BAC by ${ovr.toFixed(1)}%`,
      `Forecast: ${(eac/1e6).toFixed(1)}M vs Budget: ${(bac/1e6).toFixed(1)}M`,
      ovr > 20 ? 0.85 : 0.65, ovr > 20 ? 4 : 3, 'Cost')
  }

  // BEI = SPI × CPI
  const bei = spi > 0 && cpi > 0 ? spi * cpi : 0
  if (bei > 0 && bei < 0.80)
    push(`BEI: ${bei.toFixed(3)} — Baseline execution critical`,
      'Combined SPI×CPI critically low. Immediate intervention required.', 0.80, 4, 'BEI')
  else if (bei > 0 && bei < 0.95)
    push(`BEI: ${bei.toFixed(3)} — Behind baseline plan`,
      'Execution behind baseline expectations.', 0.60, 3, 'BEI')

  // Delay
  if (delayDays > 90 || delayStatus === 'delayed')
    push(delayDays > 0 ? `${delayDays} days beyond Must Finish Date` : 'Project delayed',
      'Contractual breach risk.', 0.80, 4, 'Delay')
  else if (delayDays > 30 || delayStatus === 'at-risk')
    push(delayDays > 0 ? `${delayDays} days behind planned finish` : 'Schedule at risk',
      'Approaching delay threshold.', 0.55, 3, 'Delay')

  // DCMA
  if (dcmaScore === 0)
    push('DCMA not computed — schedule quality unknown',
      'Run Recalculate DCMA to assess schedule health.', 0.55, 2, 'Schedule Quality')
  else if (dcmaScore < 50)
    push(`DCMA Critical — ${dcmaScore}/100`,
      'Multiple checks failing. Schedule unreliable.', 0.85, 4, 'Schedule Quality')
  else if (dcmaScore < 65)
    push(`DCMA Poor — ${dcmaScore}/100`,
      'Several checks failing. Address before approval.', 0.70, 3, 'Schedule Quality')
  else if (dcmaScore < 80)
    push(`DCMA Marginal — ${dcmaScore}/100`,
      'Some checks failing. Review before next update.', 0.55, 2, 'Schedule Quality')

  // Data quality
  if (!hasResources && bac === 0)
    push('No Resources Loaded — EVM not possible',
      'Cannot track earned value or cost performance.', 0.95, 3, 'Data Quality')
  if (costPattern === 'placeholder')
    push('Cost Rates are Placeholders ($1/unit)',
      'BAC represents hours not cost. Financial reporting misleading.', 0.90, 3, 'Data Quality')
  if (isBaseline && !hasResources)
    push('Baseline — No Resource Loading',
      'EVM tracking will not be possible during execution.', 0.85, 4, 'Data Quality')

  return risks
}

// ── Heat map helpers ──────────────────────────────────────────────────────
const CELL_COLOR = (p: number, i: number) => {
  const s = p * i
  if (s >= 15) return '#8B1A1A'
  if (s >= 9)  return '#aa526b'
  if (s >= 4)  return '#258B88'
  if (s >= 2)  return '#CBD8B0'
  return '#E8F0E8'
}
const P_LABELS = ['<20%','20–40%','40–60%','60–80%','>80%']
const I_LABELS = ['Negligible','Minor','Moderate','Major','Critical']
const RAG: Record<string,string> = { red: D2.red, amber: D2.statusAmber, green: D2.statusGreen }

const fmt = (n: number) => {
  if (!n) return '0'
  if (Math.abs(n) >= 1e9) return `${(n/1e9).toFixed(1)}B`
  if (Math.abs(n) >= 1e6) return `${(n/1e6).toFixed(1)}M`
  if (Math.abs(n) >= 1e3) return `${(n/1e3).toFixed(0)}K`
  return String(n)
}

export default function RiskPage() {
  const { isLive } = useDataSource()
  const [activeTab, setActiveTab] = useState<'intelligence'|'register'>('intelligence')
  const [allProjects, setAllProjects] = useState<any[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading]         = useState(true)
  const [hoveredCell, setHoveredCell] = useState<{p:number,i:number}|null>(null)
  const [search, setSearch]           = useState('')
  const [ragFilter, setRagFilter]     = useState<'all'|'red'|'amber'|'green'>('all')
  const [shownEps, setShownEps]       = useState<Set<string>>(new Set())
  const [shownGroups, setShownGroups] = useState<Set<string>>(new Set())
  const { t } = useTranslation()

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'register') setActiveTab('register')
  }, [])

  // ── Load projects from both sources ───────────────────────────────────
  const loadProjects = useCallback(async () => {
    setLoading(true)
    const projects: any[] = []

    // Uploaded snapshots — only the groups the user pressed Show on
    try {
      if (shownGroups.size === 0) throw new Error('skip')
      const r = await fetch(`/api/portfolio/snapshots?group=${encodeURIComponent(Array.from(shownGroups).join(','))}`)
      const d = await r.json()
      ;(d.snapshots || []).forEach((s: any) => {
        projects.push({
          id:          String(s.id),
          source:      'upload',
          projectName: s.project_name || s.project_id || s.file_name || `#${s.id}`,
          projectId:   s.project_id,
          dataDate:    s.data_date,
          currency:    s.currency || 'USD',
          bac:         Number(s.bac)  || 0,
          bcwp:        Number(s.bcwp) || 0,
          bcws:        Number(s.bcws) || 0,
          ac:          Number(s.acwp ?? s.ac) || 0,
          eac:         Number(s.eac)  || 0,
          cpi:         Number(s.cpi)  || 0,
          spi:         Number(s.spi)  || 0,
          dcmaScore:   Number(s.dcma_score) || 0,
          delayDays:   Number(s.delay_days) || 0,
          delayStatus: s.delay_status || '',
          hasResources: Boolean(s.has_resources),
          hasCosts:     Boolean(s.has_costs),
          costPattern:  s.cost_pattern || '',
          isBaseline:   Boolean(s.is_baseline),
          approvalStatus: s.approval_status || '',
        })
      })
    } catch {}

    // Live bridge projects — only the EPS groups the user pressed Show on
    try {
      if (shownEps.size === 0) throw new Error('skip')
      const r = await fetch(`/api/live/projects?eps=${encodeURIComponent(Array.from(shownEps).join(','))}`)
      if (r.ok) {
        const d = await r.json()
        ;(d.projects || []).forEach((p: any) => {
          // Skip if already have this project uploaded
          if (projects.some(up => up.projectId === p.projectId)) return
          projects.push({
            id:          `live-${p.projectId}`,
            source:      'live',
            projectName: p.projectTitle || p.projectName,
            projectId:   p.projectId,
            dataDate:    p.dataDate,
            currency:    p.currency || 'SAR',
            bac:         Number(p.bac)  || 0,
            bcwp:        Number(p.bcwp) || 0,
            bcws:        Number(p.bcwp) || 0,
            ac:          Number(p.ac)   || 0,
            eac:         Number(p.eac)  || 0,
            cpi:         Number(p.cpi)  || 0,
            spi:         Number(p.spi)  || 0,
            dcmaScore:   0,
            delayDays:   Number(p.delayDays) || 0,
            delayStatus: p.delayStatus || '',
            hasResources: Number(p.bac) > 0,
            hasCosts:    Number(p.bac) > 0,
            costPattern: '',
            isBaseline:  false,
            approvalStatus: 'live',
          })
        })
      }
    } catch {}

    setAllProjects(projects)
    setSelectedIds(new Set(projects.map(p => p.id)))
    setLoading(false)
  }, [shownEps, shownGroups])

  useEffect(() => { loadProjects() }, [loadProjects])

  // ── Compute risks for selected projects ───────────────────────────────
  const selectedProjects = allProjects.filter(p => selectedIds.has(p.id))
  const allRisks = selectedProjects.flatMap(p => deriveRisks(p))
  allRisks.sort((a, b) => b.score - a.score)

  // Heatmap
  const heatmap: number[][] = Array.from({length:5}, () => Array(5).fill(0))
  allRisks.forEach(r => {
    heatmap[Math.max(0,Math.min(4,(r.pBand||1)-1))][Math.max(0,Math.min(4,(r.iBand||1)-1))]++
  })
  const hoveredRisks = hoveredCell
    ? allRisks.filter(r => r.pBand === hoveredCell.p+1 && r.iBand === hoveredCell.i+1)
    : []

  const high   = allRisks.filter(r => r.rag === 'red').length
  const medium = allRisks.filter(r => r.rag === 'amber').length
  const low    = allRisks.filter(r => r.rag === 'green').length

  const filteredRisks = allRisks.filter(r => {
    const matchRag    = ragFilter === 'all' || r.rag === ragFilter
    const matchSearch = !search || r.name.toLowerCase().includes(search.toLowerCase())
                     || r.projectName.toLowerCase().includes(search.toLowerCase())
    return matchRag && matchSearch
  })

  // ── Filtered project table ────────────────────────────────────────────
  const displayedProjects = allProjects.filter(p =>
    !search || p.projectName.toLowerCase().includes(search.toLowerCase())
  )

  const toggleProject = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }
  const toggleAll = () => {
    if (selectedIds.size === allProjects.length)
      setSelectedIds(new Set())
    else
      setSelectedIds(new Set(allProjects.map(p => p.id)))
  }

  return (
    <div className="risk-workspace" style={{ display:'flex', flexDirection:'column', height:'100vh',
      background:'var(--surface-1)', overflow:'hidden' }}>

      {/* Header */}
      <div style={{ background:D2.green, color:'#fff', padding:'0 24px',
        display:'flex', alignItems:'center', justifyContent:'space-between',
        height:52, flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          <span style={{ fontSize:11, fontWeight:600, letterSpacing:2, opacity:0.8 }}>{t('risk.module','MODULE 04')}</span>
          <span style={{ width:1, height:20, background:'rgba(255,255,255,0.3)' }}/>
          <span style={{ fontSize:16, fontWeight:700 }}>{t('risk.title')}</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <div role="tablist" aria-label="Risk workspace" style={{ display:'flex', gap:6 }}>
            {([
              ['intelligence','Risk Intelligence'],
              ['register','Risk Register'],
            ] as const).map(([tab,label]) => (
              <button key={tab} type="button" role="tab" aria-selected={activeTab===tab}
                onClick={() => setActiveTab(tab)}
                style={{ border:`1px solid ${activeTab===tab?'#fff':'rgba(255,255,255,.45)'}`, borderRadius:7,
                  background:activeTab===tab?'#fff':'transparent', color:activeTab===tab?D2.darkGreen:'#fff',
                  padding:'7px 11px', fontSize:11, fontWeight:700, cursor:'pointer' }}>
                {label}
              </button>
            ))}
          </div>
          {activeTab==='intelligence'&&<span style={{ fontSize:12, opacity:0.8 }}>
            {allRisks.length} risks · {selectedProjects.length}/{allProjects.length} projects selected
          </span>}
        </div>
      </div>

      {activeTab==='register' ? (
        <div style={{ flex:1, overflowY:'auto' }}><ReportingWorkspace view="risks"/></div>
      ) : (
      <div style={{ flex:1, overflowY:'auto', padding:'14px 24px 16px',
        display:'flex', flexDirection:'column', gap:14 }}>

        {/* EPS Show/Hide selectors — live EPS groups + uploaded schedule groups */}
        <div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <EpsSelector mode="live" shown={shownEps} onChange={setShownEps} />
            <EpsSelector mode="upload" shown={shownGroups} onChange={setShownGroups} />
          </div>
          {shownEps.size === 0 && shownGroups.size === 0 && (
            <div style={{ textAlign:'center', color:'var(--text-muted)', fontSize:13, padding:'12px 0 0' }}>
              Select a group above and press <strong>Show</strong> to load its risks.
            </div>
          )}
        </div>

        {loading ? (
          <div style={{ display:'flex', justifyContent:'center', alignItems:'center', height:200 }}>
            <div style={{ width:28, height:28, border:`3px solid ${D2.lightGreen}`,
              borderTopColor:D2.green, borderRadius:'50%', animation:'spin 0.8s linear infinite'}}/>
          </div>
        ) : (
          <>
            {/* ── TOP HALF: KPIs + Heat Map + Risk Register ── */}

            {/* KPI Strip */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(120px, 1fr))', gap:10 }}>
              {[
                { label:t('risk.totalRisks'), value:allRisks.length,  color:D2.navy },
                { label:t('common.high'),      value:high,             color:D2.red },
                { label:t('common.medium'),    value:medium,           color:D2.statusAmber },
                { label:t('common.low'),       value:low,              color:D2.statusGreen },
                { label:t('risk.projectsInScope'), value:selectedProjects.length, color:D2.blue },
              ].map(k => (
                <div key={k.label} style={{ background:'var(--surface-0)', border:`1px solid ${D2.lightGreen}`,
                  borderRadius:8, padding:'12px 14px' }}>
                  <div style={{ fontSize:10, color:D2.darkGreen, fontWeight:700,
                    letterSpacing:1, textTransform:'uppercase', marginBottom:4 }}>{k.label}</div>
                  <div style={{ fontSize:22, fontWeight:700, color:k.color,
                    fontFamily:'Calibri, sans-serif' }}>{k.value}</div>
                </div>
              ))}
            </div>

            {/* Heat Map + Risk Register side by side */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(300px, 1fr))', gap:14 }}>

              {/* Heat Map */}
              <div style={{ background:'var(--surface-0)', border:`1px solid ${D2.lightGreen}`,
                borderRadius:8, padding:16 }}>
                <div style={{ fontSize:11, fontWeight:700, color:D2.darkGreen,
                  letterSpacing:1, textTransform:'uppercase', marginBottom:10 }}>
{t('risk.heatmap.title','Risk Heat Map')} — P × I
                </div>
                <div style={{ display:'flex', gap:4 }}>
                  {/* Y-axis */}
                  <div style={{ display:'flex', alignItems:'center', width:16 }}>
                    <div style={{ transform:'rotate(-90deg)', fontSize:8, color:'var(--text-muted)',
                      whiteSpace:'nowrap', fontWeight:600 }}>PROBABILITY →</div>
                  </div>
                  <div style={{ flex:1 }}>
                    {[4,3,2,1,0].map(pi => (
                      <div key={pi} style={{ display:'flex', gap:3, marginBottom:3, alignItems:'center' }}>
                        <div style={{ width:48, fontSize:8, color:'var(--text-muted)', textAlign:'right',
                          lineHeight:1.1, flexShrink:0, fontWeight:600 }}>{P_LABELS[pi]}</div>
                        {[0,1,2,3,4].map(ii => {
                          const count = heatmap[pi][ii]
                          const bg = CELL_COLOR(pi+1, ii+1)
                          const isHov = hoveredCell?.p===pi && hoveredCell?.i===ii
                          return (
                            <div key={ii}
                              onMouseEnter={() => setHoveredCell({p:pi,i:ii})}
                              onMouseLeave={() => setHoveredCell(null)}
                              style={{ flex:1, height:40, background:bg, borderRadius:4,
                                display:'flex', alignItems:'center', justifyContent:'center',
                                cursor:count>0?'pointer':'default',
                                border:isHov?`2px solid ${D2.navy}`:'2px solid transparent',
                                transition:'all 0.1s' }}>
                              {count > 0 && (
                                <span style={{ fontSize:13, fontWeight:700,
                                  color:pi>=3&&ii>=3?'#fff':D2.navy }}>{count}</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ))}
                    {/* X-axis labels */}
                    <div style={{ display:'flex', gap:3, marginTop:3 }}>
                      <div style={{ width:48 }}/>
                      {I_LABELS.map(l => (
                        <div key={l} style={{ flex:1, textAlign:'center', fontSize:7,
                          color:'var(--text-muted)', fontWeight:600, lineHeight:1.2 }}>{l}</div>
                      ))}
                    </div>
                    <div style={{ textAlign:'center', marginTop:2, fontSize:8,
                      color:'var(--text-muted)', fontWeight:600, letterSpacing:1 }}>IMPACT →</div>
                  </div>
                </div>

                {/* Hover tooltip */}
                {hoveredCell && hoveredRisks.length > 0 && (
                  <div style={{ marginTop:10, padding:'8px 10px', background:'var(--surface-1)',
                    borderRadius:6, border:`1px solid ${D2.lightGreen}`, fontSize:11 }}>
                    <div style={{ fontWeight:700, color:D2.navy, marginBottom:4 }}>
                      P{hoveredCell.p+1}×I{hoveredCell.i+1} — {hoveredRisks.length} risk{hoveredRisks.length>1?'s':''}
                    </div>
                    {hoveredRisks.slice(0,4).map((r,i) => (
                      <div key={i} style={{ color:'var(--text-muted)', fontSize:10, marginBottom:2 }}>
                        · {r.projectName}: {r.name.slice(0,60)}{r.name.length>60?'…':''}
                      </div>
                    ))}
                    {hoveredRisks.length > 4 && <div style={{ color:'var(--text-muted)', fontSize:10 }}>+{hoveredRisks.length-4} more</div>}
                  </div>
                )}

                {/* Legend */}
                <div style={{ display:'flex', gap:6, marginTop:10, flexWrap:'wrap' }}>
                  {[['#8B1A1A','High (≥15)'],['#aa526b','Med-High (≥9)'],
                    ['#258B88','Medium (≥4)'],['#CBD8B0','Low (≥2)'],['#E8F0E8','Info']
                  ].map(([c,l]) => (
                    <div key={l} style={{ display:'flex', alignItems:'center', gap:3 }}>
                      <div style={{ width:10, height:10, background:c, borderRadius:2 }}/>
                      <span style={{ fontSize:9, color:'var(--text-muted)' }}>{l}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Risk Register */}
              <div style={{ background:'var(--surface-0)', border:`1px solid ${D2.lightGreen}`,
                borderRadius:8, padding:14, display:'flex', flexDirection:'column' }}>
                {/* Filters */}
                <div style={{ display:'flex', gap:8, marginBottom:10, flexWrap:'wrap', alignItems:'center' }}>
                  <input placeholder={t('common.search','🔍 Search risks or projects…')}
                    value={search} onChange={e => setSearch(e.target.value)}
                    style={{ border:`1px solid ${D2.lightGreen}`, borderRadius:4,
                      padding:'4px 10px', fontSize:11, width:220, color:D2.navy }}/>
                  {(['all','red','amber','green'] as const).map(r => (
                    <button key={r} onClick={() => setRagFilter(r)} style={{
                      padding:'3px 10px', borderRadius:4, fontSize:10, fontWeight:600,
                      border:`1px solid ${ragFilter===r?(RAG[r]||D2.green):'#ddd'}`,
                      background:ragFilter===r?(RAG[r]||D2.green):'#fff',
                      color:ragFilter===r?'#fff':'#666', cursor:'pointer' }}>
                      {r==='all'?t('common.all'):r==='red'?t('common.high'):r==='amber'?t('common.medium'):t('common.low')}
                    </button>
                  ))}
                  <span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-muted)' }}>
                    {filteredRisks.length} risks
                  </span>
                </div>
                {/* Table */}
                <div style={{ overflowY:'auto', flex:1, maxHeight:320 }}>
                  <table style={{ width:'100%', borderCollapse:'collapse', fontSize:11 }}>
                    <thead style={{ position:'sticky', top:0 }}>
                      <tr style={{ background:D2.green }}>
                        {['Risk','Project','Category','P','I','P×I'].map(h => (
                          <th key={h} style={{ color:'#fff', fontWeight:700, padding:'6px 8px',
                            textAlign:'left', fontSize:10 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRisks.slice(0,150).map((r,i) => (
                        <tr key={i} style={{ background:i%2===0?'#fff':D2.lightGrey,
                          borderBottom:'1px solid var(--border)' }}>
                          <td style={{ padding:'6px 8px', maxWidth:240 }}>
                            <div style={{ display:'flex', alignItems:'center', gap:5 }}>
                              <div style={{ width:7, height:7, borderRadius:'50%',
                                background:RAG[r.rag]||'#ccc', flexShrink:0 }}/>
                              <span style={{ color:D2.navy, fontWeight:600, fontSize:10,
                                overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                                {r.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding:'6px 8px', color:D2.green, fontSize:10, whiteSpace:'nowrap' }}>
                            {r.projectName}
                          </td>
                          <td style={{ padding:'6px 8px', color:'var(--text-muted)', fontSize:10 }}>{r.category}</td>
                          <td style={{ padding:'6px 8px', fontWeight:700, textAlign:'center',
                            color:r.prob>0.7?D2.red:r.prob>0.5?D2.statusAmber:'#888' }}>
                            {(r.prob*100).toFixed(0)}%
                          </td>
                          <td style={{ padding:'6px 8px', textAlign:'center', color:D2.navy }}>{r.iBand}</td>
                          <td style={{ padding:'6px 8px', textAlign:'center', fontWeight:700,
                            color:RAG[r.rag]||'#ccc' }}>
                            P{r.pBand}×I{r.iBand}
                          </td>
                        </tr>
                      ))}
                      {filteredRisks.length === 0 && (
                        <tr><td colSpan={6} style={{ padding:20, textAlign:'center', color:'var(--text-muted)' }}>
                          {allProjects.length === 0
                            ? t('risk.noProjectsLoaded')
                            : selectedProjects.length === 0
                            ? t('risk.noProjectsChecked')
                            : t('risk.noRisksFilter')}
                        </td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* ── BOTTOM HALF: Project Table with Checkboxes ── */}
            <div style={{ background:'var(--surface-0)', border:`1px solid ${D2.lightGreen}`,
              borderRadius:8, padding:14 }}>
              <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:10 }}>
                <div style={{ fontSize:11, fontWeight:700, color:D2.darkGreen,
                  letterSpacing:1, textTransform:'uppercase' }}>
{t('risk.projectsSelect')}
                </div>
                <button onClick={toggleAll} style={{
                  background:D2.lightGrey, border:`1px solid var(--border)`, borderRadius:4,
                  padding:'3px 10px', fontSize:10, fontWeight:700, cursor:'pointer', color:D2.navy }}>
                  {selectedIds.size === allProjects.length ? t('risk.deselectAll') : t('common.selectAll')}
                </button>
                <span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-muted)' }}>
                  {selectedIds.size} of {allProjects.length} selected
                </span>
              </div>

              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse', fontSize:11 }}>
                  <thead>
                    <tr style={{ background:D2.green }}>
                      <th style={{ width:30, padding:'6px 8px' }}>
                        <input type="checkbox"
                          checked={selectedIds.size === allProjects.length && allProjects.length > 0}
                          onChange={toggleAll}/>
                      </th>
                      {[t('common.project'),t('common.source','Source'),t('common.dataDate'),'BAC','CPI','SPI','DCMA',t('common.status'),t('risk.title','Risks')].map(h => (
                        <th key={h} style={{ color:'#fff', fontWeight:700, padding:'6px 8px',
                          textAlign:'left', fontSize:10 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {displayedProjects.map((p, i) => {
                      const sel = selectedIds.has(p.id)
                      const pRisks = allRisks.filter(r => r.id === p.id)
                      const pHigh  = pRisks.filter(r => r.rag === 'red').length
                      const st     = projectStatus(p.ac, p.cpi)
                      return (
                        <tr key={p.id}
                          onClick={() => toggleProject(p.id)}
                          style={{ background:sel ? '#EEF4E0' : i%2===0?'#fff':D2.lightGrey,
                            borderBottom:'1px solid var(--border)', cursor:'pointer',
                            borderLeft:`3px solid ${sel ? D2.green : 'transparent'}` }}>
                          <td style={{ padding:'7px 8px' }} onClick={e => e.stopPropagation()}>
                            <input type="checkbox" checked={sel} onChange={() => toggleProject(p.id)}/>
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700, color:D2.navy }}>
                            {p.projectName}
                          </td>
                          <td style={{ padding:'7px 8px' }}>
                            <span style={{ fontSize:9, fontWeight:700, padding:'2px 6px', borderRadius:3,
                              background:p.source==='live'?'rgba(15,158,213,0.12)':'rgba(118,147,60,0.12)',
                              color:p.source==='live'?D2.blue:D2.green }}>
                              {p.source==='live'?'⚡ Live':'↑ Upload'}
                            </span>
                          </td>
                          <td style={{ padding:'7px 8px', color:'var(--text-muted)', fontSize:10 }}>
                            {p.dataDate ? new Date(p.dataDate).toISOString().slice(0,10) : '—'}
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700, color:D2.navy }}>
                            {p.bac > 0 ? fmt(p.bac) : '—'}
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700,
                            color:p.cpi>=1?D2.statusGreen:p.cpi>=0.9?D2.statusAmber:p.cpi>0?D2.red:'#888' }}>
                            {p.cpi > 0 ? p.cpi.toFixed(3) : '—'}
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700,
                            color:p.spi>=1?D2.statusGreen:p.spi>=0.9?D2.statusAmber:p.spi>0?D2.red:'#888' }}>
                            {p.spi > 0 ? p.spi.toFixed(3) : '—'}
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700,
                            color:p.dcmaScore>=80?D2.statusGreen:p.dcmaScore>=60?D2.statusAmber:p.dcmaScore>0?D2.red:'#888' }}>
                            {p.dcmaScore > 0 ? `${p.dcmaScore}/100` : '—'}
                          </td>
                          <td style={{ padding:'7px 8px' }}>
                            <span style={{ fontSize:10, fontWeight:700, padding:'2px 7px',
                              borderRadius:3, background:`${st.color}18`, color:st.color }}>
                              {st.label}
                            </span>
                          </td>
                          <td style={{ padding:'7px 8px', fontWeight:700,
                            color:pHigh>0?D2.red:pRisks.length>0?D2.statusAmber:'#888' }}>
                            {pRisks.length > 0 ? `${pRisks.length} (${pHigh} high)` : '—'}
                          </td>
                        </tr>
                      )
                    })}
                    {allProjects.length === 0 && (
                      <tr><td colSpan={10} style={{ padding:24, textAlign:'center', color:'var(--text-muted)' }}>
                        No projects found. Upload a schedule or connect the live bridge.
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
      )}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

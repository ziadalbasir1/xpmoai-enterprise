'use client'

import {useEffect,useMemo,useState} from 'react'
import {
 ArrowRight,CheckCircle2,ChevronDown,Download,FileSpreadsheet,FileText,
 Layers3,Paperclip,Play,Search,ShieldCheck,Sparkles,UploadCloud,X,
} from 'lucide-react'
import {OPTIONAL_WORKFLOW_PACKAGES,SCHEDULE_FAMILIES} from '@/lib/scheduleBuilderLibrary'
import {composeEvidenceFirstSchedule,parseXerEvidenceSchedule,type EvidenceSchedule} from '@/lib/scheduleBuilderEvidence'

const iso=(date:Date)=>date.toISOString().slice(0,10)
function addDays(value:string,days:number){const d=new Date(`${value}T12:00:00`);d.setDate(d.getDate()+days);return iso(d)}
const numberValue=(value:string,fallback:number)=>Number.isFinite(Number(value))?Number(value):fallback

type SourceKind='xer'|'schedule'|'boq'|'contract'
type SourceFiles=Partial<Record<SourceKind,File>>
const SOURCE_OPTIONS:Array<{id:SourceKind;title:string;hint:string;accept:string;icon:'file'|'sheet'}>=[
 {id:'xer',title:'Draft or reference XER',hint:'Existing WBS, dates, calendars, and CPM logic',accept:'.xer',icon:'file'},
 {id:'schedule',title:'Excel schedule',hint:'Activities, durations, dates, and coding',accept:'.xlsx,.xls,.csv',icon:'sheet'},
 {id:'boq',title:'BOQ or cost plan',hint:'Scope, quantities, packages, and cost structure',accept:'.xlsx,.xls,.csv,.pdf',icon:'sheet'},
 {id:'contract',title:'Contract or requirements',hint:'Milestones, duration, obligations, and approvals',accept:'.pdf,.doc,.docx,.txt',icon:'file'},
]

export default function EnterpriseScheduleBuilder(){
 const firstFamily=SCHEDULE_FAMILIES[0]
 const[familyId,setFamilyId]=useState(firstFamily.id)
 const[selected,setSelected]=useState<string[]>(firstFamily.templates.map(x=>x.id))
 const[selectedWorkflows,setSelectedWorkflows]=useState<string[]>([])
 const[projectCode,setProjectCode]=useState('XPMO-NEW-001')
 const[projectName,setProjectName]=useState('New Enterprise Project')
 const[start,setStart]=useState(iso(new Date()))
 const[contractDuration,setContractDuration]=useState('730')
 const[calendar,setCalendar]=useState('Standard 5 Day Workweek')
 const[client,setClient]=useState('')
 const[location,setLocation]=useState('')
 const[contractValue,setContractValue]=useState('')
 const[buildings,setBuildings]=useState('1')
 const[floors,setFloors]=useState('1')
 const[zones,setZones]=useState('1')
 const[detailLevel,setDetailLevel]=useState('Standard')
 const[sourceFiles,setSourceFiles]=useState<SourceFiles>({})
 const[sourceMessage,setSourceMessage]=useState('')
 const[showOptional,setShowOptional]=useState(true)
 const[search,setSearch]=useState('')
 const[generated,setGenerated]=useState(false)
 const[exporting,setExporting]=useState(false)
 const[error,setError]=useState('')
 const[scenarioName,setScenarioName]=useState('')
 const[scenarioWbs,setScenarioWbs]=useState<string[]>([])
 const[evidenceSchedule,setEvidenceSchedule]=useState<EvidenceSchedule|null>(null)

 const family=SCHEDULE_FAMILIES.find(x=>x.id===familyId)!
 const scenarioTemplates=useMemo(()=>{
  if(!scenarioWbs.length)return[]
  const branch=(templateName:string,wbsName:string)=>{
   const text=`${templateName} ${wbsName}`.toLowerCase()
   const rules=[
    [/test|commission|handover|activation|closeout/,/test|commission|handover|activation/],
    [/enabling|early works|site readiness|mobiliz/,/enabling|site readiness/],
    [/utility|infrastructure|road|mobility|transport|public realm|landscape/,/infrastructure|utilit/],
    [/district|zone|plot|parcel|land use|asset|community|development package/,/zone|district|asset|development/],
    [/design|planning|survey|study|authorit|approval|permit|control|code/,/planning|design|authorit/],
    [/govern|management|commercial|investment|vision|brief/,/management|govern/],
   ] as const
   for(const[activityPattern,branchPattern]of rules){if(activityPattern.test(text)){const index=scenarioWbs.findIndex(name=>branchPattern.test(name.toLowerCase()));if(index>=0)return index}}
   return Math.abs(templateName.length+wbsName.length)%scenarioWbs.length
  }
  return family.templates.map(template=>{const index=branch(template.name,template.wbsName),suffix=String(index+1).padStart(3,'0');return{...template,wbsId:`SCN-WBS-${suffix}`,wbsName:scenarioWbs[index]}})
 },[scenarioWbs,family])
 const availableTemplates=scenarioTemplates.length?scenarioTemplates:family.templates
 const templates=availableTemplates.filter(x=>x.name.toLowerCase().includes(search.toLowerCase()))
 const workflowTemplates=OPTIONAL_WORKFLOW_PACKAGES
  .filter(item=>selectedWorkflows.includes(item.id))
  .flatMap(item=>item.templates)
 const activities=useMemo(()=>{
  const chosen=[...availableTemplates.filter(t=>selected.includes(t.id)),...workflowTemplates]
  const prefix=scenarioTemplates.length?'SCN':family.family.split(/\s+/).map(x=>x[0]).join('').slice(0,3).toUpperCase()
  let cursor=evidenceSchedule?.activities.at(-1)?.finish||start
  const supplements=chosen.map((t,i)=>{
   const item={...t,code:`${prefix}-${String(i+1).padStart(4,'0')}`,start:cursor,finish:addDays(cursor,t.duration),predecessorId:i?chosen[i-1]?.id:undefined}
   cursor=addDays(item.finish,1)
   return item
  })
  return composeEvidenceFirstSchedule(evidenceSchedule?.activities||[],supplements)
 },[family,selected,start,workflowTemplates,scenarioTemplates,availableTemplates,evidenceSchedule])

 useEffect(()=>{
  const params=new URLSearchParams(window.location.search)
  if(params.get('source')!=='scenario')return
  const names=(params.get('wbs')||'').split('|').map(value=>value.trim()).filter(Boolean)
  const scenario=params.get('scenario')||'Selected development scenario'
  if(!names.length)return
  setScenarioName(scenario);setScenarioWbs(names);setProjectName(scenario);setGenerated(false)
  setSelected(family.templates.map(item=>item.id))
  setSourceMessage(`${names.length} editable WBS branches received from Scenario Analysis. The selected archetype's typical activities are mapped beneath them.`)
 },[])

 const wbsCount=new Set(activities.map(x=>x.wbsId)).size
 const finish=activities.at(-1)?.finish||start
 const contractFinish=addDays(start,Math.max(0,numberValue(contractDuration,0)-1))
 const withinContract=finish<=contractFinish
 const attachedCount=Object.keys(sourceFiles).length
 const scopeUnits=Math.max(1,numberValue(buildings,1))*Math.max(1,numberValue(floors,1))*Math.max(1,numberValue(zones,1))
 const checks:Array<[string,boolean]>=[
  ['Project identity',Boolean(projectCode.trim()&&projectName.trim())],
  ['Start and contract duration',Boolean(start&&numberValue(contractDuration,0)>0)],
  ['Activities selected',activities.length>0],
  ['Unique activity IDs',new Set(activities.map(x=>x.id)).size===activities.length],
  ['Logic available',activities.length>0&&(Boolean(evidenceSchedule)||activities.slice(1).every(x=>x.predecessorId))],
  ['Calendar assigned',Boolean(calendar)],
 ]

 function changeFamily(id:string){
  const next=SCHEDULE_FAMILIES.find(x=>x.id===id)!
  setFamilyId(id)
  setSelected(next.templates.map(x=>x.id))
  setScenarioName('')
  setScenarioWbs([])
  setGenerated(false)
 }

 async function attachSource(kind:SourceKind,file?:File){
  if(!file)return
  setSourceFiles(current=>({...current,[kind]:file}))
  setSourceMessage(`${file.name} attached as optional reference information.`)
  if(kind==='xer'){
   try{
    setSourceMessage(`Reading ${file.name}…`)
    const {parseXER}=await import('@/lib/xerParser')
    const content=await file.text()
    const parsed=parseXER(content)
    const imported=parseXerEvidenceSchedule(content)
    if(parsed.project.id)setProjectCode(parsed.project.id)
    if(parsed.project.name)setProjectName(parsed.project.name)
    if(parsed.project.plannedStart)setStart(parsed.project.plannedStart)
    if(parsed.project.plannedStart&&parsed.project.scheduledFinish){
     const days=Math.max(1,Math.round((new Date(parsed.project.scheduledFinish).getTime()-new Date(parsed.project.plannedStart).getTime())/86400000)+1)
     setContractDuration(String(days))
    }
    setEvidenceSchedule(imported)
    setSelected([])
    setGenerated(false)
    setSourceMessage(`XER is authoritative: ${imported.activities.length.toLocaleString()} activities and ${imported.wbs.length.toLocaleString()} active WBS nodes imported. Library templates were cleared and are now optional supplements.`)
   }catch{
    setSourceMessage('The XER is attached, but its project fields could not be read automatically. You can continue with manual inputs.')
   }
  }
 }

 function removeSource(kind:SourceKind){
  setSourceFiles(current=>{const next={...current};delete next[kind];return next})
  if(kind==='xer'){
   setEvidenceSchedule(null)
   setSelected(availableTemplates.map(item=>item.id))
   setGenerated(false)
  }
  setSourceMessage('')
 }

 async function exportXer(){
  setExporting(true);setError('')
  try{
   const uniqueWbs=Array.from(new Map([
    ...(evidenceSchedule?.wbs||[]).map(item=>[item.id,item] as const),
    ...activities.map(a=>[a.wbsId,{id:a.wbsId,code:a.wbsId,name:a.wbsName}] as const),
   ]).values())
   const response=await fetch('/api/export/schedule-xer',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
     project:{code:projectCode,name:projectName,start,dataDate:start,calendarName:calendar},
     wbs:uniqueWbs,
     activities:activities.map(a=>({id:a.id,code:a.code,name:a.name,wbsId:a.wbsId,duration:a.duration,start:a.start,finish:a.finish,predecessorId:a.predecessorId})),
    }),
   })
   if(!response.ok){const data=await response.json();throw new Error(data.error||'XER export failed')}
   const blob=await response.blob(),url=URL.createObjectURL(blob),anchor=document.createElement('a')
   anchor.href=url;anchor.download=`${projectCode}_Enterprise_Schedule.xer`;anchor.click();URL.revokeObjectURL(url)
  }catch(e){setError(e instanceof Error?e.message:'XER export failed')}
  finally{setExporting(false)}
 }

 return <div className="min-h-[calc(100vh-4rem)] bg-[#f3f5f2] p-4 lg:p-7">
  <header className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e2841] via-[#183c3a] to-[#4f6228] text-white shadow-lg">
   <div className="grid gap-6 p-6 lg:grid-cols-[1fr_auto] lg:p-8">
    <div>
     <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#c4d79b]">Enterprise Planning Library · Schedule Builder</p>
     <h1 className="xpmo-page-title mt-2 text-3xl font-black lg:text-4xl">Start with what you know.<br/><span className="text-[#79d4c5]">Build the rest intelligently.</span></h1>
     <p className="xpmo-hero-copy mt-3 max-w-3xl text-sm leading-6 text-white/70">Bring a draft XER, Excel schedule, BOQ, or contract when available—or skip the documents and enter the essential project data. Every intelligence feature is optional, and the original quick-create process remains available.</p>
    </div>
    <div className="grid grid-cols-2 gap-2 self-end">
     <Metric label="WBS nodes" value={String(wbsCount)}/>
     <Metric label="Activities" value={String(activities.length)}/>
     <Metric label="Reference files" value={String(attachedCount)}/>
     <Metric label="Contract finish" value={contractFinish}/>
    </div>
   </div>
  </header>

  {scenarioWbs.length>0&&!evidenceSchedule&&<section className="mt-5 rounded-xl border border-[#76933c] bg-[#eef4e9] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[.15em] text-[#4f6228]">Scenario Analysis handoff</p><h2 className="mt-1 text-sm font-black text-[#0e2841]">{scenarioName}</h2><p className="mt-1 text-xs text-slate-600">The scenario supplies {scenarioWbs.length} parent WBS branches. <b>{family.family}</b> supplies {scenarioTemplates.length} detailed typical activities mapped beneath them until stronger source evidence is attached.</p></div><button type="button" onClick={()=>{setScenarioName('');setScenarioWbs([]);setSelected(family.templates.map(item=>item.id))}} className="rounded-lg border border-[#76933c] bg-white px-3 py-2 text-[10px] font-black text-[#2d5a27]">Use library template only</button></div><div className="mt-3 grid gap-2 md:grid-cols-2">{scenarioWbs.map((name,index)=>{const count=scenarioTemplates.filter(item=>item.wbsId===`SCN-WBS-${String(index+1).padStart(3,'0')}`).length;return <div key={`${name}-${index}`} className="rounded-lg bg-white p-3"><div className="text-[9px] font-black uppercase text-[#4f6228]">WBS {index+1} · {count} typical activities</div><div className="mt-1 text-xs font-black text-[#0e2841]">{name}</div><div className="mt-1 text-[9px] text-slate-500">Scenario branch → archetype work packages → typical activities</div></div>})}</div></section>}

  <Card title="1 · Optional project intelligence" className="mt-5" right={<span className="rounded-full bg-[#eef4e9] px-3 py-1 text-[10px] font-black uppercase tracking-wide text-[#4f6228]">Optional · skip anytime</span>}>
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
    {SOURCE_OPTIONS.map(source=>{
     const file=sourceFiles[source.id],Icon=source.icon==='sheet'?FileSpreadsheet:FileText
     return <div key={source.id} className={`xpmo-source-card relative rounded-xl border p-3 ${file?'is-selected border-[#76933c] bg-[#f2f7ed]':'border-dashed border-slate-300 bg-slate-50'}`}>
      <div className="flex items-start gap-3"><span className={`rounded-lg p-2 ${file?'bg-[#dbe8cc] text-[#4f6228]':'bg-white text-slate-400'}`}><Icon className="h-5 w-5"/></span><div className="min-w-0 flex-1"><div className="text-xs font-black text-[#0e2841]">{source.title}</div><div className="mt-1 text-[10px] leading-4 text-slate-500">{source.hint}</div></div></div>
      {file?<div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-[10px] font-bold text-slate-600"><span className="truncate">{file.name}</span><button type="button" onClick={()=>removeSource(source.id)} aria-label={`Remove ${file.name}`}><X className="h-3.5 w-3.5"/></button></div>:<label className="xpmo-secondary-action mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-black text-slate-600 hover:border-[#76933c]"><UploadCloud className="h-4 w-4"/>Attach if available<input type="file" accept={source.accept} className="sr-only" onChange={event=>attachSource(source.id,event.target.files?.[0])}/></label>}
     </div>
    })}
   </div>
   <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f8f6] px-4 py-3">
    <div className="flex items-center gap-2 text-xs text-slate-600"><Sparkles className="h-4 w-4 text-[#76933c]"/>{sourceMessage||'No document is required. Manual information below is enough to create a starter schedule.'}</div>
    <div className="text-[10px] font-bold text-slate-400">{evidenceSchedule?'Submitted XER governs the schedule structure.':'Files are optional; attached evidence takes precedence.'}</div>
   </div>
  </Card>

  <div className="mt-5 grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
   <aside className="space-y-4">
    <Card title="2 · Essential project data">
     <Field label="Project ID"><input value={projectCode} onChange={e=>setProjectCode(e.target.value)} className="input"/></Field>
     <Field label="Project name"><input value={projectName} onChange={e=>setProjectName(e.target.value)} className="input"/></Field>
     <div className="grid grid-cols-2 gap-3">
      <Field label="Planned start"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className="input"/></Field>
      <Field label="Contract duration"><div className="relative"><input type="number" min="1" value={contractDuration} onChange={e=>setContractDuration(e.target.value)} className="input pr-14"/><span className="absolute right-3 top-2.5 text-[10px] font-bold text-slate-400">days</span></div></Field>
     </div>
     <Field label="Calendar"><select value={calendar} onChange={e=>setCalendar(e.target.value)} className="input"><option>Standard 5 Day Workweek</option><option>6 Day / 10 Hour</option><option>7 Day / 10 Hour</option></select></Field>
     <button type="button" onClick={()=>setShowOptional(value=>!value)} className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">More optional project details<ChevronDown className={`h-4 w-4 transition ${showOptional?'rotate-180':''}`}/></button>
     {showOptional&&<div className="mt-3">
      <div className="grid grid-cols-2 gap-3"><Field label="Client"><input value={client} onChange={e=>setClient(e.target.value)} placeholder="Optional" className="input"/></Field><Field label="Location"><input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Optional" className="input"/></Field></div>
      <Field label="Contract value"><input value={contractValue} onChange={e=>setContractValue(e.target.value)} placeholder="Optional value and currency" className="input"/></Field>
      <div className="grid grid-cols-3 gap-2"><Field label="Buildings"><input type="number" min="1" value={buildings} onChange={e=>setBuildings(e.target.value)} className="input"/></Field><Field label="Floors"><input type="number" min="1" value={floors} onChange={e=>setFloors(e.target.value)} className="input"/></Field><Field label="Zones/floor"><input type="number" min="1" value={zones} onChange={e=>setZones(e.target.value)} className="input"/></Field></div>
      <Field label="Detail level"><select value={detailLevel} onChange={e=>setDetailLevel(e.target.value)} className="input"><option>Starter</option><option>Standard</option><option>Detailed</option><option>Contract baseline</option></select></Field>
      <div className="rounded-lg bg-[#eef4e9] p-3 text-[10px] leading-4 text-slate-600"><b className="text-[#4f6228]">{scopeUnits.toLocaleString()} location units</b> captured for future location-based expansion. These values do not force replication in the starter schedule.</div>
     </div>}
    </Card>

    <Card title="3 · Project archetype">
     <Field label="Project family"><select value={familyId} onChange={e=>changeFamily(e.target.value)} className="input">{SCHEDULE_FAMILIES.map(f=><option key={f.id} value={f.id}>{f.family}</option>)}</select></Field>
     <div className="rounded-xl bg-[#eef4e9] p-3"><div className="text-[10px] font-black uppercase tracking-wider text-[#4f6228]">{family.industry} · {family.sector}</div><div className="mt-1 text-sm font-black text-[#0e2841]">{family.projectType}</div><p className="mt-1 text-xs leading-5 text-slate-600">{family.description}</p><div className="mt-2 font-mono text-[10px] text-slate-400">{family.id}</div></div>
    </Card>

    <Card title="Validation gate">
     <div className="space-y-2">{checks.map(([label,pass])=><div key={label} className="flex items-center gap-2 text-xs font-bold text-slate-600">{pass?<CheckCircle2 className="h-4 w-4 text-[#548235]"/>:<span className="h-4 w-4 rounded-full border-2 border-amber-400"/>}{label}</div>)}</div>
     <div className={`mt-3 rounded-lg p-2 text-xs font-bold ${withinContract?'bg-green-50 text-green-700':'bg-amber-50 text-amber-800'}`}>{withinContract?'Starter sequence fits inside the entered contract period.':'Starter sequence exceeds the entered contract finish; review duration or logic.'}</div>
     {error&&<p className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-bold text-red-700">{error}</p>}
    </Card>
   </aside>

   <main className="space-y-5">
    <Card title="4 · Optional workflow intelligence" right={<span className="text-xs font-bold text-slate-400">{selectedWorkflows.length} packages added</span>}>
     <p className="mb-3 text-xs leading-5 text-slate-500">Add only the business workflows relevant to this project. All packages start unchecked and can be removed at any time.</p>
     <div className="grid gap-3 lg:grid-cols-2">{OPTIONAL_WORKFLOW_PACKAGES.map(item=>{
      const active=selectedWorkflows.includes(item.id)
      return <label key={item.id} className={`xpmo-workflow-card cursor-pointer rounded-xl border p-4 transition ${active?'is-selected border-[#76933c] bg-[#f2f7ed]':'border-slate-200 bg-white hover:border-slate-300'}`}><div className="flex gap-3"><input type="checkbox" checked={active} onChange={()=>setSelectedWorkflows(value=>value.includes(item.id)?value.filter(id=>id!==item.id):[...value,item.id])} className="mt-1 accent-[#548235]"/><div><div className="text-sm font-black text-[#0e2841]">{item.name}</div><p className="mt-1 text-xs leading-5 text-slate-600">{item.description}</p><div className="mt-2 flex items-center gap-1.5 text-[10px] font-bold text-[#4f6228]"><ArrowRight className="h-3 w-3"/>{item.templates.length} activities · {item.evidence}</div></div></div></label>
     })}</div>
    </Card>

    <Card title={evidenceSchedule?'5 · Optional gap-fill templates':'5 · Compose activity templates'} right={<span className="text-xs font-bold text-slate-400">{selected.length} of {availableTemplates.length} library templates selected</span>}>
     {evidenceSchedule&&<div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><b>{evidenceSchedule.activities.length.toLocaleString()} XER activities remain authoritative.</b> Select a library template only when it fills a verified gap in the submitted schedule.</div>}
     <div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find an activity template…" className="input pl-9"/></div><button onClick={()=>setSelected(availableTemplates.map(x=>x.id))} className="button-secondary">Select all</button><button onClick={()=>setSelected([])} className="button-secondary">Clear</button></div>
     <div className="grid gap-2 md:grid-cols-2">{templates.map(t=><label key={t.id} className={`xpmo-template-card flex cursor-pointer gap-3 rounded-xl border p-3 transition ${selected.includes(t.id)?'is-selected border-[#76933c] bg-[#f2f7ed]':'border-slate-200 bg-white hover:border-slate-300'}`}><input type="checkbox" checked={selected.includes(t.id)} onChange={()=>setSelected(value=>value.includes(t.id)?value.filter(x=>x!==t.id):[...value,t.id])} className="mt-1 accent-[#548235]"/><span className="min-w-0"><span className="block text-sm font-black text-[#0e2841]">{t.name}</span><span className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">{t.wbsName} · {t.phase} · {t.discipline} · {t.duration} days</span><span className="mt-1 block font-mono text-[10px] text-slate-400">{t.wbsId} → {t.workPackageId} → {t.activityPackageId} → {t.id}</span></span></label>)}</div>
    </Card>

    <Card title="6 · Generated schedule" right={<button disabled={!checks.every(x=>x[1])} onClick={()=>setGenerated(true)} className="button-primary"><Play className="h-4 w-4"/>Generate schedule</button>}>
     {!generated?<div className="grid place-items-center rounded-xl border border-dashed border-slate-300 py-14 text-center"><Layers3 className="h-8 w-8 text-slate-300"/><p className="mt-3 text-sm font-black text-slate-500">Ready to compose the selected enterprise assets</p><p className="mt-1 max-w-lg text-xs leading-5 text-slate-400">Reference documents, optional workflows, and expanded project details enrich the brief without blocking quick schedule creation.</p></div>:<>
      <div className="mb-3 grid gap-2 sm:grid-cols-4"><Summary label="Source activities" value={String(evidenceSchedule?.activities.length||0)}/><Summary label="Added activities" value={String(selected.length+workflowTemplates.length)}/><Summary label="Planned finish" value={finish}/><Summary label="Contract finish" value={contractFinish}/></div>
      <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[1050px] text-left text-xs"><thead className="bg-[#0e2841] text-white"><tr>{['ID','Parent WBS','Activity','Phase / source','Duration','Start','Finish','Predecessor'].map(x=><th key={x} className="px-3 py-2.5 font-black">{x}</th>)}</tr></thead><tbody>{activities.map((activity,index)=><tr key={activity.id} className={index%2?'bg-slate-50':'bg-white'}><td className="px-3 py-2 font-mono">{activity.code}</td><td className="px-3 py-2"><span className="block font-bold text-[#4f6228]">{activity.wbsName}</span><span className="font-mono text-[9px] text-slate-400">{activity.wbsId}</span></td><td className="px-3 py-2 font-bold text-[#0e2841]">{activity.name}</td><td className="px-3 py-2">{activity.phase}</td><td className="px-3 py-2">{activity.duration}d</td><td className="px-3 py-2">{activity.start}</td><td className="px-3 py-2">{activity.finish}</td><td className="px-3 py-2 font-mono">{activity.predecessorId||'Project start'}</td></tr>)}</tbody></table></div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#eef4e9] p-4"><div className="flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-[#548235]"/><div><div className="text-sm font-black text-[#0e2841]">Schedule validation passed</div><div className="text-xs text-slate-500">Complete IDs, dates, calendars, and logic chain.</div></div></div><button onClick={exportXer} disabled={exporting} className="button-primary"><Download className="h-4 w-4"/>{exporting?'Generating…':'Export Primavera XER'}</button></div>
     </>}
    </Card>
   </main>
  </div>

  <style jsx global>{`.input{width:100%;border:1px solid #d7dde2;border-radius:.65rem;background:white;padding:.62rem .75rem;font-size:.75rem;color:#334155;outline:none}.input:focus{border-color:#76933c;box-shadow:0 0 0 3px rgba(118,147,60,.12)}.button-primary{display:inline-flex;align-items:center;gap:.45rem;border-radius:.65rem;background:#2d5a27;padding:.65rem .9rem;font-size:.75rem;font-weight:900;color:white}.button-primary:disabled{cursor:not-allowed;opacity:.4}.button-secondary{border:1px solid #d7dde2;border-radius:.65rem;background:white;padding:.6rem .8rem;font-size:.7rem;font-weight:800;color:#64748b}`}</style>
 </div>
}

function Card({title,right,children,className=''}:{title:string;right?:React.ReactNode;children:React.ReactNode;className?:string}){return <section className={`xpmo-section-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}><div className="xpmo-section-header mb-3 flex items-center justify-between gap-3"><h2 className="text-xs font-black uppercase tracking-[.13em] text-[#4f6228]">{title}</h2>{right}</div>{children}</section>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="mb-3 block"><span className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-400">{label}</span>{children}</label>}
function Metric({label,value}:{label:string;value:string}){return <div className="min-w-28 rounded-xl border border-white/10 bg-white/5 p-3"><div className="text-[9px] font-black uppercase tracking-wider text-white/45">{label}</div><div className="mt-1 text-sm font-black text-white">{value}</div></div>}
function Summary({label,value}:{label:string;value:string}){return <div className="rounded-lg bg-slate-50 p-3"><div className="text-[9px] font-black uppercase tracking-wider text-slate-400">{label}</div><div className="mt-1 text-xs font-black text-[#0e2841]">{value}</div></div>}

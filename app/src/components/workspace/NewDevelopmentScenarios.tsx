'use client'

import Link from 'next/link'
import {useMemo,useRef,useState} from 'react'
import {
 ArrowRight,BookOpen,Check,ChevronRight,CircleDollarSign,Clock3,FileText,
 GitCompareArrows,Layers3,Lightbulb,Map,Plus,Radar,ShieldAlert,Sparkles,
 Target,UploadCloud,X,
} from 'lucide-react'
import {
 DEVELOPMENT_PLANNING_TYPES,calculateGroundedDevelopmentConfidence,formatDevelopmentPlanningTypes,
 toggleDevelopmentPlanningType,type DevelopmentEvidenceAnalysis,type DevelopmentPlanningType,
} from '@/lib/developmentPlanning'

type DocumentAnalysis=DevelopmentEvidenceAnalysis
type Source={id:string;name:string;size:number;kind:string;status:'uploading'|'processed'|'error';summary?:string;words?:number;analysis?:DocumentAnalysis;error?:string}
type AnalysisFile={name:string;size:number;status:'processed'|'error';summary?:string;words?:number;analysis?:DocumentAnalysis;error?:string}
type Scenario={name:string;strategy:string;duration:string;capex:string;risk:'Low'|'Medium'|'High';confidence:number;recommended?:boolean}
type WbsItem={id:string;level:number;name:string;basis:string}

const stages=[
 ['Understand','Document intelligence'],['Explore','Scenario analysis'],['Decide','Executive support'],
 ['Structure','Programme design'],['Estimate','Cost & risk'],['Schedule','Detailed planning'],
]
const sourceTypes=['Business case','Feasibility study','Concept paper','BOQ / cost plan','Contract / scope','RFP / tender','Financial model','Existing schedule','Design / GIS','Lessons learned']
const understanding=[
 {label:'Objectives',value:'Establish the investment intent and measurable outcomes',type:'Inferred'},
 {label:'Deliverables',value:'To be shaped through concept and scenario analysis',type:'Open'},
 {label:'Constraints',value:'No binding constraints identified yet',type:'Open'},
 {label:'Success criteria',value:'Strategic fit, value, deliverability and risk exposure',type:'Recommended'},
]
const scenarios:Scenario[]=[
 {name:'Balanced delivery',strategy:'Stage-gated programme with parallel enabling works',duration:'30–36 mo',capex:'Index 100',risk:'Medium',confidence:74,recommended:true},
 {name:'Accelerated launch',strategy:'Early packages and design–build procurement',duration:'22–28 mo',capex:'Index 112',risk:'High',confidence:62},
 {name:'Capital efficient',strategy:'Sequential phases with competitive tendering',duration:'38–44 mo',capex:'Index 91',risk:'Low',confidence:70},
]
const initialWbs:WbsItem[]=[
 {id:'1',level:1,name:'Programme Management and Governance',basis:'Required control layer'},
 {id:'2',level:1,name:'Planning, Design and Authorities',basis:'Design, approvals and constraints evidence'},
 {id:'3',level:1,name:'Enabling Works and Site Readiness',basis:'Delivery prerequisite'},
 {id:'4',level:1,name:'Infrastructure and Utilities',basis:'Core development scope'},
 {id:'5',level:1,name:'Development Zones and Asset Packages',basis:'Location and asset breakdown'},
 {id:'6',level:1,name:'Testing, Activation and Handover',basis:'Completion and operational readiness'},
]

export default function NewDevelopmentScenarios(){
 const[idea,setIdea]=useState('')
 const[selectedPlanningTypes,setSelectedPlanningTypes]=useState<DevelopmentPlanningType[]>([])
 const[sources,setSources]=useState<Source[]>([])
 const[analysed,setAnalysed]=useState(false)
 const[uploadError,setUploadError]=useState('')
 const[comparisonOpen,setComparisonOpen]=useState(false)
 const[activeScenario,setActiveScenario]=useState(0)
 const[wbs,setWbs]=useState<WbsItem[]>(initialWbs)
 const fileInput=useRef<HTMLInputElement>(null)
 const analysedSources=sources.filter(source=>source.status==='processed'&&source.analysis)
 const confidence=useMemo(()=>calculateGroundedDevelopmentConfidence(analysedSources.flatMap(source=>source.analysis?[source.analysis]:[])),[analysedSources])
 const canExplore=Boolean(idea.trim()||selectedPlanningTypes.length||sources.length)
 const planningTypesText=formatDevelopmentPlanningTypes(selectedPlanningTypes)
 const documentGaps=[...new Set(analysedSources.flatMap(source=>source.analysis?.gaps||[]))]

 async function addFiles(files:FileList|null){
  if(!files)return
  const selected=Array.from(files)
  const next=selected.map(file=>({id:`${file.name}-${file.lastModified}`,name:file.name,size:file.size,kind:file.name.split('.').pop()?.toUpperCase()||'FILE',status:'uploading' as const}))
  setSources(current=>[...current,...next.filter(file=>!current.some(existing=>existing.id===file.id))])
  setUploadError('')
  const form=new FormData();selected.forEach(file=>form.append('files',file))
  try{
   const response=await fetch('/api/workspace/scenario-analysis',{method:'POST',body:form})
   const data=await response.json().catch(()=>({}))
   if(!response.ok)throw new Error(data.error||`Document upload failed (${response.status})`)
   const results=(data.files||[]) as AnalysisFile[]
   setSources(current=>current.map(source=>{const result=results.find(item=>item.name===source.name&&item.size===source.size);return result?{...source,status:result.status,summary:result.summary,words:result.words,analysis:result.analysis,error:result.error}:source}))
  }catch(error){
   const message=error instanceof Error?error.message:'Document upload failed.'
   setUploadError(message)
   setSources(current=>current.map(source=>next.some(item=>item.id===source.id)?{...source,status:'error',error:message}:source))
  }finally{if(fileInput.current)fileInput.current.value=''}
 }

 return <div className="min-h-[calc(100vh-4rem)] bg-[#f3f5f2] p-4 lg:p-7">
  <header className="overflow-hidden rounded-3xl bg-[#0b2239] text-white shadow-xl">
   <div className="grid lg:grid-cols-[1.45fr_.7fr]">
    <div className="relative overflow-hidden bg-gradient-to-br from-[#0b2239] via-[#123b42] to-[#416521] p-6 lg:p-9">
     <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full border border-white/10"/>
     <div className="absolute -right-5 -top-8 h-40 w-40 rounded-full border border-white/10"/>
     <p className="text-[10px] font-black uppercase tracking-[.24em] text-[#c4d79b]">Development · New Development Scenarios Analysis</p>
     <h1 className="mt-4 max-w-3xl text-3xl font-black leading-tight lg:text-5xl">Turn an early idea into<br/><span className="text-[#f4c451]">decision-ready intelligence.</span></h1>
     <p className="mt-4 max-w-2xl text-sm leading-6 text-white/65">Explore what could be delivered, how it could be structured, and which path creates the strongest outcome. Continue only as far as the decision requires.</p>
    </div>
    <div className="grid grid-cols-2 gap-px bg-white/10">
     <HeroMetric label="Planning confidence" value={confidence===null?'—':`${confidence}%`} note={confidence===null?'Awaiting analysed evidence':'Grounded in analysed evidence'}/>
     <HeroMetric label="Evidence sources" value={String(sources.length)} note="All inputs optional"/>
     <HeroMetric label="Scenarios" value={analysed?'3':'—'} note={analysed?'Ready to compare':'Generate when ready'}/>
     <HeroMetric label="Current maturity" value={analysed?'Concept':'Idea'} note="Continuously refined"/>
    </div>
   </div>
  </header>

  <section className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
   <div className="flex min-w-[760px] items-center">{stages.map(([name,label],index)=><div key={name} className="flex flex-1 items-center"><div className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 ${index===0?'bg-[#eef4e9]':''}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-black ${index===0?'bg-[#548235] text-white':'bg-slate-100 text-slate-400'}`}>{index+1}</span><span><b className="block text-xs text-[#0e2841]">{name}</b><span className="block truncate text-[9px] text-slate-400">{label}</span></span></div>{index<stages.length-1&&<ChevronRight className="h-4 w-4 text-slate-300"/>}</div>)}</div>
  </section>

  <div className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
   <main className="space-y-5">
    <Panel eyebrow="Start anywhere" title="What are you planning today?" icon={<Lightbulb className="h-5 w-5"/>} action={<span className="rounded-full bg-[#eef4e9] px-3 py-1 text-[9px] font-black uppercase text-[#4f6228]">Nothing is mandatory</span>}>
     <textarea value={idea} onChange={event=>setIdea(event.target.value)} rows={4} placeholder="Describe an idea, opportunity, problem or strategic initiative—or leave this blank and add any evidence you already have." className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#76933c] focus:bg-white focus:ring-4 focus:ring-[#76933c]/10"/>
     <div className="mt-3 flex flex-wrap gap-2">{DEVELOPMENT_PLANNING_TYPES.map(planningType=>{const selected=selectedPlanningTypes.includes(planningType);return <button key={planningType} type="button" aria-pressed={selected} onClick={()=>setSelectedPlanningTypes(current=>toggleDevelopmentPlanningType(current,planningType))} className={`rounded-full border px-3 py-1.5 text-[10px] font-bold transition ${selected?'border-[#548235] bg-[#eef4e9] text-[#2d5a27] ring-2 ring-[#76933c]/15':'border-slate-200 bg-white text-slate-500 hover:border-[#76933c] hover:text-[#4f6228]'}`}>{selected&&<Check className="mr-1 inline h-3 w-3"/>}{planningType}</button>})}</div>
    </Panel>

    <Panel eyebrow="Optional evidence" title="Add what you have, when you have it" icon={<UploadCloud className="h-5 w-5"/>} action={<span className="text-[10px] font-bold text-slate-400">{sources.length} sources</span>}>
     <button onClick={()=>fileInput.current?.click()} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();addFiles(event.dataTransfer.files)}} className="grid w-full place-items-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center transition hover:border-[#76933c] hover:bg-[#f6f9f3]">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-[#548235] shadow-sm"><Plus className="h-5 w-5"/></span>
      <b className="mt-3 text-sm text-[#0e2841]">Drop any planning evidence here</b>
      <span className="mt-1 text-xs text-slate-400">or choose one or multiple files · maximum 50 MB per file · you can also continue without documents</span>
     </button>
     <input ref={fileInput} type="file" multiple accept=".docx,.txt,.md,.csv,.tsv,.json,.xlsx,.pdf" className="sr-only" onChange={event=>void addFiles(event.target.files)}/>
     <div className="mt-3 flex flex-wrap gap-1.5">{sourceTypes.map(type=><span key={type} className="rounded-md bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-500">{type}</span>)}</div>
     {uploadError&&<div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">{uploadError}</div>}
     {sources.length>0&&<div className="mt-4 space-y-2">{sources.map(source=><div key={source.id} className={`flex items-start gap-3 rounded-xl border p-3 ${source.status==='error'?'border-red-200 bg-red-50':source.status==='processed'?'border-green-200 bg-green-50/40':'border-slate-200'}`}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-[#1f4e79]"><FileText className="h-4 w-4"/></span><div className="min-w-0 flex-1"><b className="block truncate text-xs text-[#0e2841]">{source.name}</b><span className="text-[9px] font-bold text-slate-400">{source.kind} · {(source.size/1024).toFixed(0)} KB · {source.status==='uploading'?'Uploading and reading…':source.status==='processed'?`Processed · ${source.words||0} words`:'Could not process'}</span>{source.summary&&<p className="mt-2 line-clamp-3 text-[10px] leading-4 text-slate-600">{source.summary}</p>}{source.error&&<p className="mt-2 text-[10px] font-bold text-red-700">{source.error}</p>}</div><button onClick={()=>setSources(items=>items.filter(item=>item.id!==source.id))} aria-label={`Remove ${source.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div>)}</div>}
     <div className="mt-4 flex justify-end"><button disabled={!canExplore||sources.some(source=>source.status==='uploading')||sources.every(source=>source.status==='error')&&!idea.trim()} onClick={()=>setAnalysed(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#2d5a27] px-5 py-3 text-xs font-black text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-35"><Sparkles className="h-4 w-4"/>Explore development scenarios</button></div>
    </Panel>

    {sources.filter(source=>source.status==='processed'&&source.analysis).map(source=><DocumentAnalysisPanel key={`analysis-${source.id}`} source={source}/>)}

    {analysed&&<Panel eyebrow="Comparative analysis" title="Three viable development paths" icon={<GitCompareArrows className="h-5 w-5"/>} action={<span className="rounded-full bg-amber-100 px-3 py-1 text-[9px] font-black uppercase text-amber-800">Working analysis · v1</span>}>
     <div className="grid gap-3 lg:grid-cols-3">{scenarios.map((scenario,index)=><button key={scenario.name} onClick={()=>setActiveScenario(index)} className={`relative rounded-2xl border p-4 text-left transition ${activeScenario===index?'border-[#548235] bg-[#f2f7ed] ring-2 ring-[#76933c]/15':'border-slate-200 hover:border-slate-300'}`}>
      {scenario.recommended&&<span className="absolute right-3 top-3 rounded-full bg-[#dcebc9] px-2 py-1 text-[8px] font-black uppercase text-[#3d641f]">Recommended</span>}
      <span className="text-[9px] font-black uppercase text-slate-400">Scenario {index+1}</span><h3 className="mt-2 pr-16 text-sm font-black text-[#0e2841]">{scenario.name}</h3><p className="mt-2 min-h-12 text-[10px] leading-4 text-slate-500">{scenario.strategy}</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><MiniMetric icon={<Clock3/>} label="Duration" value={scenario.duration}/><MiniMetric icon={<CircleDollarSign/>} label="CAPEX" value={scenario.capex}/><MiniMetric icon={<ShieldAlert/>} label="Risk" value={scenario.risk}/><MiniMetric icon={<Radar/>} label="Confidence" value={`${scenario.confidence}%`}/></div>
     </button>)}</div>
     <div className="mt-4 rounded-xl bg-[#0e2841] p-4 text-white"><div className="flex flex-wrap items-center justify-between gap-3"><div><span className="text-[9px] font-black uppercase tracking-wider text-[#c4d79b]">Decision rationale</span><p className="mt-1 text-xs text-white/70">{scenarios[activeScenario].name} balances time, capital exposure and governance flexibility. Validate key assumptions before an investment gate.</p></div><button type="button" onClick={()=>setComparisonOpen(true)} className="rounded-lg bg-white px-4 py-2 text-[10px] font-black text-[#0e2841]">Open full comparison</button></div></div>
    </Panel>}
   </main>

   <aside className="space-y-5">
    <Panel eyebrow="Live planning model" title="AI understanding" icon={<Sparkles className="h-5 w-5"/>}>
     <div className="flex items-center gap-4 rounded-xl bg-[#eef4e9] p-4">{confidence!==null&&<div className="grid h-14 w-14 place-items-center rounded-full border-[5px] border-[#76933c] bg-white text-sm font-black text-[#2d5a27]">{confidence}%</div>}<div><b className="text-sm text-[#0e2841]">{confidence===null?'Awaiting evidence analysis':confidence<40?'Initial evidence base':'Developing confidence'}</b><p className="mt-1 text-[10px] leading-4 text-slate-500">{confidence===null?'Upload evidence to produce a grounded confidence score.':'Confidence reflects the coverage and gaps found in analysed evidence.'}</p></div></div>
     <div className="mt-3 space-y-2">{analysedSources.length?analysedSources.map(source=><div key={source.id} className="rounded-xl border border-green-200 bg-green-50/50 p-3"><div className="flex items-center justify-between gap-2"><b className="truncate text-[10px] uppercase tracking-wide text-[#4f6228]">{source.name}</b><span className="rounded bg-green-100 px-1.5 py-0.5 text-[8px] font-black text-green-700">Analysed</span></div><p className="mt-1 text-xs leading-5 text-slate-600">{Object.values(source.analysis?.findings||{}).filter(items=>items.length).length} evidence categories · {source.words||0} words · {source.analysis?.gaps.length||0} major gaps</p></div>):understanding.map(item=><div key={item.label} className="rounded-xl border border-slate-100 p-3"><div className="flex items-center justify-between gap-2"><b className="text-[10px] uppercase tracking-wide text-[#4f6228]">{item.label}</b><span className={`rounded px-1.5 py-0.5 text-[8px] font-black ${item.type==='Inferred'?'bg-blue-50 text-blue-700':item.type==='Recommended'?'bg-purple-50 text-purple-700':'bg-amber-50 text-amber-700'}`}>{item.type}</span></div><p className="mt-1 text-xs leading-5 text-slate-600">{item.value}</p></div>)}</div>
    </Panel>

    <Panel eyebrow="Information gaps" title="Recommended next steps" icon={<Target className="h-5 w-5"/>}>
     <div className="space-y-2">{(documentGaps.length?documentGaps:['Confirm the strategic objective and decision date','Define target location or service geography','Establish an indicative investment envelope','Identify sponsor and principal stakeholders']).map((item,index)=><div key={item} className="flex gap-3 rounded-xl bg-slate-50 p-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-[9px] font-black text-[#76933c] shadow-sm">{index+1}</span><span className="text-xs font-semibold leading-5 text-slate-600">{item}</span></div>)}</div>
     <p className="mt-3 text-[10px] leading-4 text-slate-400">These improve confidence but do not block scenario analysis.</p>
    </Panel>

    <Panel eyebrow="Downstream outputs" title="Continue when the decision is ready" icon={<Layers3 className="h-5 w-5"/>}>
     <div className="space-y-2"><Output icon={<Map/>} title="Programme structure" note={analysed?'Ready to develop':'Available after scenario selection'}/><Output icon={<BookOpen/>} title="WBS generation" note={analysed?'Editable proposal ready below':'Uses enterprise libraries'}/><Output icon={<ShieldAlert/>} title="Cost & risk intelligence" note="Assumption-led ranges"/><Output icon={<Clock3/>} title="Schedule generation" note="Existing Create Schedule capability"/></div>
     {analysed&&<div className="mt-4 rounded-xl border border-[#76933c] bg-[#f7faf4] p-3"><div className="flex items-center justify-between gap-2"><div><b className="text-xs text-[#0e2841]">Proposed editable WBS</b><p className="mt-1 text-[9px] text-slate-500">Review names before creating the schedule. Add, rename, or remove a branch.</p></div><button type="button" onClick={()=>setWbs(items=>[...items,{id:crypto.randomUUID(),level:1,name:'New WBS branch',basis:'User added'}])} className="rounded-lg border border-[#76933c] bg-white px-2 py-1 text-[9px] font-black text-[#2d5a27]">+ Add</button></div><div className="mt-3 space-y-2">{wbs.map((item,index)=><div key={item.id} className="grid grid-cols-[24px_1fr_auto] items-center gap-2"><span className="text-[9px] font-black text-slate-400">{index+1}</span><div><input value={item.name} onChange={event=>setWbs(items=>items.map(value=>value.id===item.id?{...value,name:event.target.value}:value))} className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-bold text-[#0e2841]"/><span className="mt-0.5 block text-[8px] text-slate-400">{item.basis}</span></div><button type="button" aria-label={`Remove ${item.name}`} onClick={()=>setWbs(items=>items.filter(value=>value.id!==item.id))} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><X className="h-3.5 w-3.5"/></button></div>)}</div></div>}
     <Link href={{pathname:'/workspace/schedule-builder',query:{source:'scenario',scenario:scenarios[activeScenario].name,planningTypes:planningTypesText,wbs:wbs.map(item=>item.name).join('|')}}} className="mt-4 flex items-center justify-between rounded-xl border border-[#76933c] bg-[#f2f7ed] px-4 py-3 text-xs font-black text-[#2d5a27]">Continue to Create Schedule <ArrowRight className="h-4 w-4"/></Link>
    </Panel>
   </aside>
  </div>
  {comparisonOpen&&<div role="dialog" aria-modal="true" aria-labelledby="scenario-comparison-title" className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/65 p-4" onMouseDown={event=>{if(event.target===event.currentTarget)setComparisonOpen(false)}}><section className="max-h-[90vh] w-full max-w-6xl overflow-auto rounded-2xl bg-white shadow-2xl"><header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-[#0e2841] px-5 py-4 text-white"><div><p className="text-[9px] font-black uppercase tracking-[.18em] text-[#c4d79b]">Scenario decision support</p><h2 id="scenario-comparison-title" className="mt-1 text-xl font-black">Full development comparison</h2></div><button type="button" onClick={()=>setComparisonOpen(false)} aria-label="Close full comparison" className="rounded-lg border border-white/20 p-2 hover:bg-white/10"><X className="h-5 w-5"/></button></header><div className="p-5"><div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4"><b className="text-xs text-[#0e2841]">Evidence used</b><p className="mt-1 text-xs text-slate-600">{sources.filter(source=>source.status==='processed').length} processed document{sources.filter(source=>source.status==='processed').length===1?'':'s'}{planningTypesText?` · Planning types: ${planningTypesText}`:''}{idea.trim()?` · Planning statement: “${idea.trim()}”`:'.'} Current scenario values are working assumptions for validation.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-xs"><thead><tr>{['Scenario','Delivery strategy','Duration','CAPEX','Risk','Confidence','Decision position'].map(label=><th key={label} className="border-b border-slate-200 bg-slate-50 px-4 py-3 font-black uppercase tracking-wide text-slate-500">{label}</th>)}</tr></thead><tbody>{scenarios.map((scenario,index)=><tr key={scenario.name} className={activeScenario===index?'bg-[#f2f7ed]':''}><td className="border-b border-slate-100 px-4 py-4"><b className="text-[#0e2841]">{scenario.name}</b></td><td className="border-b border-slate-100 px-4 py-4 text-slate-600">{scenario.strategy}</td><td className="border-b border-slate-100 px-4 py-4 font-bold">{scenario.duration}</td><td className="border-b border-slate-100 px-4 py-4 font-bold">{scenario.capex}</td><td className="border-b border-slate-100 px-4 py-4 font-bold">{scenario.risk}</td><td className="border-b border-slate-100 px-4 py-4 font-bold">{scenario.confidence}%</td><td className="border-b border-slate-100 px-4 py-4"><button type="button" onClick={()=>setActiveScenario(index)} className={`rounded-lg px-3 py-2 text-[10px] font-black ${activeScenario===index?'bg-[#2d5a27] text-white':'border border-slate-300 text-[#0e2841]'}`}>{activeScenario===index?'Selected':'Select scenario'}</button></td></tr>)}</tbody></table></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><p className="max-w-3xl text-xs leading-5 text-slate-600"><b className="text-[#0e2841]">Current selection: {scenarios[activeScenario].name}.</b> Validate duration, cost, constraints, and risk assumptions before using this comparison for an investment decision.</p><button type="button" onClick={()=>setComparisonOpen(false)} className="rounded-xl bg-[#2d5a27] px-5 py-3 text-xs font-black text-white">Use selected scenario</button></div></div></section></div>}
 </div>
}

function Panel({eyebrow,title,icon,action,children}:{eyebrow:string;title:string;icon:React.ReactNode;action?:React.ReactNode;children:React.ReactNode}){return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-start justify-between gap-3"><div className="flex gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#eef4e9] text-[#4f6228]">{icon}</span><div><p className="text-[9px] font-black uppercase tracking-[.16em] text-[#76933c]">{eyebrow}</p><h2 className="mt-1 text-lg font-black text-[#0e2841]">{title}</h2></div></div>{action}</div>{children}</section>}
function HeroMetric({label,value,note}:{label:string;value:string;note:string}){return <div className="flex min-h-32 flex-col justify-center bg-white/5 p-5"><span className="text-[9px] font-black uppercase tracking-wider text-white/45">{label}</span><b className="mt-2 text-2xl">{value}</b><span className="mt-1 text-[9px] text-white/40">{note}</span></div>}
function MiniMetric({icon,label,value}:{icon:React.ReactElement;label:string;value:string}){return <div className="rounded-lg bg-white/70 p-2"><span className="flex items-center gap-1 text-[8px] font-black uppercase text-slate-400">{icon&&<span className="[&>svg]:h-3 [&>svg]:w-3">{icon}</span>}{label}</span><b className="mt-1 block text-[10px] text-[#0e2841]">{value}</b></div>}
function Output({icon,title,note}:{icon:React.ReactElement;title:string;note:string}){return <div className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-50 text-slate-500 [&>svg]:h-4 [&>svg]:w-4">{icon}</span><div className="min-w-0 flex-1"><b className="block text-xs text-[#0e2841]">{title}</b><span className="text-[9px] text-slate-400">{note}</span></div><Check className="h-4 w-4 text-slate-300"/></div>}
function DocumentAnalysisPanel({source}:{source:Source}){
 const analysis=source.analysis
 if(!analysis)return null
 const labels:Record<string,string>={objectives:'Objectives and intended outcomes',scope:'Scope and deliverables',schedule:'Schedule and milestones',financial:'Cost and financial information',risks:'Risks and dependencies',constraints:'Constraints and obligations',stakeholders:'Stakeholders and governance',decisions:'Options and decisions'}
 const sections=Object.entries(analysis.findings).filter(([,items])=>items.length)
 return <Panel eyebrow="Document intelligence" title={`Detailed analysis · ${source.name}`} icon={<BookOpen className="h-5 w-5"/>} action={<span className="rounded-full bg-green-100 px-3 py-1 text-[9px] font-black uppercase text-green-800">Source-based · {source.words||0} words</span>}>
  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4"><p className="text-[9px] font-black uppercase tracking-wider text-blue-700">Executive summary</p><p className="mt-2 text-xs leading-6 text-slate-700">{source.summary}</p></div>
  <div className="mt-4 grid gap-3 md:grid-cols-2">{sections.map(([key,items])=><section key={key} className="rounded-xl border border-slate-200 p-4"><h3 className="text-xs font-black text-[#0e2841]">{labels[key]||key}</h3><ul className="mt-2 space-y-2">{items.map((item,index)=><li key={`${key}-${index}`} className="flex gap-2 text-[10px] leading-5 text-slate-600"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#76933c]"/>{item}</li>)}</ul></section>)}</div>
  {(analysis.numbers.length>0||analysis.dates.length>0)&&<div className="mt-4 grid gap-3 md:grid-cols-2">{analysis.numbers.length>0&&<EvidenceList title="Quantities and commercial evidence" items={analysis.numbers}/>} {analysis.dates.length>0&&<EvidenceList title="Dates and time evidence" items={analysis.dates}/>}</div>}
  <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><h3 className="text-xs font-black text-amber-900">Information gaps requiring confirmation</h3>{analysis.gaps.length?<ul className="mt-2 space-y-2">{analysis.gaps.map((gap,index)=><li key={index} className="flex gap-2 text-[10px] leading-5 text-amber-900"><span className="font-black">{index+1}.</span>{gap}</li>)}</ul>:<p className="mt-2 text-[10px] text-amber-900">No major category-level gaps were detected. Individual statements still require validation against approved source records.</p>}</section>
  <p className="mt-3 text-[9px] leading-4 text-slate-400">This report extracts traceable statements from the uploaded file. It does not invent missing cost, duration, scope, or risk values. Confirm the extracted evidence before generating or approving scenarios.</p>
 </Panel>
}
function EvidenceList({title,items}:{title:string;items:string[]}){return <section className="rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="text-xs font-black text-[#0e2841]">{title}</h3><ul className="mt-2 space-y-2">{items.map((item,index)=><li key={index} className="text-[10px] leading-5 text-slate-600">{item}</li>)}</ul></section>}

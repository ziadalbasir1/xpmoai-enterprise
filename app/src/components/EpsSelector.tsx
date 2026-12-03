'use client'

import { useEffect, useMemo, useState } from 'react'
import SearchableCheckboxSelector, { type SelectorOption } from '@/components/selectors/SearchableCheckboxSelector'

interface Row { key:string; label:string; count?:number; allowed:boolean; depth?:number; path?:string }
interface Props { mode:'live'|'upload'; shown:Set<string>; onChange:(next:Set<string>)=>void }

export default function EpsSelector({ mode, shown, onChange }: Props) {
  const [rows,setRows]=useState<Row[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')

  useEffect(()=>{
    let cancelled=false
    const load=async()=>{
      setLoading(true);setError('')
      try {
        const response=await fetch(mode==='live'?'/api/live?endpoint=eps-list':'/api/portfolio/snapshots?counts=1')
        const data=await response.json()
        if (!response.ok || data.error) throw new Error(String(data.error||`HTTP ${response.status}`))
        if (cancelled) return
        setRows(mode==='live'?(data.eps||[]).map((item:{epsId:string|number;label?:string;allowed?:boolean;projectCount?:number;depth?:number;path?:string})=>({
          key:String(item.epsId),label:item.label||`EPS ${item.epsId}`,allowed:Boolean(item.allowed),count:item.allowed?Number(item.projectCount||0):undefined,depth:Number(item.depth||1),path:item.path,
        })):[{key:'approved',label:'EPS Approved',count:Number(data.approved)||0,allowed:true},{key:'uploaded',label:'EPS Uploaded',count:Number(data.uploaded)||0,allowed:true}])
      } catch (reason) { if(!cancelled)setError(reason instanceof Error?reason.message:'Unable to load selector options.') }
      finally { if(!cancelled)setLoading(false) }
    }
    void load();return()=>{cancelled=true}
  },[mode])

  const options=useMemo<SelectorOption[]>(()=>rows.map(row=>({
    value:row.key,label:`${'  '.repeat(Math.max((row.depth||1)-1,0))}${row.label}`,
    description:row.path,disabled:!row.allowed,meta:row.allowed&&row.count!==undefined?`${row.count} project${row.count===1?'':'s'}`:'No access',
  })),[rows])

  return <div className="mb-4 max-w-xl"><SearchableCheckboxSelector
    label={mode==='live'?'EPS Groups':'Schedule Groups'} options={options} selected={[...shown]}
    onChange={values=>onChange(new Set(values))} loading={loading} error={error}
    emptyMessage="No authorized groups are available." allowSelectAll placeholder="Choose groups to load"
  /></div>
}

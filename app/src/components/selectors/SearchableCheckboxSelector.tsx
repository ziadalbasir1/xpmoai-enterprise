'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'

export interface SelectorOption {
  value: string
  label: string
  description?: string
  disabled?: boolean
  meta?: string
}

interface Props {
  label: string
  options: SelectorOption[]
  selected: string[]
  onChange: (values: string[]) => void
  multiple?: boolean
  maximum?: number
  allOption?: { value: string; label: string }
  loading?: boolean
  error?: string
  emptyMessage?: string
  disabled?: boolean
  placeholder?: string
  allowSelectAll?: boolean
}

export default function SearchableCheckboxSelector({
  label, options, selected, onChange, multiple = true, maximum, allOption,
  loading = false, error = '', emptyMessage = 'No authorized options are available.',
  disabled = false, placeholder = 'Choose…', allowSelectAll = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const enabled = useMemo(() => options.filter(option => !option.disabled), [options])
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return options
    return options.filter(option => `${option.label} ${option.description || ''} ${option.meta || ''}`.toLowerCase().includes(query))
  }, [options, search])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (root.current && !root.current.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  function toggle(value: string) {
    if (allOption?.value === value) { onChange([value]); return }
    const withoutAll = selected.filter(item => item !== allOption?.value)
    if (!multiple) { onChange([value]); setOpen(false); return }
    if (withoutAll.includes(value)) onChange(withoutAll.filter(item => item !== value))
    else if (!maximum || withoutAll.length < maximum) onChange([...withoutAll, value])
  }

  const selectedOptions = selected.map(value => {
    if (value === allOption?.value) return { value, label: allOption.label }
    return options.find(option => option.value === value) || { value, label: value }
  })

  return <div ref={root} className="relative min-w-0">
    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#4F6228]">{label}</label>
    <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={disabled}
      onClick={() => setOpen(value => !value)}
      className="xpmo-selector-trigger flex min-h-11 w-full items-center gap-2 rounded-md border-2 border-[#76933C] bg-white px-3 py-2 text-left text-sm shadow-sm disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100">
      <span className="min-w-0 flex-1 truncate text-slate-700">{selected.length ? `${selected.length} selected` : placeholder}</span>
      {selected.length > 0 && <span className="rounded-full bg-[#2D5A27] px-2 py-0.5 text-xs font-bold text-white">{selected.length}</span>}
      <ChevronDown className="h-4 w-4 text-[#2D5A27]" />
    </button>
    {selectedOptions.length > 0 && <div className="mt-2 flex max-h-14 flex-wrap gap-1.5 overflow-hidden" aria-label={`${label} selected items`}>
      {(selectedOptions.length>3?selectedOptions.slice(0,2):selectedOptions).map(option => <span key={option.value} className="xpmo-selector-chip inline-flex max-w-44 items-center gap-1 rounded-full bg-[#eef7ef] px-2 py-1 text-xs font-semibold text-[#1E3D1A]">
        <span className="truncate" title={option.label}>{option.label}</span>
        <button type="button" aria-label={`Remove ${option.label}`} onClick={() => onChange(selected.filter(value => value !== option.value))}><X className="h-3 w-3" /></button>
      </span>)}
      {selectedOptions.length>3&&<button type="button" onClick={()=>setOpen(true)} className="rounded-full bg-slate-200 px-2 py-1 text-xs font-bold text-slate-700" title={selectedOptions.slice(2).map(option=>option.label).join('\n')}>+{selectedOptions.length-2} more</button>}
    </div>}
    {open && <div className="xpmo-selector-menu absolute z-50 mt-1 w-full min-w-80 rounded-lg border-2 border-[#2D5A27] bg-white p-2 shadow-xl">
      <div className="relative mb-2"><Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-400"/><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${label.toLowerCase()}`} className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-sm" /></div>
      <div className="mb-2 flex justify-between border-b border-slate-200 pb-2 text-xs font-bold">
        <span>{selected.length} selected{maximum ? ` · maximum ${maximum}` : ''}</span>
        <span className="flex gap-3">{allowSelectAll && <button type="button" className="text-[#2D5A27]" onClick={() => onChange(enabled.map(option => option.value))}>Select all authorized</button>}<button type="button" onClick={() => onChange([])}>Clear</button></span>
      </div>
      <div role="listbox" aria-multiselectable={multiple} className="max-h-72 overflow-auto">
        {loading && <div className="p-3 text-sm text-slate-500">Loading…</div>}
        {error && !loading && <div role="alert" className="p-3 text-sm text-red-700">{error}</div>}
        {!loading && allOption && <OptionRow option={{ value:allOption.value,label:allOption.label,description:'Aggregate the authorized selected-project scope once.' }} checked={selected.includes(allOption.value)} onToggle={toggle} />}
        {!loading && !error && filtered.map(option => <OptionRow key={option.value} option={option} checked={selected.includes(option.value)} onToggle={toggle} />)}
        {!loading && !error && filtered.length === 0 && <div className="p-3 text-sm text-slate-500">{emptyMessage}</div>}
      </div>
    </div>}
  </div>
}

function OptionRow({ option, checked, onToggle }: { option: SelectorOption; checked: boolean; onToggle: (value:string)=>void }) {
  return <button type="button" role="option" aria-selected={checked} disabled={option.disabled} onClick={() => onToggle(option.value)} title={option.description}
    className={`xpmo-selector-option flex w-full items-start gap-2 rounded-md border border-transparent px-2 py-2 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 ${checked?'is-selected bg-[#eef7ef]':''}`}>
    <span className={`mt-0.5 grid h-4 w-4 flex-none place-items-center rounded border ${checked?'border-[#2D5A27] bg-[#2D5A27] text-white':'border-slate-400'}`}>{checked&&<Check className="h-3 w-3"/>}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{option.label}</span>{option.description&&<span className="block whitespace-normal text-xs text-slate-500">{option.description}</span>}</span>
    {option.meta&&<span className="text-xs text-slate-500">{option.meta}</span>}
  </button>
}

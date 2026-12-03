'use client'
import { createContext, useContext, useState, useEffect } from 'react'

type Source = 'upload' | 'live'

interface DataSourceContextType {
  source: Source
  setSource: (s: Source) => void
  isLive: boolean
}

const DataSourceContext = createContext<DataSourceContextType>({
  source: 'upload',
  setSource: () => {},
  isLive: false,
})

export function DataSourceProvider({ children }: { children: React.ReactNode }) {
  const [source, setSourceState] = useState<Source>('upload')

  useEffect(() => {
    try {
      const saved = (localStorage.getItem('xpmo-data-source') || localStorage.getItem('xpmoai-source')) as Source | null
      if (saved === 'live' || saved === 'upload') setSourceState(saved)
    } catch {}
    const listener=(event:Event)=>{
      const source=(event as CustomEvent<Source>).detail
      if(source==='live'||source==='upload')setSourceState(source)
    }
    window.addEventListener('xpmo-data-source-change',listener)
    return()=>window.removeEventListener('xpmo-data-source-change',listener)
  }, [])

  function setSource(s: Source) {
    setSourceState(s)
    try { localStorage.setItem('xpmo-data-source',s);localStorage.setItem('xpmoai-source',s);window.dispatchEvent(new CustomEvent('xpmo-data-source-change',{detail:s})) } catch {}
  }

  return (
    <DataSourceContext.Provider value={{ source, setSource, isLive: source === 'live' }}>
      {children}
    </DataSourceContext.Provider>
  )
}

export const useDataSource = () => useContext(DataSourceContext)

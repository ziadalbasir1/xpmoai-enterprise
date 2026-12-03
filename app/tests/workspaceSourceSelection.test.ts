import {describe,expect,it} from 'vitest'
import fs from 'node:fs'

const shell=fs.readFileSync(new URL('../src/components/workspace/WorkspaceShell.tsx',import.meta.url),'utf8')
const context=fs.readFileSync(new URL('../src/lib/datasource-context.tsx',import.meta.url),'utf8')
const scurves=fs.readFileSync(new URL('../src/app/dashboard/scurves/page.tsx',import.meta.url),'utf8')
const projects=fs.readFileSync(new URL('../src/app/dashboard/projects/page.tsx',import.meta.url),'utf8')

describe('Global workspace source selection',()=>{
  it('does not navigate away from the current page',()=>{
    expect(shell).not.toContain("router.push('/workspace/portfolio')")
    expect(shell).not.toContain('useRouter')
  })

  it('synchronizes the shared source context',()=>{
    expect(context).toContain("addEventListener('xpmo-data-source-change'")
    expect(context).toContain("localStorage.getItem('xpmo-data-source')")
  })

  it('keeps specialist pages synchronized in place',()=>{
    expect(scurves).toContain("addEventListener('xpmo-data-source-change'")
    expect(projects).toContain("source==='live'?'/dashboard/projects?live=1':'/dashboard/projects'")
  })
})

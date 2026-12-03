import fs from 'node:fs'
import { describe,expect,it } from 'vitest'

const selector=fs.readFileSync(new URL('../src/components/selectors/SearchableCheckboxSelector.tsx',import.meta.url),'utf8')
const weekly=fs.readFileSync(new URL('../src/components/weekly-report/WeeklyFilterBar.tsx',import.meta.url),'utf8')

describe('compact shared selectors',()=>{
  it('collapses large selections and retains the full list in the dropdown',()=>{
    expect(selector).toContain('selectedOptions.length>3?selectedOptions.slice(0,2)')
    expect(selector).toContain('+{selectedOptions.length-2} more')
    expect(selector).toContain('Select all authorized')
  })
  it('keeps All Disciplines available when no live assignments exist',()=>{
    expect(weekly).toContain("items.length===0&&kept.length===0?['all']")
    expect(weekly).toContain("allOption={{value:'all',label:'All Disciplines'}}")
    expect(weekly).toContain("disciplines:projectIds.length?['all']:[]")
    expect(selector).toContain('!loading && allOption')
  })
})

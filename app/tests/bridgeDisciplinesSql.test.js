import fs from 'node:fs'
import { describe,expect,it } from 'vitest'

const source=fs.readFileSync(new URL('../bridge/bridge.js',import.meta.url),'utf8')
const route=source.slice(source.indexOf("app.get('/api/disciplines'"),source.indexOf("app.get('/api/weekly-report'"))

describe('Bridge disciplines route',()=>{
  it('validates, deduplicates, and parameterizes project IDs',()=>{
    expect(route).toContain('rawProjectIds.some')
    expect(source).toContain('return [...new Set(')
    expect(route).toContain('request.input(`project${index}`,sql.Int,projectId)')
    expect(route).toContain('ta.proj_id IN (${placeholders})')
    expect(route).not.toContain("projectIds.join(',')")
  })
})

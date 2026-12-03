import fs from 'node:fs'
import { describe,expect,it } from 'vitest'

const page=fs.readFileSync(new URL('../src/app/dashboard/weekly-report/page.tsx',import.meta.url),'utf8')
const layout=fs.readFileSync(new URL('../src/components/workspace/WorkspaceShell.tsx',import.meta.url),'utf8')

describe('approved Weekly Progress production design',()=>{
  it('keeps the approved evidence order and removes look-ahead',()=>{
    const headings=['Decision Summary','4. Project S-Curve','5. Cost Intelligence','6. Schedule Intelligence','8. EVM Clock / Gauge Dashboard','9. Discipline Insights','10. Risk and Data-Quality Evidence']
    let position=-1
    for(const heading of headings){const next=page.indexOf(heading);expect(next).toBeGreaterThan(position);position=next}
    expect(page).not.toContain('Four-Week Look-Ahead')
    expect(page).not.toContain('Refresh Report')
  })
  it('uses persisted panel-width navigation icons',()=>{
    expect(layout).toContain('PanelLeftClose')
    expect(layout).toContain('PanelLeftOpen')
    expect(layout).toContain('xpmo-workspace-sidebar')
    expect(layout).toContain('Close navigation panel')
    expect(layout).toContain('Open navigation panel')
  })
})

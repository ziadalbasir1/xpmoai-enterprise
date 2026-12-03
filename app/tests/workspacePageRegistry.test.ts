import {describe,expect,it} from 'vitest'
import {WORKSPACE_PAGES,workspacePage} from '../src/lib/page-access/registry'
describe('workspace page registry',()=>{
 it('uses unique keys and routes',()=>{expect(new Set(WORKSPACE_PAGES.map(p=>p.key)).size).toBe(WORKSPACE_PAGES.length);expect(new Set(WORKSPACE_PAGES.map(p=>p.route)).size).toBe(WORKSPACE_PAGES.length)})
 it('keeps redesigned routes separate from existing dashboard',()=>{expect(WORKSPACE_PAGES.every(p=>p.route.startsWith('/workspace/'))).toBe(true);expect(WORKSPACE_PAGES.some(p=>p.route.startsWith('/dashboard'))).toBe(false)})
 it('enables the approved product entry points by default',()=>{expect(WORKSPACE_PAGES.filter(p=>p.defaultEnabled).map(p=>p.key)).toEqual(['products','portfolio','development','schedule-builder','executive','project-dashboard','data-organizer','schedule-assurance','invoicing','decisions','risks','central-reporting','supply-chain']);expect(workspacePage('products')?.defaultRoles).toContain('viewer');expect(workspacePage('portfolio')?.defaultRoles).toContain('viewer');expect(workspacePage('development')?.defaultRoles).toContain('viewer');expect(workspacePage('schedule-builder')?.defaultRoles).toContain('reviewer')})
})

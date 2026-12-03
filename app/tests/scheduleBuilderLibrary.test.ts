import {describe,expect,it} from 'vitest'
import {OPTIONAL_WORKFLOW_PACKAGES,SCHEDULE_FAMILIES} from '../src/lib/scheduleBuilderLibrary'
describe('enterprise schedule builder library',()=>{
 it('expands the building archetype into detailed activities under ten WBS nodes',()=>{const building=SCHEDULE_FAMILIES.find(x=>x.family==='Building Projects')!;expect(new Set(building.templates.map(x=>x.wbsId)).size).toBe(10);expect(building.templates.length).toBeGreaterThanOrEqual(55);expect(building.templates.filter(x=>x.wbsName==='Substructure').length).toBeGreaterThan(4)})
 it('provides more than one activity per deliverable for every starter family',()=>{for(const family of SCHEDULE_FAMILIES){const counts=new Map<string,number>();for(const item of family.templates)counts.set(item.wbsId,(counts.get(item.wbsId)||0)+1);expect([...counts.values()].every(count=>count>1)).toBe(true)}})
 it('keeps learned workflow packages optional, reusable, and uniquely identified',()=>{
  expect(OPTIONAL_WORKFLOW_PACKAGES.map(item=>item.id)).toEqual(['prequalification','design-approval','procurement','authority-approval'])
  const activities=OPTIONAL_WORKFLOW_PACKAGES.flatMap(item=>item.templates)
  expect(activities.length).toBeGreaterThanOrEqual(15)
  expect(new Set(activities.map(item=>item.id)).size).toBe(activities.length)
  expect(OPTIONAL_WORKFLOW_PACKAGES.every(item=>item.templates.length>2)).toBe(true)
 })
})

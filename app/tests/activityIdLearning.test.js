import {createRequire} from 'node:module';import{describe,it,expect}from'vitest';const require=createRequire(import.meta.url)
const{parseId,family,phaseRule,disciplineRule}=require('../scripts/activity-codes/activityIdLearningMission')
describe('activity ID intelligence',()=>{
 it('parses structured identifiers',()=>{const x=parseId('UG1-ED-E-FOC-S-1000');expect(x.tokens).toContain('FOC');expect(x.suffix).toBe('S');expect(x.primaryNumber).toBe(1000)})
 it('detects schedule families',()=>expect(family('ZAP1640-1')).toBe('SEC Substation Template'))
 it('classifies phase independently from discipline',()=>{const r={task_name:'SAS Equipment Test',wbs_path:'SAS > Pre Commissioning'};expect(phaseRule(r,parseId('T&C1160'))[0]).toBe('P-60-COM');expect(disciplineRule(r,parseId('T&C1160'))[0]).toBe('D-50-ICT')})
})

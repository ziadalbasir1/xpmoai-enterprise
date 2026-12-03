import {describe,expect,it} from 'vitest'
import {buildScheduleXer,type ScheduleXerPayload} from '../src/lib/scheduleXerExport'
import {parseXER} from '../src/lib/xerParser'

const payload:ScheduleXerPayload={project:{code:'XPMO-TEST',name:'Enterprise Schedule Test',start:'2026-07-26',dataDate:'2026-07-26',calendarName:'Standard 5 Day Workweek'},wbs:[{id:'WBS-000004',code:'WBS-000004',name:'Design'}],activities:[{id:'ACT-000003',code:'BP-0001',name:'Execute Design',wbsId:'WBS-000004',duration:10,start:'2026-07-26',finish:'2026-08-05'}]}
describe('schedule XER export',()=>{
 it('uses a P6-compatible header and required table names',()=>{const xer=buildScheduleXer(payload);expect(xer.startsWith('ERMHDR\t16.2\t')).toBe(true);for(const table of ['CURRTYPE','OBS','CALENDAR','PROJECT','PROJWBS','SCHEDOPTIONS','TASK','TASKPRED'])expect(xer).toContain(`%T\t${table}`);expect(xer).not.toContain('%T\tCURRENCY')})
 it('uses numeric P6 internal identifiers and remains parseable',()=>{const xer=buildScheduleXer(payload);expect(xer).toContain('%R\t910010001\t910000001\t910001001\t910000101');const parsed=parseXER(xer);expect(parsed.project.id).toBe('XPMO-TEST');expect(parsed.activities).toHaveLength(1);expect(parsed.activities[0].taskCode).toBe('BP-0001')})
 it('aligns every data row with its table field definition',()=>{let fields=0;for(const line of buildScheduleXer(payload).split(/\r?\n/)){if(line.startsWith('%F\t'))fields=line.split('\t').length-1;if(line.startsWith('%R\t'))expect(line.split('\t').length-1).toBe(fields)}})
})

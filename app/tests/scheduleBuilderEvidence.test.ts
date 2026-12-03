import {describe,expect,it} from 'vitest'
import {composeEvidenceFirstSchedule} from '@/lib/scheduleBuilderEvidence'

describe('Schedule Builder evidence precedence',()=>{
  it('uses submitted XER activities without automatically adding library templates',()=>{
    const xer=[{id:'XER-1',source:'xer'}]
    expect(composeEvidenceFirstSchedule(xer,[])).toEqual(xer)
  })

  it('adds only supplements the user explicitly selects after the XER',()=>{
    const xer=[{id:'XER-1',source:'xer'}]
    const selected=[{id:'LIB-1',source:'library'}]
    expect(composeEvidenceFirstSchedule(xer,selected)).toEqual([...xer,...selected])
  })

  it('preserves the original library-only flow when no XER evidence exists',()=>{
    const selected=[{id:'LIB-1',source:'library'}]
    expect(composeEvidenceFirstSchedule([],selected)).toEqual(selected)
  })
})

import {describe,expect,it} from 'vitest'
import {DEVELOPMENT_PLANNING_TYPES,calculateGroundedDevelopmentConfidence,formatDevelopmentPlanningTypes,toggleDevelopmentPlanningType} from '@/lib/developmentPlanning'

describe('Development page planning model',()=>{
  it('has no numeric confidence before evidence analysis exists',()=>{
    expect(calculateGroundedDevelopmentConfidence([])).toBeNull()
  })

  it('calculates a bounded confidence from analysed evidence',()=>{
    const confidence=calculateGroundedDevelopmentConfidence([{
      findings:{objectives:['Increase capacity'],scope:['New terminal'],risks:[]},
      numbers:['SAR 2bn'],dates:['2030'],gaps:['Confirm sponsor'],
    }])
    expect(confidence).toBe(44)
    expect(confidence).toBeGreaterThan(0)
    expect(confidence).toBeLessThanOrEqual(92)
  })

  it('supports none, one, several, all, and deselection',()=>{
    type PlanningType=typeof DEVELOPMENT_PLANNING_TYPES[number]
    let selected:PlanningType[]=[]
    selected=toggleDevelopmentPlanningType(selected,DEVELOPMENT_PLANNING_TYPES[0])
    selected=toggleDevelopmentPlanningType(selected,DEVELOPMENT_PLANNING_TYPES[2])
    expect(selected).toEqual([DEVELOPMENT_PLANNING_TYPES[0],DEVELOPMENT_PLANNING_TYPES[2]])
    selected=toggleDevelopmentPlanningType(selected,DEVELOPMENT_PLANNING_TYPES[0])
    expect(selected).toEqual([DEVELOPMENT_PLANNING_TYPES[2]])
    selected=DEVELOPMENT_PLANNING_TYPES.reduce((current,value)=>toggleDevelopmentPlanningType(current,value),[] as PlanningType[])
    expect(selected).toHaveLength(DEVELOPMENT_PLANNING_TYPES.length)
    expect(formatDevelopmentPlanningTypes(selected)).toContain('Strategic initiative')
  })
})

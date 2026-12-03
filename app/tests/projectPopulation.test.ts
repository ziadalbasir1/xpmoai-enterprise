import {describe,expect,it} from 'vitest'
import {normalizeProjectPopulation} from '@/lib/projectPopulation'

describe('Project schedule population',()=>{
  it('normalizes live P6 camel-case KPI fields',()=>{
    expect(normalizeProjectPopulation({activityCount:5503,completeCount:3900,activeCount:100,notStartedCount:1503,milestoneCount:44,criticalCount:22})).toEqual({
      activity_count:5503,complete_count:3900,active_count:100,not_started_count:1503,milestone_count:44,critical_count:22,
    })
  })

  it('preserves uploaded snapshot snake-case KPI fields',()=>{
    expect(normalizeProjectPopulation({activity_count:10,complete_count:4,active_count:2,not_started_count:4,milestone_count:1,critical_count:3})).toEqual({
      activity_count:10,complete_count:4,active_count:2,not_started_count:4,milestone_count:1,critical_count:3,
    })
  })

  it('uses zero only when a count is genuinely unavailable',()=>{
    expect(normalizeProjectPopulation(undefined)).toEqual({activity_count:0,complete_count:0,active_count:0,not_started_count:0,milestone_count:0,critical_count:0})
  })
})

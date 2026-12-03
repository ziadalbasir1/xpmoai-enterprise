export type ProjectPopulation = {
  activity_count:number
  complete_count:number
  active_count:number
  not_started_count:number
  milestone_count:number
  critical_count:number
}

const count=(value:unknown)=>Number.isFinite(Number(value))?Number(value):0

export function normalizeProjectPopulation(kpis:Record<string,unknown>|null|undefined):ProjectPopulation{
  return {
    activity_count:count(kpis?.activity_count??kpis?.activityCount),
    complete_count:count(kpis?.complete_count??kpis?.completeCount),
    active_count:count(kpis?.active_count??kpis?.activeCount),
    not_started_count:count(kpis?.not_started_count??kpis?.notStartedCount),
    milestone_count:count(kpis?.milestone_count??kpis?.milestoneCount),
    critical_count:count(kpis?.critical_count??kpis?.criticalCount),
  }
}

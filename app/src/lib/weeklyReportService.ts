export interface WeeklyFilters {
  epsIds: string[]
  projectIds: string[]
  disciplines: string[]
  phases: string[]
  year: string
}

async function request<T>(url: string): Promise<T> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  return response.json()
}

// ---------------- EPS ----------------

export async function loadEPSTree() {
  return request('/api/live/eps-tree')
}

// ---------------- Projects ----------------

export async function loadProjects(epsIds: string[]) {

  if (epsIds.length === 0)
    return []

  return request(
    `/api/live/projects?eps_ids=${encodeURIComponent(epsIds.join(','))}`
  )
}

// ---------------- Weekly Report ----------------

export async function loadWeeklyReport(filters: WeeklyFilters): Promise<WeeklyReportResponse> {

  const params = new URLSearchParams()

  params.set(
    'project_ids',
    filters.projectIds.join(',')
  )

  if (filters.disciplines.length) {
    params.set(
      'disciplines',
      filters.disciplines.join(',')
    )
  }
  if(filters.phases.length) params.set('phases',filters.phases.join(','))
  if(filters.year) params.set('year',filters.year)

  return request<WeeklyReportResponse>(
    `/api/live/weekly-report?${params.toString()}`
  )
}
import type { WeeklyReportResponse } from './weeklyReportTypes'

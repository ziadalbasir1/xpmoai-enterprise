export const DEVELOPMENT_PLANNING_TYPES = [
  'New asset or facility',
  'Business expansion',
  'Infrastructure programme',
  'Operational improvement',
  'Strategic initiative',
] as const

export type DevelopmentPlanningType = (typeof DEVELOPMENT_PLANNING_TYPES)[number]

export type DevelopmentEvidenceAnalysis = {
  findings: Record<string, string[]>
  numbers: string[]
  dates: string[]
  gaps: string[]
}

export function toggleDevelopmentPlanningType(selected: DevelopmentPlanningType[], value: DevelopmentPlanningType): DevelopmentPlanningType[] {
  return selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value]
}

export function calculateGroundedDevelopmentConfidence(analyses: DevelopmentEvidenceAnalysis[]): number | null {
  if (analyses.length === 0) return null

  const categories = new Set(analyses.flatMap(analysis => Object.entries(analysis.findings)
    .filter(([, items]) => items.length > 0)
    .map(([key]) => key))).size
  const signals = analyses.reduce((total, analysis) => total + analysis.numbers.length + analysis.dates.length, 0)
  const gaps = new Set(analyses.flatMap(analysis => analysis.gaps)).size

  return Math.max(20, Math.min(92,
    32 + Math.min(40, categories * 5) + Math.min(12, signals * 2) - Math.min(12, gaps * 2),
  ))
}

export function formatDevelopmentPlanningTypes(selected: DevelopmentPlanningType[]): string {
  return selected.join(', ')
}

export const SCURVE_THEME = {
  background: '#071018',
  panel: '#0b1620',
  grid: '#263746',
  axis: '#dce7ef',
  muted: '#a9bdca',
  planned: '#8fd3ff',
  earned: '#9ff3b3',
  actual: '#79d4c5',
  reference: '#ff9f9f',
  comparison: ['#c8a7ff', '#ffb4d3', '#8ff0e6'],
  tooltip: { backgroundColor: '#101d28', border: '1px solid #40586a', borderRadius: 8, color: '#f4f8fb' },
} as const

export const SCURVE_AXIS_TICK = { fill: SCURVE_THEME.axis, fontSize: 10, fontWeight: 600 } as const

export function compactCurveValue(value: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0)
}

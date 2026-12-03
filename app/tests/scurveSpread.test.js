import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { costThroughDate, fallbackCalendar, parseCalendar, spreadActivityCost } = require('../bridge/scurveSpread.js')

describe('P6 calendar cost spreading', () => {
  it('spreads cost only across fallback Sunday-Thursday working days', () => {
    const acc = new Map()
    spreadActivityCost(500, '2026-07-01', '2026-07-07', fallbackCalendar(), acc)

    expect(acc.get('2026-07')).toBe(500)
    expect([...acc.values()].reduce((sum, value) => sum + value, 0)).toBe(500)
  })

  it('preserves total cost across month boundaries', () => {
    const acc = new Map()
    spreadActivityCost(1000, '2026-07-29', '2026-08-05', fallbackCalendar(), acc)

    expect(acc.has('2026-07')).toBe(true)
    expect(acc.has('2026-08')).toBe(true)
    expect([...acc.values()].reduce((sum, value) => sum + value, 0)).toBeCloseTo(1000, 8)
  })

  it('fails closed to an unusable calendar when P6 calendar data is absent', () => {
    const calendar = parseCalendar(null)
    expect(calendar.ok).toBe(false)
    expect(calendar.work.every(Boolean)).toBe(false)
  })

  it('calculates planned value through a working-day cutoff', () => {
    const calendar = fallbackCalendar()
    expect(costThroughDate(500, '2026-07-05', '2026-07-09', '2026-07-04', calendar)).toBe(0)
    expect(costThroughDate(500, '2026-07-05', '2026-07-09', '2026-07-07', calendar)).toBe(300)
    expect(costThroughDate(500, '2026-07-05', '2026-07-09', '2026-07-10', calendar)).toBe(500)
  })
})

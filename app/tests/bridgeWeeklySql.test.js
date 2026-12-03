import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = readFileSync(new URL('../bridge/bridge.js', import.meta.url), 'utf8')
const weekly = source.slice(source.indexOf("app.get('/api/weekly-report'"), source.indexOf('// ─── Pipeline endpoints'))

describe('Bridge weekly SQL contract', () => {
  it('aggregates only proved TASKRSRC cost fields for this installed schema', () => {
    expect(weekly).toContain('OUTER APPLY (')
    expect(weekly).toContain('tr.target_cost')
    expect(weekly).toContain('tr.act_reg_cost')
    expect(weekly).toContain('tr.act_ot_cost')
    expect(weekly).toContain('tr.remain_cost')
    expect(weekly).not.toContain('target_expense_cost')
    expect(weekly).not.toContain('act_expense_cost')
  })

  it('uses a parameterized EXISTS discipline filter instead of multiplying cost joins', () => {
    expect(weekly).toContain('AND EXISTS (')
    expect(weekly).toContain('ac_disc.short_name=@discipline')
    expect(weekly).not.toContain('discEsc')
    expect(weekly).not.toContain('${discJoin}')
  })

  it('reconciles headline PV and full-unit S-curve from the same rows', () => {
    expect(weekly).toContain('costThroughDate(row.target_cost')
    expect(weekly).toContain('spreadRows(rowsRes.recordset, calCache, ev.data_date, 1)')
    expect(weekly).toContain('scurveAsOf:{date:dataDate,planned:bcws,earned:bcwp,actual:ac}')
  })
})

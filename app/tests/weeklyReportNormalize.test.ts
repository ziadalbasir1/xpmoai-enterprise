import { describe, expect, it } from 'vitest'
import { normalizeWeeklyReport } from '@/lib/weeklyReportNormalize'

describe('normalizeWeeklyReport', () => {
  it('maps Bridge EVM, metadata, risks, and look-ahead into the shared contract', () => {
    const report = normalizeWeeklyReport({
      meta: {
        dataDate: '2026-07-15',
        discipline: 'ENG',
        projects: [{ id: 101, code: 'P-101', title: 'Project 101' }],
      },
      evm: {
        bac: 1000, bcwp: 450, bcws: 500, ac: 400, eac: 900,
        vac: 100, sv: -50, cv: 50, spi: 0.9, cpi: 1.125,
        pctComplete: 45, forecastFinish: '2026-12-31', currency: 'SAR',
      },
      risks: {
        negativeFloat: [{ taskId: 1, taskCode: 'A-1', taskName: 'Late design', totalFloatDays: -3 }],
      },
      lookAhead: [{
        taskId: 2, taskCode: 'A-2', taskName: 'Mobilize', start: '2026-07-20',
        status: 'TK_NotStart', wbsCode: '1.2', totalFloatDays: 2, disciplineCode: 'ENG',
      }],
      scurve: [{ period: '2026-07', plannedCum: 500, earnedCum: 450, actualCum: 400 }],
      scurveAsOf: { date: '2026-07-15', planned: 500, earned: 450, actual: 400 },
    }, ['101'], 'ENG')

    expect(report.meta.projects).toEqual([{ projectId: 101, projectName: 'Project 101', epsId: null }])
    expect(report.evm).toMatchObject({ bac: 1000, bcwp: 450, bcws: 500, ac: 400, spi: 0.9, cpi: 1.125 })
    expect(report.risk.critical).toEqual([])
    expect(report.analyticalWarnings?.[0].description).toContain('Late design')
    expect(report.lookAhead[0]).toMatchObject({ activityId: 'A-2', week1: 1, status: 'Planned', discipline: 'ENG' })
    expect(report.scurve[0]).toMatchObject({ period: '2026-07', plannedCum: 500, earnedCum: 450, actualCum: 400 })
    expect(report.scurveAsOf).toEqual({ date: '2026-07-15', planned: 500, earned: 450, actual: 400 })
    expect(report.traceability.formulaDefinitions.EAC).toBe('AC + remaining cost')
    expect(report.metricAvailability).toMatchObject({ pv: true, ev: true, ac: true, spi: true, cpi: true })
  })

  it('uses safe zeroes and low confidence for absent metrics', () => {
    const report = normalizeWeeklyReport({}, ['22'], '')

    expect(report.evm).toMatchObject({ bac: 0, bcwp: 0, bcws: 0, ac: 0, spi: 0, cpi: 0 })
    expect(report.meta.projectIds).toEqual(['22'])
    expect(report.meta.confidenceLevel).toBe('Low')
    expect(report.forecast.confidence).toBe(0)
  })

  it('keeps future PV but removes EV and actuals after the P6 data-date month', () => {
    const report = normalizeWeeklyReport({
      meta: { dataDate: '2026-07-15' },
      scurve: [
        { period: '2026-07-01', plannedCum: 500, earnedCum: 450, actualCum: 400 },
        { period: '2026-08-01', plannedCum: 600, earnedCum: 450, actualCum: 400 },
      ],
    }, ['101'], '')

    expect(report.scurve[0]).toMatchObject({ plannedCum: 500, earnedCum: 450, actualCum: 400 })
    expect(report.scurve[1]).toMatchObject({ plannedCum: 600, earnedCum: null, actualCum: null })
  })

  it('separates extreme negative float as a data-quality exception', () => {
    const report = normalizeWeeklyReport({ risks:{ negativeFloat:[{taskCode:'OLD-1',project:'P-1',totalFloatDays:-4000}] } }, ['1'], 'all')
    expect(report.analyticalWarnings).toEqual([])
    expect(report.dataQualityExceptions?.[0]).toMatchObject({ activityId:'OLD-1',project:'P-1',totalFloatDays:-4000 })
    expect(report.risk.activeCount).toBe(0)
  })
})

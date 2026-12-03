import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { consensus, explicitDiscipline, explicitPhase, PHASE_MAP } = require('../scripts/activity-codes/completeRemainingAssignments')

describe('activity-code completion rules', () => {
  it('requires strong contextual consensus', () => {
    expect(consensus([{code:'A'},{code:'A'},{code:'B'}],'code')).toBeNull()
    expect(consensus([{code:'A'},{code:'A'},{code:'A'}],'code').code).toBe('A')
  })
  it('classifies discipline and phase independently', () => {
    const row={activityName:'Final commissioning of SAS system',wbsPath:'Substation > SAS'}
    expect(explicitDiscipline(row).code).toBe('D-50-ICT')
    expect(explicitPhase(row).code).toBe('P-60-COM')
  })
  it('maps legacy lifecycle labels to the verified live dictionary', () => {
    expect(PHASE_MAP.get('P-40-CON')).toBe('P-50-CON')
    expect(PHASE_MAP.get('P-05-MIL')).toBe('P-95-MST')
  })
})

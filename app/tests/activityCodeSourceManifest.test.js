import { createRequire } from 'node:module'
import fs from 'node:fs'
import { describe, it, expect } from 'vitest'

const require = createRequire(import.meta.url)
const { loadManifest, workbookAvailability, validateWorkbook, makeCandidatePackages } = require('../scripts/activity-codes/sourcePolicy')

describe('controlling activity-code source', () => {
  it('pins safe write policy and lifecycle reconciliation', () => {
    const manifest = loadManifest()
    expect(manifest.policyVersion).toBe('XPMO-ACTCODE-3.0')
    expect(manifest.safety.writeEnabled).toBe(false)
    expect(manifest.safety.allowGeneralFallback).toBe(false)
    expect(manifest.lifecycle.status).toBe('BLOCKED_PENDING_DICTIONARY_RECONCILIATION')
  })

  it('validates the controlling workbook and eligibility gates', async () => {
    const manifest = loadManifest()
    const availability = workbookAvailability(manifest)
    if (!availability.available) {
      expect(availability.reason).toBe('ARTIFACT_NOT_PRESENT')
      expect(availability.expectedSha256).toMatch(/^[A-F0-9]{64}$/)
      expect(manifest.workbook.expectedRows).toBe(66400)
      expect(manifest.workbook.expectedProjects).toBe(33)
      expect(manifest.workbook.eligibleRows + manifest.workbook.reviewRows).toBe(manifest.workbook.expectedRows)
      await expect(validateWorkbook(manifest)).rejects.toMatchObject({ code: 'ARTIFACT_NOT_PRESENT' })
      return
    }

    const validated = await validateWorkbook(manifest)
    const packages = makeCandidatePackages(validated)
    expect(validated.rows).toHaveLength(66400)
    expect(validated.projectIds).toHaveLength(33)
    expect(validated.eligible).toBe(44422)
    expect(validated.review).toBe(21978)
    expect(packages.reviewRequired).toHaveLength(21978)
    expect(packages.reviewRequired.every(row => !Object.hasOwn(row, 'code'))).toBe(true)
  }, 30000)

  it('disables legacy General fallback and raw-SQL injection entry', () => {
    const source = fs.readFileSync(new URL('../bridge/disciplineIntegration.js', import.meta.url), 'utf8')
    expect(source).toContain("status: 'Review Required — Do Not Inject'")
    expect(source).toContain("code: '', confidence:")
    expect(source).toContain('Legacy raw-SQL activity-code injection is disabled by XPMO-ACTCODE-3.0')
  })
})

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const protectedSources = [
  'activity-codes/execution/directSqlAdapter.js',
  'scripts/activity-codes/executePackage.js',
  'scripts/activity-codes/executeProjectCorrection.js',
  'scripts/activity-codes/executeAllMissingPackage.js',
  'scripts/activity-codes/executeRemainingPartialPackage.js',
  'scripts/activity-codes/executeXpmoUpReset.js',
  'bridge/disciplineIntegration.js',
].map(file => ({
  file,
  source: readFileSync(resolve(process.cwd(), file), 'utf8'),
}))

describe('Primavera database protection policy', () => {
  it('contains no automatic SQL backup or restore-verification command', () => {
    for (const { file, source } of protectedSources) {
      expect(source, file).not.toMatch(/\bBACKUP\s+DATABASE\b/i)
      expect(source, file).not.toMatch(/\bRESTORE\s+VERIFYONLY\b/i)
    }
  })

  it('contains no destructive P6 SQL operation', () => {
    for (const { file, source } of protectedSources) {
      expect(source, file).not.toMatch(/\bDELETE\s+FROM\s+(?:dbo\.)?(?:TASK|TASKACTV|PROJECT|PROJWBS|TASKPRED|ACTVCODE|ACTVTYPE)\b/i)
      expect(source, file).not.toMatch(/\b(?:TRUNCATE\s+TABLE|DROP\s+(?:TABLE|DATABASE))\b/i)
    }
  })

  it('requires manual-backup confirmation on executable write paths', () => {
    for (const file of [
      'scripts/activity-codes/executePackage.js',
      'scripts/activity-codes/executeProjectCorrection.js',
      'scripts/activity-codes/executeAllMissingPackage.js',
      'scripts/activity-codes/executeRemainingPartialPackage.js',
      'scripts/activity-codes/executeXpmoUpReset.js',
    ]) {
      const source = protectedSources.find(item => item.file === file)?.source
      expect(source, file).toContain('XPMO_MANUAL_BACKUP_CONFIRMED')
    }
  })
})

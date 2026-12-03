import { describe, expect, it } from 'vitest'
import {
  ENTERPRISE_LIBRARY_DOMAINS,
  loadEnterpriseLibraryObject,
  validateEnterpriseLibrary,
} from '@/lib/enterpriseLibrary'

describe('Enterprise Library', () => {
  it('contains every governed domain', () => {
    expect(ENTERPRISE_LIBRARY_DOMAINS).toHaveLength(18)
    expect(ENTERPRISE_LIBRARY_DOMAINS[0]).toBe('01-WBS')
    expect(ENTERPRISE_LIBRARY_DOMAINS[17]).toBe('18-Reports')
  })

  it('loads and validates the authoritative catalog', async () => {
    await expect(validateEnterpriseLibrary()).resolves.toMatchObject({
      objectCount: 0,
      versionCount: 0,
      dependencyGraph: { nodes: [], topologicalOrder: [] },
      indexes: { byId: {}, byDomain: {} },
    })
    await expect(loadEnterpriseLibraryObject('missing-object')).resolves.toBeNull()
  })
})

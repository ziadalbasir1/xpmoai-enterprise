import { describe, expect, it } from 'vitest'
import { buildDependencyGraph } from '@/lib/enterpriseLibraryGraph'
import { buildEnterpriseLibraryIndexes } from '@/lib/enterpriseLibraryIndex'
import {
  compareSemver,
  parseDependencyReference,
  type VersionedEnterpriseLibraryObject,
} from '@/lib/enterpriseLibraryModel'
import {
  assertMutableVersion,
  canTransitionApproval,
  transitionApproval,
} from '@/lib/enterpriseLibraryWorkflow'

function object(
  id: string,
  version: string,
  dependencies: string[] = [],
): VersionedEnterpriseLibraryObject {
  return {
    id,
    domain: '17-Validation-Rules',
    metadata: {
      version,
      source: 'framework-test',
      industry: 'cross-industry',
      country: 'global',
      projectType: 'all',
      confidence: 1,
      approvalStatus: 'draft',
      dependencies,
      createdAt: '2026-07-30T00:00:00.000Z',
      createdBy: 'test',
      approvalHistory: [{
        from: null,
        to: 'draft',
        actor: 'test',
        at: '2026-07-30T00:00:00.000Z',
        comment: 'Created for test',
      }],
    },
    content: {},
  }
}

describe('Enterprise Library management framework', () => {
  it('uses semantic versions and pinned dependency references', () => {
    expect(compareSemver('1.2.0', '1.10.0')).toBeLessThan(0)
    expect(parseDependencyReference('base-rule@2.0.1')).toEqual({
      id: 'base-rule',
      version: '2.0.1',
    })
    expect(() => parseDependencyReference('base-rule')).toThrow('pinned')
  })

  it('builds indexes without duplicating business content', () => {
    const indexes = buildEnterpriseLibraryIndexes([object('rule-a', '1.0.0')])
    expect(indexes.byId['rule-a'][0]).toMatchObject({
      version: '1.0.0',
      domain: '17-Validation-Rules',
    })
    expect(indexes.byDomain['17-Validation-Rules']).toEqual(['rule-a@1.0.0'])
    expect(indexes.byApprovalStatus.draft).toEqual(['rule-a@1.0.0'])
  })

  it('builds a topological dependency graph and detects cycles', () => {
    const base = object('base-rule', '1.0.0')
    const child = object('child-rule', '1.0.0', ['base-rule@1.0.0'])
    expect(buildDependencyGraph([child, base]).topologicalOrder).toEqual([
      'base-rule@1.0.0',
      'child-rule@1.0.0',
    ])
    base.metadata.dependencies = ['child-rule@1.0.0']
    expect(() => buildDependencyGraph([base, child])).toThrow('cycle')
  })

  it('enforces approval transitions and immutable approved versions', () => {
    const draft = object('rule-a', '1.0.0')
    expect(canTransitionApproval('draft', 'approved')).toBe(false)
    const inReview = transitionApproval(draft, 'in-review', 'reviewer', 'Ready for review')
    const approved = transitionApproval(inReview, 'approved', 'owner', 'Approved')
    expect(approved.metadata.approvalHistory).toHaveLength(3)
    expect(() => assertMutableVersion(approved)).toThrow('immutable')
    expect(() => transitionApproval(approved, 'draft', 'owner', 'Edit')).toThrow('Invalid')
  })
})

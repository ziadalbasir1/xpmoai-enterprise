import type {
  ApprovalStatus,
  EnterpriseLibraryDomain,
  EnterpriseLibraryMetadata,
  EnterpriseLibraryObject,
} from './enterpriseLibrary'

export const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/
export const DEPENDENCY_PATTERN = /^([a-z0-9][a-z0-9._-]+)@((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?)$/

export interface ApprovalEvent {
  from: ApprovalStatus | null
  to: ApprovalStatus
  actor: string
  at: string
  comment: string
}

export interface VersionedEnterpriseLibraryMetadata extends EnterpriseLibraryMetadata {
  createdAt: string
  createdBy: string
  approvalHistory: ApprovalEvent[]
}

export interface VersionedEnterpriseLibraryObject<T = unknown>
  extends Omit<EnterpriseLibraryObject<T>, 'metadata'> {
  metadata: VersionedEnterpriseLibraryMetadata
}

export interface CatalogVersion {
  version: string
  path: string
  approvalStatus: ApprovalStatus
  sha256: string
}

export interface CatalogObject {
  id: string
  domain: EnterpriseLibraryDomain
  latestVersion: string
  versions: CatalogVersion[]
}

export interface EnterpriseLibraryCatalog {
  schemaVersion: '2.0.0'
  generatedAt: string | null
  objects: CatalogObject[]
}

export interface EnterpriseLibraryIndexEntry {
  id: string
  domain: EnterpriseLibraryDomain
  version: string
  approvalStatus: ApprovalStatus
  source: string
  industry: string
  country: string
  projectType: string
  dependencies: string[]
}

export interface EnterpriseLibraryIndexes {
  byId: Record<string, EnterpriseLibraryIndexEntry[]>
  byDomain: Partial<Record<EnterpriseLibraryDomain, string[]>>
  byApprovalStatus: Record<ApprovalStatus, string[]>
  byIndustry: Record<string, string[]>
  byCountry: Record<string, string[]>
  byProjectType: Record<string, string[]>
}

export function parseDependencyReference(reference: string): { id: string; version: string } {
  const match = DEPENDENCY_PATTERN.exec(reference)
  if (!match) throw new Error(`Dependency must be pinned as "object-id@semver": ${reference}`)
  return { id: match[1], version: match[2] }
}

export function compareSemver(left: string, right: string): number {
  const leftMatch = SEMVER_PATTERN.exec(left)
  const rightMatch = SEMVER_PATTERN.exec(right)
  if (!leftMatch || !rightMatch) throw new Error(`Invalid semantic version: ${!leftMatch ? left : right}`)
  for (let index = 1; index <= 3; index += 1) {
    const difference = Number(leftMatch[index]) - Number(rightMatch[index])
    if (difference !== 0) return difference
  }
  const leftPre = leftMatch[4]
  const rightPre = rightMatch[4]
  if (leftPre === rightPre) return 0
  if (!leftPre) return 1
  if (!rightPre) return -1
  return leftPre.localeCompare(rightPre)
}

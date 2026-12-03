import type { ApprovalStatus, EnterpriseLibraryDomain } from './enterpriseLibrary'
import type {
  EnterpriseLibraryIndexEntry,
  EnterpriseLibraryIndexes,
  VersionedEnterpriseLibraryObject,
} from './enterpriseLibraryModel'

function add(index: Record<string, string[]>, key: string, reference: string): void {
  const values = index[key] || (index[key] = [])
  if (!values.includes(reference)) values.push(reference)
}

export function buildEnterpriseLibraryIndexes(
  objects: VersionedEnterpriseLibraryObject[],
): EnterpriseLibraryIndexes {
  const byId: Record<string, EnterpriseLibraryIndexEntry[]> = {}
  const byDomain: Partial<Record<EnterpriseLibraryDomain, string[]>> = {}
  const byApprovalStatus: Record<ApprovalStatus, string[]> = {
    draft: [],
    'in-review': [],
    approved: [],
    rejected: [],
    retired: [],
  }
  const byIndustry: Record<string, string[]> = {}
  const byCountry: Record<string, string[]> = {}
  const byProjectType: Record<string, string[]> = {}

  for (const object of objects) {
    const metadata = object.metadata
    const reference = `${object.id}@${metadata.version}`
    const entry: EnterpriseLibraryIndexEntry = {
      id: object.id,
      domain: object.domain,
      version: metadata.version,
      approvalStatus: metadata.approvalStatus,
      source: metadata.source,
      industry: metadata.industry,
      country: metadata.country,
      projectType: metadata.projectType,
      dependencies: [...metadata.dependencies],
    }
    ;(byId[object.id] ||= []).push(entry)
    ;(byDomain[object.domain] ||= []).push(reference)
    add(byApprovalStatus, metadata.approvalStatus, reference)
    add(byIndustry, metadata.industry, reference)
    add(byCountry, metadata.country, reference)
    add(byProjectType, metadata.projectType, reference)
  }
  for (const entries of Object.values(byId)) {
    entries.sort((left, right) => left.version.localeCompare(right.version))
  }
  return { byId, byDomain, byApprovalStatus, byIndustry, byCountry, byProjectType }
}

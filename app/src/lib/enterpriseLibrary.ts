import { promises as fs } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { buildDependencyGraph, type DependencyGraph } from './enterpriseLibraryGraph'
import { buildEnterpriseLibraryIndexes } from './enterpriseLibraryIndex'
import {
  compareSemver,
  SEMVER_PATTERN,
  type EnterpriseLibraryCatalog,
  type EnterpriseLibraryIndexes,
  type VersionedEnterpriseLibraryMetadata,
  type VersionedEnterpriseLibraryObject,
} from './enterpriseLibraryModel'

export const ENTERPRISE_LIBRARY_DOMAINS = [
  '01-WBS',
  '02-Schedule-Templates',
  '03-Phase-Library',
  '04-Activity-Code-Library',
  '05-BOQ-Library',
  '06-Productivity-Library',
  '07-Resource-Library',
  '08-Cost-Library',
  '09-Risk-Library',
  '10-Contract-Library',
  '11-Procurement-Library',
  '12-Construction-Methods',
  '13-Lessons-Learned',
  '14-Benchmarks',
  '15-AI-Knowledge',
  '16-Dictionaries',
  '17-Validation-Rules',
  '18-Reports',
] as const

export type EnterpriseLibraryDomain = typeof ENTERPRISE_LIBRARY_DOMAINS[number]
export type ApprovalStatus = 'draft' | 'in-review' | 'approved' | 'rejected' | 'retired'

export interface EnterpriseLibraryMetadata {
  version: string
  source: string
  industry: string
  country: string
  projectType: string
  confidence: number
  approvalStatus: ApprovalStatus
  dependencies: string[]
}

export interface EnterpriseLibraryObject<T = unknown> {
  id: string
  domain: EnterpriseLibraryDomain
  metadata: EnterpriseLibraryMetadata
  content: T
}

const libraryRoot = path.resolve(process.cwd(), 'enterprise-library')
const catalogPath = path.join(libraryRoot, 'manifests', 'catalog.json')
const domainSet = new Set<string>(ENTERPRISE_LIBRARY_DOMAINS)

function assertString(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Enterprise Library metadata "${name}" is required`)
  }
}

export function validateEnterpriseLibraryObject(value: unknown): VersionedEnterpriseLibraryObject {
  if (!value || typeof value !== 'object') throw new Error('Invalid Enterprise Library object')
  const object = value as Partial<EnterpriseLibraryObject>
  assertString(object.id, 'id')
  assertString(object.domain, 'domain')
  if (!domainSet.has(object.domain)) throw new Error(`Unknown Enterprise Library domain: ${object.domain}`)
  if (!object.metadata || typeof object.metadata !== 'object') {
    throw new Error(`Enterprise Library object ${object.id} has no metadata`)
  }
  const metadata = object.metadata as VersionedEnterpriseLibraryMetadata
  for (const field of ['version', 'source', 'industry', 'country', 'projectType'] as const) {
    assertString(metadata[field], field)
  }
  if (typeof metadata.confidence !== 'number' || metadata.confidence < 0 || metadata.confidence > 1) {
    throw new Error(`Enterprise Library object ${object.id} has invalid confidence`)
  }
  if (!['draft', 'in-review', 'approved', 'rejected', 'retired'].includes(metadata.approvalStatus)) {
    throw new Error(`Enterprise Library object ${object.id} has invalid approval status`)
  }
  if (!Array.isArray(metadata.dependencies) || metadata.dependencies.some(item => typeof item !== 'string')) {
    throw new Error(`Enterprise Library object ${object.id} has invalid dependencies`)
  }
  if (!SEMVER_PATTERN.test(metadata.version)) {
    throw new Error(`Enterprise Library object ${object.id} must use semantic versioning`)
  }
  assertString(metadata.createdAt, 'createdAt')
  assertString(metadata.createdBy, 'createdBy')
  if (Number.isNaN(Date.parse(metadata.createdAt))) {
    throw new Error(`Enterprise Library object ${object.id} has invalid createdAt`)
  }
  if (!Array.isArray(metadata.approvalHistory)) {
    throw new Error(`Enterprise Library object ${object.id} has invalid approval history`)
  }
  if (!Object.prototype.hasOwnProperty.call(object, 'content')) {
    throw new Error(`Enterprise Library object ${object.id} has no content`)
  }
  return object as VersionedEnterpriseLibraryObject
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, 'utf8'))
}

async function loadCatalog(): Promise<EnterpriseLibraryCatalog> {
  const catalog = await readJson(catalogPath) as EnterpriseLibraryCatalog
  if (!catalog || catalog.schemaVersion !== '2.0.0' || !Array.isArray(catalog.objects)) {
    throw new Error('Invalid Enterprise Library catalog')
  }
  return catalog
}

function resolveObjectPath(relativePath: string): string {
  const resolved = path.resolve(libraryRoot, relativePath)
  if (!resolved.startsWith(`${libraryRoot}${path.sep}`)) {
    throw new Error('Enterprise Library catalog path escapes the library root')
  }
  return resolved
}

export async function loadEnterpriseLibraryObject<T = unknown>(
  id: string,
  options: { includeUnapproved?: boolean; version?: string } = {},
): Promise<VersionedEnterpriseLibraryObject<T> | null> {
  const catalog = await loadCatalog()
  const entry = catalog.objects.find(item => item.id === id)
  if (!entry) return null
  const selectedVersion = options.version || entry.latestVersion
  const version = entry.versions.find(item => item.version === selectedVersion)
  if (!version) return null
  const object = validateEnterpriseLibraryObject(await readJson(resolveObjectPath(version.path)))
  if (!options.includeUnapproved && object.metadata.approvalStatus !== 'approved') return null
  return object as VersionedEnterpriseLibraryObject<T>
}

export interface EnterpriseLibraryValidationResult {
  objectCount: number
  versionCount: number
  indexes: EnterpriseLibraryIndexes
  dependencyGraph: DependencyGraph
}

export async function validateEnterpriseLibrary(): Promise<EnterpriseLibraryValidationResult> {
  const catalog = await loadCatalog()
  const ids = new Set<string>()
  const references = new Set<string>()
  const objects: VersionedEnterpriseLibraryObject[] = []
  for (const entry of catalog.objects) {
    assertString(entry.id, 'catalog.id')
    if (ids.has(entry.id)) throw new Error(`Duplicate Enterprise Library object ID: ${entry.id}`)
    ids.add(entry.id)
    if (!domainSet.has(entry.domain)) throw new Error(`Unknown catalog domain: ${entry.domain}`)
    if (!Array.isArray(entry.versions) || entry.versions.length === 0) {
      throw new Error(`Catalog object ${entry.id} has no versions`)
    }
    const versionNames = new Set<string>()
    for (const version of entry.versions) {
      assertString(version.path, 'catalog.version.path')
      if (!SEMVER_PATTERN.test(version.version)) throw new Error(`Invalid catalog version: ${version.version}`)
      if (versionNames.has(version.version)) throw new Error(`Duplicate version: ${entry.id}@${version.version}`)
      versionNames.add(version.version)
      const reference = `${entry.id}@${version.version}`
      if (references.has(reference)) throw new Error(`Duplicate Enterprise Library reference: ${reference}`)
      references.add(reference)
      const bytes = await fs.readFile(resolveObjectPath(version.path))
      const checksum = createHash('sha256').update(bytes).digest('hex')
      if (checksum !== version.sha256) throw new Error(`Checksum mismatch: ${reference}`)
      const object = validateEnterpriseLibraryObject(JSON.parse(bytes.toString('utf8')))
      if (object.id !== entry.id || object.domain !== entry.domain) {
        throw new Error(`Catalog identity does not match object: ${reference}`)
      }
      if (object.metadata.version !== version.version ||
          object.metadata.approvalStatus !== version.approvalStatus) {
        throw new Error(`Catalog metadata does not match object: ${reference}`)
      }
      objects.push(object)
    }
    if (!versionNames.has(entry.latestVersion)) throw new Error(`Invalid latest version for ${entry.id}`)
    const actualLatest = [...versionNames].sort(compareSemver).at(-1)
    if (entry.latestVersion !== actualLatest) throw new Error(`Latest version is stale for ${entry.id}`)
  }
  const dependencyGraph = buildDependencyGraph(objects)
  const indexes = buildEnterpriseLibraryIndexes(objects)
  return {
    objectCount: catalog.objects.length,
    versionCount: objects.length,
    indexes,
    dependencyGraph,
  }
}

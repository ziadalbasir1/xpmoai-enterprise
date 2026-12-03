import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

const root = path.resolve(process.cwd(), 'enterprise-library')
const catalogFile = path.join(root, 'manifests', 'catalog.json')
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/
const dependency = /^([a-z0-9][a-z0-9._-]+)@((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?)$/
const statuses = new Set(['draft', 'in-review', 'approved', 'rejected', 'retired'])

function resolveInsideRoot(relative) {
  const resolved = path.resolve(root, relative)
  if (!resolved.startsWith(`${root}${path.sep}`)) throw new Error(`Path escapes Enterprise Library: ${relative}`)
  return resolved
}

const catalog = JSON.parse(await readFile(catalogFile, 'utf8'))
if (catalog.schemaVersion !== '2.0.0' || !Array.isArray(catalog.objects)) {
  throw new Error('Enterprise Library catalog must use schemaVersion 2.0.0')
}

const objects = new Map()
for (const entry of catalog.objects) {
  if (!entry.id || !entry.domain || !Array.isArray(entry.versions) || entry.versions.length === 0) {
    throw new Error(`Invalid catalog entry: ${entry.id || '<missing id>'}`)
  }
  for (const version of entry.versions) {
    if (!semver.test(version.version) || !statuses.has(version.approvalStatus)) {
      throw new Error(`Invalid catalog version: ${entry.id}@${version.version}`)
    }
    const bytes = await readFile(resolveInsideRoot(version.path))
    const checksum = createHash('sha256').update(bytes).digest('hex')
    if (checksum !== version.sha256) throw new Error(`Checksum mismatch: ${entry.id}@${version.version}`)
    const object = JSON.parse(bytes.toString('utf8'))
    const reference = `${entry.id}@${version.version}`
    if (objects.has(reference)) throw new Error(`Duplicate reference: ${reference}`)
    if (object.id !== entry.id || object.domain !== entry.domain ||
        object.metadata?.version !== version.version ||
        object.metadata?.approvalStatus !== version.approvalStatus) {
      throw new Error(`Catalog/object mismatch: ${reference}`)
    }
    for (const field of ['source', 'industry', 'country', 'projectType', 'createdAt', 'createdBy']) {
      if (typeof object.metadata[field] !== 'string' || !object.metadata[field].trim()) {
        throw new Error(`Missing ${field}: ${reference}`)
      }
    }
    if (!Array.isArray(object.metadata.dependencies) ||
        object.metadata.dependencies.some(item => !dependency.test(item))) {
      throw new Error(`Dependencies must be version-pinned: ${reference}`)
    }
    if (!Array.isArray(object.metadata.approvalHistory)) throw new Error(`Missing approval history: ${reference}`)
    objects.set(reference, object)
  }
}

const visiting = new Set()
const visited = new Set()
function visit(reference, trail = []) {
  if (visiting.has(reference)) throw new Error(`Dependency cycle: ${[...trail, reference].join(' -> ')}`)
  if (visited.has(reference)) return
  const object = objects.get(reference)
  if (!object) throw new Error(`Missing dependency: ${reference}`)
  visiting.add(reference)
  for (const required of object.metadata.dependencies) visit(required, [...trail, reference])
  visiting.delete(reference)
  visited.add(reference)
}
for (const reference of objects.keys()) visit(reference)

console.log(`Enterprise Library valid: ${catalog.objects.length} objects, ${objects.size} versions`)

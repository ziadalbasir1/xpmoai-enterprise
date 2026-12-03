import { parseDependencyReference, type VersionedEnterpriseLibraryObject } from './enterpriseLibraryModel'

export interface DependencyGraph {
  nodes: string[]
  dependencies: Record<string, string[]>
  dependants: Record<string, string[]>
  topologicalOrder: string[]
}

export function buildDependencyGraph(objects: VersionedEnterpriseLibraryObject[]): DependencyGraph {
  const byReference = new Map(objects.map(object => [
    `${object.id}@${object.metadata.version}`,
    object,
  ]))
  const dependencies: Record<string, string[]> = {}
  const dependants: Record<string, string[]> = {}
  for (const reference of byReference.keys()) {
    dependencies[reference] = []
    dependants[reference] = []
  }
  for (const [reference, object] of byReference) {
    for (const dependency of object.metadata.dependencies) {
      parseDependencyReference(dependency)
      if (!byReference.has(dependency)) {
        throw new Error(`Missing Enterprise Library dependency: ${reference} -> ${dependency}`)
      }
      dependencies[reference].push(dependency)
      dependants[dependency].push(reference)
    }
  }

  const visiting = new Set<string>()
  const visited = new Set<string>()
  const order: string[] = []
  const visit = (reference: string, trail: string[]) => {
    if (visiting.has(reference)) {
      throw new Error(`Enterprise Library dependency cycle: ${[...trail, reference].join(' -> ')}`)
    }
    if (visited.has(reference)) return
    visiting.add(reference)
    for (const dependency of dependencies[reference]) visit(dependency, [...trail, reference])
    visiting.delete(reference)
    visited.add(reference)
    order.push(reference)
  }
  for (const reference of byReference.keys()) visit(reference, [])

  return {
    nodes: [...byReference.keys()].sort(),
    dependencies,
    dependants,
    topologicalOrder: order,
  }
}

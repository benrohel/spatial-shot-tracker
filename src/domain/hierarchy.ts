import type { ProductionEntity } from './entities'

// Drops every id whose ancestor is also in the list, so selecting a parent
// implies its subtree. Order and uniqueness of the surviving ids is preserved.
export function collapseToHighestAncestorIds(
  entityIds: string[],
  entities: ProductionEntity[],
): string[] {
  const parentIdById = new Map(
    entities.map((entity) => [entity.id, entity.parentId]),
  )
  const idSet = new Set(entityIds)
  const seen = new Set<string>()
  const result: string[] = []

  for (const entityId of entityIds) {
    if (seen.has(entityId)) continue
    seen.add(entityId)

    let hasSelectedAncestor = false
    const visited = new Set<string>([entityId])
    let parentId = parentIdById.get(entityId) ?? null
    while (parentId !== null && !visited.has(parentId)) {
      if (idSet.has(parentId)) {
        hasSelectedAncestor = true
        break
      }
      visited.add(parentId)
      parentId = parentIdById.get(parentId) ?? null
    }

    if (!hasSelectedAncestor) {
      result.push(entityId)
    }
  }

  return result
}

export function collectEntityAndDescendantIds(
  entityId: string,
  entities: ProductionEntity[],
): Set<string> {
  const childrenByParent = new Map<string, string[]>()
  for (const entity of entities) {
    if (entity.parentId === null) continue
    const siblings = childrenByParent.get(entity.parentId)
    if (siblings) {
      siblings.push(entity.id)
    } else {
      childrenByParent.set(entity.parentId, [entity.id])
    }
  }

  const collected = new Set<string>([entityId])
  const queue: string[] = [entityId]
  while (queue.length > 0) {
    const currentId = queue.pop()
    if (currentId === undefined) break
    const childIds = childrenByParent.get(currentId) ?? []
    for (const childId of childIds) {
      if (collected.has(childId)) continue
      collected.add(childId)
      queue.push(childId)
    }
  }
  return collected
}

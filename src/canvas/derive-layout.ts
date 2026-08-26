import type { EntityType, ProductionEntity } from '../domain/entities'
import type { CanvasItem, ProductionFrameItem } from './canvas-types'
import { isProductionFrameItem } from './canvas-types'

// Cards have a fixed footprint per type — a page reads like a wall of boards,
// and quick layout stays meaningful because every sibling is the same size.
export const shotCardSize = { width: 260, height: 236 }
export const sequenceCoverSize = { width: 380, height: 304 }

export function cardSizeFor(type: EntityType): { width: number; height: number } {
  return type === 'sequence' ? sequenceCoverSize : shotCardSize
}

const pageGridGap = 56

// The entities that live as cards on a page: sequences on the overview
// (pageId null), a sequence's shots on its page. Tasks and versions never get
// canvas items — they render inside the shot card (docs/10-sequence-pages.md).
export function pageMemberEntities(
  pageId: string | null,
  entities: ProductionEntity[],
): ProductionEntity[] {
  if (pageId === null) {
    return entities.filter((entity) => entity.type === 'sequence')
  }

  return entities.filter(
    (entity) => entity.parentId === pageId && entity.type === 'shot',
  )
}

// Lays out one page. Manual positions are sticky: a member that already has
// an item keeps it untouched, and only members missing an item are
// grid-placed — below everything that exists, so a new shot never lands on
// top of someone's arrangement.
export function deriveSequencePageLayout(
  pageId: string | null,
  entities: ProductionEntity[],
  existingItems: CanvasItem[],
): ProductionFrameItem[] {
  const members = pageMemberEntities(pageId, entities)
  const existingByEntityId = new Map<string, ProductionFrameItem>()
  for (const item of existingItems) {
    if (isProductionFrameItem(item)) {
      existingByEntityId.set(item.entityId, item)
    }
  }

  const kept: ProductionFrameItem[] = []
  const missing: ProductionEntity[] = []
  let startY = 0
  for (const member of members) {
    const item = existingByEntityId.get(member.id)
    if (item !== undefined) {
      kept.push(item)
      startY = Math.max(startY, item.y + item.height + pageGridGap)
    } else {
      missing.push(member)
    }
  }

  const columns = Math.max(1, Math.ceil(Math.sqrt(members.length)))
  const placed = missing.map((entity, index) => {
    const size = cardSizeFor(entity.type)
    const column = index % columns
    const row = Math.floor(index / columns)

    return {
      id: `canvas-${entity.id}`,
      type: 'production-frame',
      entityId: entity.id,
      x: column * (size.width + pageGridGap),
      y: startY + row * (size.height + pageGridGap),
      width: size.width,
      height: size.height,
    } satisfies ProductionFrameItem
  })

  return [...kept, ...placed]
}

// The starting item set: the overview plus every sequence page, each laid out
// from scratch. Coordinates are page-local, so pages overlap in world space
// by design — only one page renders at a time.
export function deriveInitialCanvasItems(
  entities: ProductionEntity[],
): CanvasItem[] {
  const sequenceIds = entities
    .filter((entity) => entity.type === 'sequence')
    .map((entity) => entity.id)

  return [
    ...deriveSequencePageLayout(null, entities, []),
    ...sequenceIds.flatMap((sequenceId) =>
      deriveSequencePageLayout(sequenceId, entities, []),
    ),
  ]
}

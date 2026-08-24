import { createSignal } from 'solid-js'
import type { ProductionEntity } from '../domain/entities'
import { collectEntityAndDescendantIds } from '../domain/hierarchy'
import type { Rect } from './canvas-geometry'
import {
  boundingBox,
  expandParentsToFit,
  frameChildInsets,
} from './canvas-geometry'
import type { CanvasItem } from './canvas-types'

export interface CanvasStore {
  items: () => CanvasItem[]
  moveEntitiesBy(entityIds: string[], deltaX: number, deltaY: number): void
  resizeItemBy(
    itemId: string,
    deltaWidth: number,
    deltaHeight: number,
    minWidth: number,
    minHeight: number,
  ): void
  arrangeEntities(entityIds: string[], arrange: (rects: Rect[]) => Rect[]): void
}

export interface CanvasStoreContext {
  entities: ProductionEntity[]
  parentEntityIdByEntityId: Map<string, string | null>
}

export function createCanvasStoreContext(
  entities: ProductionEntity[],
): CanvasStoreContext {
  return {
    entities,
    parentEntityIdByEntityId: new Map(
      entities.map((entity) => [entity.id, entity.parentId]),
    ),
  }
}

// Pure reducer core. The signal-backed store below is a thin wrapper, so all
// invariant logic stays testable without a reactive root.

export function applyMoveEntitiesBy(
  items: CanvasItem[],
  context: CanvasStoreContext,
  entityIds: string[],
  deltaX: number,
  deltaY: number,
): CanvasItem[] {
  const movedEntityIds = new Set<string>()
  for (const entityId of entityIds) {
    for (const id of collectEntityAndDescendantIds(
      entityId,
      context.entities,
    )) {
      movedEntityIds.add(id)
    }
  }

  const moved = items.map((item) =>
    item.entityId !== undefined && movedEntityIds.has(item.entityId)
      ? { ...item, x: item.x + deltaX, y: item.y + deltaY }
      : item,
  )

  return expandParentsToFit(moved, context.parentEntityIdByEntityId)
}

export function applyResizeItemBy(
  items: CanvasItem[],
  context: CanvasStoreContext,
  itemId: string,
  deltaWidth: number,
  deltaHeight: number,
  minWidth: number,
  minHeight: number,
): CanvasItem[] {
  const target = items.find((item) => item.id === itemId)
  if (target === undefined) {
    return items
  }

  let width = Math.max(target.width + deltaWidth, minWidth)
  let height = Math.max(target.height + deltaHeight, minHeight)

  if (target.type === 'production-frame' && target.entityId !== undefined) {
    const childEntityIds = new Set<string>()
    for (const entity of context.entities) {
      if (entity.parentId === target.entityId) {
        childEntityIds.add(entity.id)
      }
    }

    const childFrames = items.filter(
      (item) =>
        item.type === 'production-frame' &&
        item.entityId !== undefined &&
        childEntityIds.has(item.entityId),
    )
    const childBounds = boundingBox(childFrames)
    if (childBounds !== null) {
      const requiredWidth =
        childBounds.x + childBounds.width + frameChildInsets.right - target.x
      const requiredHeight =
        childBounds.y + childBounds.height + frameChildInsets.bottom - target.y
      width = Math.max(width, requiredWidth)
      height = Math.max(height, requiredHeight)
    }
  }

  const resized = items.map((item) =>
    item.id === itemId ? { ...item, width, height } : item,
  )

  return expandParentsToFit(resized, context.parentEntityIdByEntityId)
}

export function applyArrangeEntities(
  items: CanvasItem[],
  context: CanvasStoreContext,
  entityIds: string[],
  arrange: (rects: Rect[]) => Rect[],
): CanvasItem[] {
  const frames: CanvasItem[] = []
  for (const entityId of entityIds) {
    const frame = items.find(
      (item) => item.type === 'production-frame' && item.entityId === entityId,
    )
    if (frame !== undefined) {
      frames.push(frame)
    }
  }

  const rects: Rect[] = frames.map((frame) => ({
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
  }))
  const arranged = arrange(rects)
  if (arranged.length !== rects.length) {
    return items
  }

  const arrangedEntityIds = new Set<string>()
  for (const frame of frames) {
    if (frame.entityId !== undefined) {
      arrangedEntityIds.add(frame.entityId)
    }
  }

  const nextRectByEntityId = new Map<string, Rect>()
  const translationByEntityId = new Map<string, { x: number; y: number }>()
  frames.forEach((frame, index) => {
    if (frame.entityId === undefined) {
      return
    }
    const next = arranged[index]
    nextRectByEntityId.set(frame.entityId, next)

    const deltaX = next.x - frame.x
    const deltaY = next.y - frame.y
    for (const id of collectEntityAndDescendantIds(
      frame.entityId,
      context.entities,
    )) {
      // Explicitly arranged frames keep their own arranged rect.
      if (arrangedEntityIds.has(id)) {
        continue
      }
      translationByEntityId.set(id, { x: deltaX, y: deltaY })
    }
  })

  const updated = items.map((item) => {
    if (item.entityId === undefined) {
      return item
    }
    if (item.type === 'production-frame') {
      const next = nextRectByEntityId.get(item.entityId)
      if (next !== undefined) {
        return {
          ...item,
          x: next.x,
          y: next.y,
          width: next.width,
          height: next.height,
        }
      }
    }
    const translation = translationByEntityId.get(item.entityId)
    if (translation !== undefined) {
      return { ...item, x: item.x + translation.x, y: item.y + translation.y }
    }
    return item
  })

  return expandParentsToFit(updated, context.parentEntityIdByEntityId)
}

export function createCanvasStore(
  initialItems: CanvasItem[],
  entities: ProductionEntity[],
): CanvasStore {
  const context = createCanvasStoreContext(entities)
  const [items, setItems] = createSignal<CanvasItem[]>(initialItems)

  return {
    items,
    moveEntitiesBy: (entityIds, deltaX, deltaY) => {
      setItems((current) =>
        applyMoveEntitiesBy(current, context, entityIds, deltaX, deltaY),
      )
    },
    resizeItemBy: (itemId, deltaWidth, deltaHeight, minWidth, minHeight) => {
      setItems((current) =>
        applyResizeItemBy(
          current,
          context,
          itemId,
          deltaWidth,
          deltaHeight,
          minWidth,
          minHeight,
        ),
      )
    },
    arrangeEntities: (entityIds, arrange) => {
      setItems((current) =>
        applyArrangeEntities(current, context, entityIds, arrange),
      )
    },
  }
}

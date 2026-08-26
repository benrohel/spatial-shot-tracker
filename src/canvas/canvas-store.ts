import type { Rect } from './canvas-geometry'
import type { CanvasItem } from './canvas-types'
import { isProductionFrameItem } from './canvas-types'

// Pure reducer core. The signal-backed store wraps these, so all the logic
// stays testable without a reactive root.
//
// Pages made the reducers flat (docs/10-sequence-pages.md): a move is a
// translate of the selected cards plus the artifacts attached to them —
// there is no parent to grow, no descendant tree to carry. Cost is
// O(selection), not O(n) invariant maintenance.

export function applyMoveEntitiesBy(
  items: CanvasItem[],
  entityIds: string[],
  deltaX: number,
  deltaY: number,
): CanvasItem[] {
  if (deltaX === 0 && deltaY === 0) {
    return items
  }

  const movedEntityIds = new Set(entityIds)
  let changed = false
  const moved = items.map((item) => {
    if (item.entityId === undefined || !movedEntityIds.has(item.entityId)) {
      return item
    }
    changed = true
    return { ...item, x: item.x + deltaX, y: item.y + deltaY }
  })

  return changed ? moved : items
}

// Production cards have a fixed footprint per density, so resize applies to
// freeform artifacts only — a resize aimed at a card is a no-op, not a clamp.
export function applyResizeItemBy(
  items: CanvasItem[],
  itemId: string,
  deltaWidth: number,
  deltaHeight: number,
  minWidth: number,
  minHeight: number,
): CanvasItem[] {
  const target = items.find((item) => item.id === itemId)
  if (target === undefined || isProductionFrameItem(target)) {
    return items
  }

  const width = Math.max(target.width + deltaWidth, minWidth)
  const height = Math.max(target.height + deltaHeight, minHeight)

  if (width === target.width && height === target.height) {
    return items
  }

  return items.map((item) =>
    item.id === itemId ? { ...item, width, height } : item,
  )
}

export function applyArrangeEntities(
  items: CanvasItem[],
  entityIds: string[],
  arrange: (rects: Rect[]) => Rect[],
): CanvasItem[] {
  const frames: CanvasItem[] = []
  for (const entityId of entityIds) {
    const frame = items.find(
      (item) => isProductionFrameItem(item) && item.entityId === entityId,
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

  const nextRectByEntityId = new Map<string, Rect>()
  const translationByEntityId = new Map<string, { x: number; y: number }>()
  frames.forEach((frame, index) => {
    if (frame.entityId === undefined) {
      return
    }
    nextRectByEntityId.set(frame.entityId, arranged[index])
    translationByEntityId.set(frame.entityId, {
      x: arranged[index].x - frame.x,
      y: arranged[index].y - frame.y,
    })
  })

  return items.map((item) => {
    if (item.entityId === undefined) {
      return item
    }

    if (isProductionFrameItem(item)) {
      const rect = nextRectByEntityId.get(item.entityId)
      return rect === undefined ? item : { ...item, ...rect }
    }

    // Attached artifacts ride along with their entity's card.
    const translation = translationByEntityId.get(item.entityId)
    return translation === undefined
      ? item
      : { ...item, x: item.x + translation.x, y: item.y + translation.y }
  })
}

import type { CanvasItem } from './canvas-types'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type AlignMode =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'center-y'
  | 'bottom'

// The top inset is large because a frame's header and media/notes body occupy
// the top region; child frames live below it. Exported so the UI can tune it.
export const frameChildInsets = {
  top: 240,
  right: 24,
  bottom: 24,
  left: 24,
}

export function boundingBox(rects: Rect[]): Rect | null {
  if (rects.length === 0) {
    return null
  }

  let left = Number.POSITIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY

  for (const rect of rects) {
    left = Math.min(left, rect.x)
    top = Math.min(top, rect.y)
    right = Math.max(right, rect.x + rect.width)
    bottom = Math.max(bottom, rect.y + rect.height)
  }

  return { x: left, y: top, width: right - left, height: bottom - top }
}

export function alignRects<T extends Rect>(rects: T[], mode: AlignMode): T[] {
  const bounds = boundingBox(rects)
  if (bounds === null) {
    return []
  }

  return rects.map((rect) => {
    if (mode === 'left') {
      return { ...rect, x: bounds.x }
    }
    if (mode === 'center-x') {
      return { ...rect, x: bounds.x + (bounds.width - rect.width) / 2 }
    }
    if (mode === 'right') {
      return { ...rect, x: bounds.x + bounds.width - rect.width }
    }
    if (mode === 'top') {
      return { ...rect, y: bounds.y }
    }
    if (mode === 'center-y') {
      return { ...rect, y: bounds.y + (bounds.height - rect.height) / 2 }
    }
    return { ...rect, y: bounds.y + bounds.height - rect.height }
  })
}

export function distributeRects<T extends Rect>(
  rects: T[],
  axis: 'x' | 'y',
): T[] {
  const copies = rects.map((rect) => ({ ...rect }))
  if (copies.length < 3) {
    return copies
  }

  const bounds = boundingBox(copies)
  if (bounds === null) {
    return copies
  }

  const ordered = [...copies].sort((a, b) =>
    axis === 'x' ? a.x - b.x : a.y - b.y,
  )
  const totalSize = ordered.reduce(
    (sum, rect) => sum + (axis === 'x' ? rect.width : rect.height),
    0,
  )
  const span = axis === 'x' ? bounds.width : bounds.height
  const gap = (span - totalSize) / (ordered.length - 1)

  let cursor = axis === 'x' ? bounds.x : bounds.y
  for (const rect of ordered) {
    if (axis === 'x') {
      rect.x = cursor
      cursor += rect.width + gap
    } else {
      rect.y = cursor
      cursor += rect.height + gap
    }
  }

  return copies
}

export function layoutRectsInGrid<T extends Rect>(
  rects: T[],
  rows: number,
  columns: number,
  gap: number,
): T[] {
  const bounds = boundingBox(rects)
  if (bounds === null) {
    return []
  }

  // Row-major placement with the given column count fills exactly `rows`
  // rows when rows * columns >= rects.length; overflow items simply continue
  // in extra rows below the requested grid.
  void rows

  const safeColumns = Math.max(1, Math.floor(columns))
  const cellWidth = Math.max(...rects.map((rect) => rect.width))
  const cellHeight = Math.max(...rects.map((rect) => rect.height))

  const ordered = rects
    .map((rect, index) => ({ rect, index }))
    .sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)

  const placedByIndex = new Map<number, T>()
  ordered.forEach(({ rect, index }, position) => {
    const column = position % safeColumns
    const row = Math.floor(position / safeColumns)
    placedByIndex.set(index, {
      ...rect,
      x: bounds.x + column * (cellWidth + gap),
      y: bounds.y + row * (cellHeight + gap),
    })
  })

  return rects.map((rect, index) => placedByIndex.get(index) ?? { ...rect })
}

export function expandParentsToFit(
  items: CanvasItem[],
  parentEntityIdByEntityId: Map<string, string | null>,
): CanvasItem[] {
  const result = items.map((item) => ({ ...item }))

  const frameByEntityId = new Map<string, CanvasItem>()
  for (const item of result) {
    if (item.type === 'production-frame' && item.entityId !== undefined) {
      frameByEntityId.set(item.entityId, item)
    }
  }

  const childEntityIdsByParent = new Map<string, string[]>()
  for (const entityId of frameByEntityId.keys()) {
    const parentId = parentEntityIdByEntityId.get(entityId) ?? null
    if (parentId === null || !frameByEntityId.has(parentId)) {
      continue
    }
    const siblings = childEntityIdsByParent.get(parentId)
    if (siblings) {
      siblings.push(entityId)
    } else {
      childEntityIdsByParent.set(parentId, [entityId])
    }
  }

  // Cycle-safe ancestor depth: stop walking when an id repeats.
  const depthOf = (entityId: string): number => {
    let depth = 0
    const visited = new Set<string>([entityId])
    let currentId = parentEntityIdByEntityId.get(entityId) ?? null
    while (currentId !== null && !visited.has(currentId)) {
      visited.add(currentId)
      depth += 1
      currentId = parentEntityIdByEntityId.get(currentId) ?? null
    }
    return depth
  }

  // Deepest parents first so growth propagates through every ancestor level
  // in a single pass.
  const parentIds = [...childEntityIdsByParent.keys()].sort(
    (a, b) => depthOf(b) - depthOf(a),
  )

  for (const parentId of parentIds) {
    const parent = frameByEntityId.get(parentId)
    const childIds = childEntityIdsByParent.get(parentId)
    if (parent === undefined || childIds === undefined) {
      continue
    }

    const childFrames: CanvasItem[] = []
    for (const childId of childIds) {
      const child = frameByEntityId.get(childId)
      if (child !== undefined) {
        childFrames.push(child)
      }
    }

    const childBounds = boundingBox(childFrames)
    if (childBounds === null) {
      continue
    }

    const left = Math.min(parent.x, childBounds.x - frameChildInsets.left)
    const top = Math.min(parent.y, childBounds.y - frameChildInsets.top)
    const right = Math.max(
      parent.x + parent.width,
      childBounds.x + childBounds.width + frameChildInsets.right,
    )
    const bottom = Math.max(
      parent.y + parent.height,
      childBounds.y + childBounds.height + frameChildInsets.bottom,
    )

    parent.x = left
    parent.y = top
    parent.width = right - left
    parent.height = bottom - top
  }

  return result
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  )
}

export function rectContainsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

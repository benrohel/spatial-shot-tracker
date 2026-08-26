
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

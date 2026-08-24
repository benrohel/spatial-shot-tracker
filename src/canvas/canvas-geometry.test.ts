import { describe, expect, it } from 'bun:test'

import type { Rect } from './canvas-geometry'
import {
  alignRects,
  boundingBox,
  distributeRects,
  expandParentsToFit,
  frameChildInsets,
  layoutRectsInGrid,
} from './canvas-geometry'
import type { CanvasItem } from './canvas-types'

const rectA: Rect = { x: 0, y: 0, width: 100, height: 50 }
const rectB: Rect = { x: 200, y: 100, width: 60, height: 80 }
const rectC: Rect = { x: 500, y: -20, width: 40, height: 40 }

describe('boundingBox', () => {
  it('returns null for an empty selection', () => {
    expect(boundingBox([])).toBeNull()
  })

  it('returns the union of all rects', () => {
    const bounds = boundingBox([rectA, rectB, rectC])
    expect(bounds).toEqual({ x: 0, y: -20, width: 540, height: 200 })
  })
})

describe('alignRects', () => {
  const rects: Rect[] = [rectA, rectB, rectC]

  it('aligns left edges to the bounding box', () => {
    const result = alignRects(rects, 'left')
    expect(result.map((rect) => rect.x)).toEqual([0, 0, 0])
    expect(result.map((rect) => rect.y)).toEqual([0, 100, -20])
  })

  it('aligns horizontal centers', () => {
    const result = alignRects(rects, 'center-x')
    expect(result.map((rect) => rect.x)).toEqual([220, 240, 250])
  })

  it('aligns right edges', () => {
    const result = alignRects(rects, 'right')
    expect(result.map((rect) => rect.x)).toEqual([440, 480, 500])
  })

  it('aligns top edges', () => {
    const result = alignRects(rects, 'top')
    expect(result.map((rect) => rect.y)).toEqual([-20, -20, -20])
  })

  it('aligns vertical centers', () => {
    const result = alignRects(rects, 'center-y')
    expect(result.map((rect) => rect.y)).toEqual([55, 40, 60])
  })

  it('aligns bottom edges', () => {
    const result = alignRects(rects, 'bottom')
    expect(result.map((rect) => rect.y)).toEqual([130, 100, 140])
  })

  it('does not mutate the input rects', () => {
    alignRects(rects, 'left')
    expect(rectB).toEqual({ x: 200, y: 100, width: 60, height: 80 })
  })
})

describe('distributeRects', () => {
  it('produces even gaps along x', () => {
    const rects: Rect[] = [
      { x: 0, y: 0, width: 100, height: 50 },
      { x: 130, y: 0, width: 50, height: 50 },
      { x: 400, y: 0, width: 100, height: 50 },
    ]
    const result = distributeRects(rects, 'x')
    // Span 0..500, items total 250 wide, two gaps of 125 each.
    expect(result.map((rect) => rect.x)).toEqual([0, 225, 400])
  })

  it('produces even gaps along y and preserves position order', () => {
    const rects: Rect[] = [
      { x: 0, y: 300, width: 50, height: 60 },
      { x: 0, y: 0, width: 50, height: 40 },
      { x: 0, y: 120, width: 50, height: 40 },
    ]
    const result = distributeRects(rects, 'y')
    // Span 0..360, total heights 140, two gaps of 110.
    expect(result.map((rect) => rect.y)).toEqual([300, 0, 150])
  })

  it('is a no-op returning copies for fewer than 3 rects', () => {
    const rects: Rect[] = [rectA, rectB]
    const result = distributeRects(rects, 'x')
    expect(result).toEqual(rects)
    expect(result[0]).not.toBe(rects[0])
  })
})

describe('layoutRectsInGrid', () => {
  it('places rects row-major from the bounding box top-left', () => {
    const rects: Rect[] = [
      { x: 50, y: 10, width: 40, height: 30 },
      { x: 0, y: 0, width: 100, height: 50 },
      { x: 200, y: 100, width: 60, height: 20 },
      { x: 10, y: 200, width: 80, height: 40 },
    ]
    const result = layoutRectsInGrid(rects, 2, 2, 10)
    // Order by y then x: rects[1], rects[0], rects[2], rects[3].
    // Cell is 100x50, anchored at (0, 0).
    expect(result[1]).toEqual({ x: 0, y: 0, width: 100, height: 50 })
    expect(result[0]).toEqual({ x: 110, y: 0, width: 40, height: 30 })
    expect(result[2]).toEqual({ x: 0, y: 60, width: 60, height: 20 })
    expect(result[3]).toEqual({ x: 110, y: 60, width: 80, height: 40 })
  })

  it('continues overflow items in extra rows', () => {
    const rects: Rect[] = [
      { x: 0, y: 0, width: 50, height: 50 },
      { x: 60, y: 0, width: 50, height: 50 },
      { x: 120, y: 0, width: 50, height: 50 },
      { x: 180, y: 0, width: 50, height: 50 },
      { x: 240, y: 0, width: 50, height: 50 },
    ]
    const result = layoutRectsInGrid(rects, 2, 2, 10)
    // 2x2 grid requested, 5 items: third row holds the overflow item.
    expect(result[4]).toEqual({ x: 0, y: 120, width: 50, height: 50 })
  })
})

function frame(
  entityId: string,
  x: number,
  y: number,
  width: number,
  height: number,
): CanvasItem {
  return {
    id: `canvas-${entityId}`,
    type: 'production-frame',
    entityId,
    x,
    y,
    width,
    height,
  }
}

const parentByEntity = new Map<string, string | null>([
  ['project-1', null],
  ['seq-1', 'project-1'],
  ['shot-1', 'seq-1'],
])

describe('expandParentsToFit', () => {
  it('leaves already-contained children unchanged', () => {
    const items: CanvasItem[] = [
      frame('project-1', 0, 0, 2000, 2000),
      frame('seq-1', 24, 240, 1200, 1000),
      frame('shot-1', 48, 480, 360, 230),
    ]
    const result = expandParentsToFit(items, parentByEntity)
    expect(result).toEqual(items)
  })

  it('grows the parent and grandparent when a child escapes', () => {
    const items: CanvasItem[] = [
      frame('project-1', 0, 0, 800, 800),
      frame('seq-1', 24, 240, 700, 500),
      frame('shot-1', 1500, 600, 360, 230),
    ]
    const result = expandParentsToFit(items, parentByEntity)
    const seq = result.find((item) => item.entityId === 'seq-1')
    const project = result.find((item) => item.entityId === 'project-1')
    if (seq === undefined || project === undefined) {
      throw new Error('missing frames')
    }
    // Sequence grew to hold the shot plus insets.
    expect(seq.x + seq.width).toBe(1500 + 360 + frameChildInsets.right)
    expect(seq.y + seq.height).toBe(600 + 230 + frameChildInsets.bottom)
    // Project grew transitively to hold the grown sequence plus insets.
    expect(project.x + project.width).toBe(
      seq.x + seq.width + frameChildInsets.right,
    )
    expect(project.y + project.height).toBe(
      seq.y + seq.height + frameChildInsets.bottom,
    )
  })

  it('moves the parent origin when a child escapes top-left, respecting insets', () => {
    const items: CanvasItem[] = [
      frame('project-1', 0, 0, 2000, 2000),
      frame('seq-1', 500, 500, 700, 700),
      frame('shot-1', 100, 100, 360, 230),
    ]
    const result = expandParentsToFit(items, parentByEntity)
    const seq = result.find((item) => item.entityId === 'seq-1')
    if (seq === undefined) {
      throw new Error('missing frame')
    }
    expect(seq.x).toBe(100 - frameChildInsets.left)
    expect(seq.y).toBe(100 - frameChildInsets.top)
    // Right/bottom edges never shrink.
    expect(seq.x + seq.width).toBe(1200)
    expect(seq.y + seq.height).toBe(1200)
  })

  it('passes through non-frame items and survives parent cycles', () => {
    const cyclicParents = new Map<string, string | null>([
      ['shot-a', 'shot-b'],
      ['shot-b', 'shot-a'],
    ])
    const note: CanvasItem = {
      id: 'note-1',
      type: 'note',
      body: 'Check the matte edge',
      color: 'yellow',
      x: 10,
      y: 10,
      width: 100,
      height: 100,
    }
    const items: CanvasItem[] = [
      note,
      frame('shot-a', 0, 0, 360, 230),
      frame('shot-b', 1000, 0, 360, 230),
    ]
    const result = expandParentsToFit(items, cyclicParents)
    expect(result[0]).toEqual(note)
    expect(result).toHaveLength(3)
  })
})

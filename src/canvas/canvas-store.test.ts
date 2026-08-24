import { describe, expect, it } from 'bun:test'

import type { ProductionEntity } from '../domain/entities'
import { frameChildInsets } from './canvas-geometry'
import type { CanvasItem } from './canvas-types'
import { createCanvasStore } from './canvas-store'
import { deriveNestedCanvasLayout } from './derive-layout'

const entities: ProductionEntity[] = [
  {
    id: 'project-1',
    type: 'project',
    name: 'Project',
    parentId: null,
    status: 'in-progress',
  },
  {
    id: 'seq-1',
    type: 'sequence',
    name: 'SEQ 1',
    parentId: 'project-1',
    status: 'in-progress',
  },
  {
    id: 'shot-1',
    type: 'shot',
    name: 'Shot 1',
    parentId: 'seq-1',
    status: 'in-progress',
  },
  {
    id: 'shot-2',
    type: 'shot',
    name: 'Shot 2',
    parentId: 'seq-1',
    status: 'review',
  },
  {
    id: 'task-1',
    type: 'task',
    name: 'Layout',
    parentId: 'shot-1',
    status: 'in-progress',
  },
]

function createStore() {
  return createCanvasStore(deriveNestedCanvasLayout(entities), entities)
}

function itemFor(items: CanvasItem[], entityId: string): CanvasItem {
  const item = items.find((candidate) => candidate.entityId === entityId)
  if (item === undefined) {
    throw new Error(`missing canvas item for ${entityId}`)
  }
  return item
}

describe('createCanvasStore', () => {
  it('grows the parent (and ancestors) when a child moves past the edge', () => {
    const store = createStore()
    store.moveEntitiesBy(['shot-2'], 5000, 3000)

    const items = store.items()
    const shot = itemFor(items, 'shot-2')
    const seq = itemFor(items, 'seq-1')
    const project = itemFor(items, 'project-1')

    expect(seq.x + seq.width).toBeGreaterThanOrEqual(
      shot.x + shot.width + frameChildInsets.right,
    )
    expect(seq.y + seq.height).toBeGreaterThanOrEqual(
      shot.y + shot.height + frameChildInsets.bottom,
    )
    expect(project.x + project.width).toBeGreaterThanOrEqual(
      seq.x + seq.width + frameChildInsets.right,
    )
    expect(project.y + project.height).toBeGreaterThanOrEqual(
      seq.y + seq.height + frameChildInsets.bottom,
    )
  })

  it('translates all descendants when a parent moves', () => {
    const store = createStore()
    const before = store.items()
    const positionsBefore = new Map(
      ['seq-1', 'shot-1', 'shot-2', 'task-1'].map((entityId) => {
        const item = itemFor(before, entityId)
        return [entityId, { x: item.x, y: item.y }] as const
      }),
    )

    store.moveEntitiesBy(['seq-1'], 120, 80)

    const after = store.items()
    for (const [entityId, position] of positionsBefore) {
      const item = itemFor(after, entityId)
      expect(item.x).toBe(position.x + 120)
      expect(item.y).toBe(position.y + 80)
    }
  })

  it('moves a frame only once when both ancestor and descendant are passed', () => {
    const store = createStore()
    const before = itemFor(store.items(), 'shot-1')

    store.moveEntitiesBy(['seq-1', 'shot-1'], 50, 0)

    const after = itemFor(store.items(), 'shot-1')
    expect(after.x).toBe(before.x + 50)
  })

  it('clamps a parent resize so children plus insets still fit', () => {
    const store = createStore()
    const seqBefore = itemFor(store.items(), 'seq-1')

    store.resizeItemBy(seqBefore.id, -100000, -100000, 100, 100)

    const items = store.items()
    const seq = itemFor(items, 'seq-1')
    const shot1 = itemFor(items, 'shot-1')
    const shot2 = itemFor(items, 'shot-2')
    const childrenRight = Math.max(shot1.x + shot1.width, shot2.x + shot2.width)
    const childrenBottom = Math.max(
      shot1.y + shot1.height,
      shot2.y + shot2.height,
    )

    expect(seq.x + seq.width).toBeGreaterThanOrEqual(
      childrenRight + frameChildInsets.right,
    )
    expect(seq.y + seq.height).toBeGreaterThanOrEqual(
      childrenBottom + frameChildInsets.bottom,
    )
  })

  it('respects the minimum size when resizing a frame without children', () => {
    const store = createStore()
    const taskBefore = itemFor(store.items(), 'task-1')

    store.resizeItemBy(taskBefore.id, -100000, -100000, 120, 90)

    const task = itemFor(store.items(), 'task-1')
    expect(task.width).toBe(120)
    expect(task.height).toBe(90)
  })

  it('translates descendants along with their arranged roots', () => {
    const store = createStore()
    const before = store.items()
    const shot1Before = itemFor(before, 'shot-1')
    const taskBefore = itemFor(before, 'task-1')

    store.arrangeEntities(['shot-1', 'shot-2'], (rects) =>
      rects.map((rect, index) =>
        index === 0 ? { ...rect, x: rect.x + 500, y: rect.y + 200 } : rect,
      ),
    )

    const after = store.items()
    const shot1 = itemFor(after, 'shot-1')
    const task = itemFor(after, 'task-1')

    expect(shot1.x).toBe(shot1Before.x + 500)
    expect(shot1.y).toBe(shot1Before.y + 200)
    expect(task.x).toBe(taskBefore.x + 500)
    expect(task.y).toBe(taskBefore.y + 200)
  })

  it('applies arranged sizes back to the frames', () => {
    const store = createStore()
    const shot2Before = itemFor(store.items(), 'shot-2')

    store.arrangeEntities(['shot-2'], (rects) =>
      rects.map((rect) => ({ ...rect, width: rect.width + 40 })),
    )

    const shot2 = itemFor(store.items(), 'shot-2')
    expect(shot2.width).toBe(shot2Before.width + 40)
  })
})

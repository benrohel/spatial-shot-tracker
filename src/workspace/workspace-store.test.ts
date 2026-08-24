import { describe, expect, it } from 'bun:test'

import { frameChildInsets } from '../canvas/canvas-geometry'
import type { CanvasItem, NoteItem } from '../canvas/canvas-types'
import { deriveNestedCanvasLayout } from '../canvas/derive-layout'
import type { ProductionEntity } from '../domain/entities'
import { createEntityId, createWorkspaceStore } from './workspace-store'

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
  return createWorkspaceStore(entities, deriveNestedCanvasLayout(entities))
}

function itemFor(items: CanvasItem[], entityId: string): CanvasItem {
  const item = items.find((candidate) => candidate.entityId === entityId)
  if (item === undefined) {
    throw new Error(`missing canvas item for ${entityId}`)
  }
  return item
}

describe('workspace store', () => {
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

// Freeform artifacts share the store with production frames. They must ride
// along when the entity they are attached to moves, and be left alone
// otherwise — the reducers only ever reason about rects and entity ids.
describe('non-frame canvas items', () => {
  function note(overrides: Partial<NoteItem> = {}): NoteItem {
    return {
      id: 'note-1',
      type: 'note',
      body: 'Check the matte edge',
      color: 'yellow',
      x: 40,
      y: 60,
      width: 180,
      height: 120,
      ...overrides,
    }
  }

  function createStoreWith(extra: CanvasItem): ReturnType<typeof createStore> {
    return createWorkspaceStore(entities, [
      ...deriveNestedCanvasLayout(entities),
      extra,
    ])
  }

  function noteFrom(items: CanvasItem[]): NoteItem {
    const found = items.find((item) => item.id === 'note-1')
    if (found === undefined || found.type !== 'note') {
      throw new Error('missing note item')
    }
    return found
  }

  it('round-trips a loose note through a move of other entities', () => {
    const loose = note()
    const store = createStoreWith(loose)

    store.moveEntitiesBy(['shot-1'], 120, 80)

    expect(noteFrom(store.items())).toEqual(loose)
  })

  it('carries a note attached to a moved entity', () => {
    const store = createStoreWith(note({ entityId: 'shot-1' }))
    const before = noteFrom(store.items())

    store.moveEntitiesBy(['shot-1'], 120, 80)

    const after = noteFrom(store.items())
    expect(after.x).toBe(before.x + 120)
    expect(after.y).toBe(before.y + 80)
    expect(after.body).toBe(before.body)
    expect(after.color).toBe(before.color)
  })

  it('leaves a loose note untouched when a frame resizes', () => {
    const loose = note()
    const store = createStoreWith(loose)
    const shot = itemFor(store.items(), 'shot-1')

    store.resizeItemBy(shot.id, 60, 40, 100, 100)

    expect(noteFrom(store.items())).toEqual(loose)
  })

  it('leaves a loose note untouched when siblings are arranged', () => {
    const loose = note()
    const store = createStoreWith(loose)

    store.arrangeEntities(['shot-1', 'shot-2'], (rects) =>
      rects.map((rect, index) => ({ ...rect, x: index * 900 })),
    )

    expect(noteFrom(store.items())).toEqual(loose)
  })
})

// History is what makes creation and every future mutation safe to try. It has
// to hold at the store level, not only in the stack's own unit tests.
describe('workspace history', () => {
  it('restores the exact prior layout on undo', () => {
    const store = createStore()
    const before = store.items()

    store.moveEntitiesBy(['shot-1'], 500, 200)
    expect(store.items()).not.toEqual(before)

    store.undo()
    expect(store.items()).toEqual(before)
  })

  it('keeps one entry for a whole drag', () => {
    const store = createStore()
    const before = store.items()

    // 60 pointer moves, as one gesture.
    for (let step = 0; step < 60; step += 1) {
      store.moveEntitiesBy(['shot-1'], 3, 1, 'drag-1')
    }

    const shot = itemFor(store.items(), 'shot-1')
    expect(shot.x).toBe(itemFor(before, 'shot-1').x + 180)

    store.undo()
    expect(store.items()).toEqual(before)
    expect(store.canUndo()).toBe(false)
  })

  it('separates a resize gesture from the drag before it', () => {
    const store = createStore()
    const start = store.items()
    const shotId = itemFor(start, 'shot-1').id

    store.moveEntitiesBy(['shot-1'], 40, 0, 'drag-1')
    const afterDrag = store.items()
    store.resizeItemBy(shotId, 60, 40, 100, 100, 'resize-1')
    store.resizeItemBy(shotId, 60, 40, 100, 100, 'resize-1')

    store.undo()
    expect(store.items()).toEqual(afterDrag)

    store.undo()
    expect(store.items()).toEqual(start)
  })

  it('redoes an undone move', () => {
    const store = createStore()
    store.moveEntitiesBy(['shot-1'], 120, 0)
    const moved = store.items()

    store.undo()
    store.redo()

    expect(store.items()).toEqual(moved)
    expect(store.canRedo()).toBe(false)
  })

  it('does not record a move of zero', () => {
    const store = createStore()
    store.moveEntitiesBy(['shot-1'], 0, 0)
    expect(store.canUndo()).toBe(false)
  })

  it('undoes an arrange in one step', () => {
    const store = createStore()
    const before = store.items()

    store.arrangeEntities(['shot-1', 'shot-2'], (rects) =>
      rects.map((rect, index) => ({ ...rect, x: index * 900 })),
    )
    store.undo()

    expect(store.items()).toEqual(before)
  })
})

// Creating an entity writes to both halves of the workspace. The point of the
// shared history is that it comes back out as one act.
describe('creating entities', () => {
  function createRequest(
    overrides: Partial<Parameters<ReturnType<typeof createStore>['createEntity']>[0]> = {},
  ) {
    return {
      entityId: 'shot-new',
      itemId: 'canvas-shot-new',
      type: 'shot' as const,
      name: 'SH010_0030',
      parentId: 'seq-1',
      rect: { x: 200, y: 200, width: 360, height: 230 },
      ...overrides,
    }
  }

  it('adds the entity and its frame together', () => {
    const store = createStore()

    store.createEntity(createRequest())

    const entity = store.entities().find((candidate) => candidate.id === 'shot-new')
    expect(entity?.type).toBe('shot')
    expect(entity?.parentId).toBe('seq-1')
    expect(entity?.status).toBe('not-started')
    expect(itemFor(store.items(), 'shot-new').width).toBe(360)
  })

  it('grows the parent to contain the new frame', () => {
    const store = createStore()
    const sequenceBefore = itemFor(store.items(), 'seq-1')

    store.createEntity(
      createRequest({
        rect: {
          x: sequenceBefore.x + sequenceBefore.width + 400,
          y: sequenceBefore.y,
          width: 360,
          height: 230,
        },
      }),
    )

    const sequenceAfter = itemFor(store.items(), 'seq-1')
    expect(sequenceAfter.width).toBeGreaterThan(sequenceBefore.width)
  })

  it('undoes both writes as one entry', () => {
    const store = createStore()
    const entitiesBefore = store.entities()
    const itemsBefore = store.items()

    store.createEntity(createRequest())
    store.undo()

    expect(store.entities()).toEqual(entitiesBefore)
    expect(store.items()).toEqual(itemsBefore)
    expect(store.canUndo()).toBe(false)
  })

  it('redoes with the same ids, so a rename after redo still lands', () => {
    const store = createStore()

    store.createEntity(createRequest())
    store.undo()
    store.redo()

    expect(
      store.entities().some((candidate) => candidate.id === 'shot-new'),
    ).toBe(true)
  })

  it('refuses a duplicate id instead of forking history', () => {
    const store = createStore()

    store.createEntity(createRequest())
    store.createEntity(createRequest())

    expect(
      store.entities().filter((candidate) => candidate.id === 'shot-new'),
    ).toHaveLength(1)
  })

  it('hands out unique ids', () => {
    expect(createEntityId('shot')).not.toBe(createEntityId('shot'))
    expect(createEntityId('shot').startsWith('shot-')).toBe(true)
  })
})

describe('renaming', () => {
  it('renames and undoes back to the previous name', () => {
    const store = createStore()
    const before = store.entities().find((entity) => entity.id === 'shot-1')?.name

    store.renameEntity('shot-1', 'SH010_9999')
    expect(
      store.entities().find((entity) => entity.id === 'shot-1')?.name,
    ).toBe('SH010_9999')

    store.undo()
    expect(
      store.entities().find((entity) => entity.id === 'shot-1')?.name,
    ).toBe(before)
  })

  it('does not record a rename to the same name', () => {
    const store = createStore()
    const current = store.entities().find((entity) => entity.id === 'shot-1')

    store.renameEntity('shot-1', current?.name ?? '')

    expect(store.canUndo()).toBe(false)
  })
})

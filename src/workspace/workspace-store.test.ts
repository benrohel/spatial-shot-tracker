import { describe, expect, it } from 'bun:test'

import type { CanvasItem, NoteItem } from '../canvas/canvas-types'
import {
  deriveInitialCanvasItems,
  shotCardSize,
} from '../canvas/derive-layout'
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
    id: 'seq-2',
    type: 'sequence',
    name: 'SEQ 2',
    parentId: 'project-1',
    status: 'not-started',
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
  return createWorkspaceStore(entities, deriveInitialCanvasItems(entities))
}

function itemFor(items: CanvasItem[], entityId: string): CanvasItem {
  const item = items.find((candidate) => candidate.entityId === entityId)
  if (item === undefined) {
    throw new Error(`missing canvas item for ${entityId}`)
  }
  return item
}

describe('workspace store', () => {
  it('translates only the moved cards — no parent grows, no sibling moves', () => {
    const store = createStore()
    const before = store.items()
    const shot2Before = itemFor(before, 'shot-2')

    store.moveEntitiesBy(['shot-2'], 5000, 3000)

    const after = store.items()
    const shot2 = itemFor(after, 'shot-2')
    expect(shot2.x).toBe(shot2Before.x + 5000)
    expect(shot2.y).toBe(shot2Before.y + 3000)

    for (const entityId of ['shot-1', 'seq-1', 'seq-2']) {
      expect(itemFor(after, entityId)).toEqual(itemFor(before, entityId))
    }
  })

  it('keeps items on other pages untouched by a move', () => {
    const store = createStore()
    const seq2Before = itemFor(store.items(), 'seq-2')

    store.moveEntitiesBy(['shot-1', 'shot-2'], 240, -60)

    expect(itemFor(store.items(), 'seq-2')).toEqual(seq2Before)
  })

  it('refuses to resize a production card — footprints are fixed', () => {
    const store = createStore()
    const before = itemFor(store.items(), 'shot-1')

    store.resizeItemBy(before.id, 500, 500, 100, 100)

    expect(itemFor(store.items(), 'shot-1')).toEqual(before)
    expect(store.canUndo()).toBe(false)
  })

  it('applies arranged positions back to the cards', () => {
    const store = createStore()
    const shot1Before = itemFor(store.items(), 'shot-1')

    store.arrangeEntities(['shot-1', 'shot-2'], (rects) =>
      rects.map((rect, index) =>
        index === 0 ? { ...rect, x: rect.x + 500, y: rect.y + 200 } : rect,
      ),
    )

    const shot1 = itemFor(store.items(), 'shot-1')
    expect(shot1.x).toBe(shot1Before.x + 500)
    expect(shot1.y).toBe(shot1Before.y + 200)
  })
})

// Freeform artifacts share the store with production cards. They must ride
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
      pageId: 'seq-1',
      ...overrides,
    }
  }

  function createStoreWith(extra: CanvasItem): ReturnType<typeof createStore> {
    return createWorkspaceStore(entities, [
      ...deriveInitialCanvasItems(entities),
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

  it('resizes an artifact and respects the minimum size', () => {
    const store = createStoreWith(note())

    store.resizeItemBy('note-1', -100000, -100000, 100, 90)

    const resized = noteFrom(store.items())
    expect(resized.width).toBe(100)
    expect(resized.height).toBe(90)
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
      rect: { x: 200, y: 200, width: shotCardSize.width, height: shotCardSize.height },
      ...overrides,
    }
  }

  it('adds the entity and its card together', () => {
    const store = createStore()

    store.createEntity(createRequest())

    const entity = store.entities().find((candidate) => candidate.id === 'shot-new')
    expect(entity?.type).toBe('shot')
    expect(entity?.parentId).toBe('seq-1')
    expect(entity?.status).toBe('not-started')
    expect(itemFor(store.items(), 'shot-new').width).toBe(shotCardSize.width)
  })

  it('creates tasks and versions with no canvas item at all', () => {
    const store = createStore()
    const itemsBefore = store.items()

    store.createEntity(
      createRequest({
        entityId: 'task-new',
        itemId: 'canvas-task-new',
        type: 'task',
        name: 'Comp',
        parentId: 'shot-1',
      }),
    )

    expect(
      store.entities().some((candidate) => candidate.id === 'task-new'),
    ).toBe(true)
    expect(store.items()).toEqual(itemsBefore)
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

// Moving a shot between sequences is production data changing — one command,
// one undo entry, and the card lands on the destination page.
describe('reparenting', () => {
  it('rewrites the parent and re-places the card among the destination shots', () => {
    const store = createStore()

    store.reparentEntity('shot-1', 'seq-2')

    const entity = store.entities().find((candidate) => candidate.id === 'shot-1')
    expect(entity?.parentId).toBe('seq-2')
    // The card still exists, exactly once.
    const cards = store
      .items()
      .filter((item) => item.entityId === 'shot-1')
    expect(cards).toHaveLength(1)
  })

  it('undoes the move as one act', () => {
    const store = createStore()
    const entitiesBefore = store.entities()
    const itemsBefore = store.items()

    store.reparentEntity('shot-1', 'seq-2')
    store.undo()

    expect(store.entities()).toEqual(entitiesBefore)
    expect(store.items()).toEqual(itemsBefore)
  })

  it('refuses a reparent to the same sequence or to a non-sequence', () => {
    const store = createStore()

    store.reparentEntity('shot-1', 'seq-1')
    store.reparentEntity('shot-1', 'shot-2')

    expect(store.canUndo()).toBe(false)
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

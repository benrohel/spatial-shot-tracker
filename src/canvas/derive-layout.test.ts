import { describe, expect, it } from 'bun:test'

import { mockProductionEntities } from '../data/mockProduction'
import type { ProductionEntity } from '../domain/entities'
import type { CanvasItem } from '../canvas/canvas-types'
import {
  deriveInitialCanvasItems,
  deriveSequencePageLayout,
  pageMemberEntities,
  sequenceCoverSize,
  shotCardSize,
} from './derive-layout'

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
  {
    id: 'version-1',
    type: 'version',
    name: 'layout_v001',
    parentId: 'task-1',
    status: 'review',
  },
]

function overlaps(a: CanvasItem, b: CanvasItem): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

describe('pageMemberEntities', () => {
  it('puts sequences on the overview', () => {
    const members = pageMemberEntities(null, entities)
    expect(members.map((entity) => entity.id)).toEqual(['seq-1', 'seq-2'])
  })

  it('puts a sequence’s shots on its page', () => {
    const members = pageMemberEntities('seq-1', entities)
    expect(members.map((entity) => entity.id)).toEqual(['shot-1', 'shot-2'])
  })

  it('never includes tasks or versions', () => {
    for (const pageId of [null, 'seq-1', 'shot-1', 'task-1']) {
      const members = pageMemberEntities(pageId, entities)
      expect(
        members.every(
          (entity) => entity.type === 'shot' || entity.type === 'sequence',
        ),
      ).toBe(true)
    }
  })
})

describe('deriveSequencePageLayout', () => {
  it('creates one card per member with the canvas-<entityId> convention', () => {
    const items = deriveSequencePageLayout('seq-1', entities, [])
    expect(items).toHaveLength(2)
    for (const item of items) {
      expect(item.type).toBe('production-frame')
      expect(item.id).toBe(`canvas-${item.entityId}`)
    }
  })

  it('gives cards their fixed footprint by type', () => {
    const shots = deriveSequencePageLayout('seq-1', entities, [])
    expect(shots[0].width).toBe(shotCardSize.width)
    expect(shots[0].height).toBe(shotCardSize.height)

    const covers = deriveSequencePageLayout(null, entities, [])
    expect(covers[0].width).toBe(sequenceCoverSize.width)
    expect(covers[0].height).toBe(sequenceCoverSize.height)
  })

  it('places fresh cards without overlap', () => {
    const items = deriveSequencePageLayout('seq-1', entities, [])
    expect(overlaps(items[0], items[1])).toBe(false)
  })

  it('keeps a manual position exactly and places only the missing card', () => {
    const moved = {
      id: 'canvas-shot-1',
      type: 'production-frame' as const,
      entityId: 'shot-1',
      x: 913,
      y: -204,
      width: shotCardSize.width,
      height: shotCardSize.height,
    }

    const items = deriveSequencePageLayout('seq-1', entities, [moved])
    const kept = items.find((item) => item.entityId === 'shot-1')
    const placed = items.find((item) => item.entityId === 'shot-2')

    expect(kept).toEqual(moved)
    expect(placed).toBeDefined()
    if (placed !== undefined) {
      expect(overlaps(moved, placed)).toBe(false)
    }
  })
})

describe('deriveInitialCanvasItems', () => {
  it('covers the overview and every sequence page, nothing deeper', () => {
    const items = deriveInitialCanvasItems(entities)
    const entityIds = items.map((item) => item.entityId)

    expect(new Set(entityIds)).toEqual(
      new Set(['seq-1', 'seq-2', 'shot-1', 'shot-2']),
    )
  })

  it('handles the full mock production', () => {
    const items = deriveInitialCanvasItems(mockProductionEntities)
    const shotAndSequenceCount = mockProductionEntities.filter(
      (entity) => entity.type === 'shot' || entity.type === 'sequence',
    ).length

    expect(items).toHaveLength(shotAndSequenceCount)
  })
})

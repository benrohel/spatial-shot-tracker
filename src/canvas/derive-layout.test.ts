import { describe, expect, it } from 'bun:test'

import { mockProductionEntities } from '../data/mockProduction'
import type { ProductionEntity } from '../domain/entities'
import { frameChildInsets } from './canvas-geometry'
import type { CanvasItem } from './canvas-types'
import { baseFrameSizes, deriveNestedCanvasLayout } from './derive-layout'

const entities: ProductionEntity[] = [
  {
    id: 'project-1',
    type: 'project',
    name: 'Project',
    parentId: null,
    status: 'in-progress',
  },
  {
    id: 'project-2',
    type: 'project',
    name: 'Side Project',
    parentId: null,
    status: 'not-started',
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
    id: 'shot-3',
    type: 'shot',
    name: 'Shot 3',
    parentId: 'seq-1',
    status: 'blocked',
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

function expectContainment(
  items: CanvasItem[],
  source: ProductionEntity[],
): void {
  const frameByEntityId = new Map<string, CanvasItem>()
  for (const item of items) {
    if (item.entityId !== undefined) {
      frameByEntityId.set(item.entityId, item)
    }
  }

  for (const entity of source) {
    if (entity.parentId === null) {
      continue
    }
    const child = frameByEntityId.get(entity.id)
    const parent = frameByEntityId.get(entity.parentId)
    if (child === undefined || parent === undefined) {
      continue
    }
    expect(child.x).toBeGreaterThanOrEqual(parent.x + frameChildInsets.left)
    expect(child.y).toBeGreaterThanOrEqual(parent.y + frameChildInsets.top)
    expect(child.x + child.width).toBeLessThanOrEqual(
      parent.x + parent.width - frameChildInsets.right,
    )
    expect(child.y + child.height).toBeLessThanOrEqual(
      parent.y + parent.height - frameChildInsets.bottom,
    )
  }
}

describe('deriveNestedCanvasLayout', () => {
  it('creates exactly one frame per production entity', () => {
    const items = deriveNestedCanvasLayout(entities)
    expect(items).toHaveLength(entities.length)
    const entityIds = items.map((item) => item.entityId)
    expect(new Set(entityIds).size).toBe(entities.length)
  })

  it('follows the canvas-<entityId> id convention', () => {
    const items = deriveNestedCanvasLayout(entities)
    for (const item of items) {
      expect(item.type).toBe('production-frame')
      expect(item.id).toBe(`canvas-${item.entityId}`)
    }
  })

  it('satisfies containment with insets for every parent/child pair', () => {
    expectContainment(deriveNestedCanvasLayout(entities), entities)
  })

  it('satisfies containment for the full mock production', () => {
    expectContainment(
      deriveNestedCanvasLayout(mockProductionEntities),
      mockProductionEntities,
    )
  })

  it('gives leaf frames their base size by type', () => {
    const items = deriveNestedCanvasLayout(entities)
    const version = items.find((item) => item.entityId === 'version-1')
    expect(version?.width).toBe(baseFrameSizes.version.width)
    expect(version?.height).toBe(baseFrameSizes.version.height)
    const leafProject = items.find((item) => item.entityId === 'project-2')
    expect(leafProject?.width).toBe(baseFrameSizes.project.width)
    expect(leafProject?.height).toBe(baseFrameSizes.project.height)
  })

  it('places root projects side by side without overlap', () => {
    const items = deriveNestedCanvasLayout(entities)
    const first = items.find((item) => item.entityId === 'project-1')
    const second = items.find((item) => item.entityId === 'project-2')
    if (first === undefined || second === undefined) {
      throw new Error('missing project frames')
    }
    expect(second.x).toBeGreaterThanOrEqual(first.x + first.width)
  })
})

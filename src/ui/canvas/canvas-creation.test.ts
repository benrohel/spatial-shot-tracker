import { describe, expect, it } from 'bun:test'

import { frameChildInsets } from '../../canvas/canvas-geometry'
import type { ProductionFrameItem } from '../../canvas/canvas-types'
import type { EntityType, ProductionEntity } from '../../domain/entities'
import { creationRectFor, creationTargetAt } from './canvas-creation'
import type { ProductionFrame } from './frame-types'

function frame(
  id: string,
  type: EntityType,
  rect: { x: number; y: number; width: number; height: number },
): ProductionFrame {
  const entity: ProductionEntity = {
    id,
    type,
    name: id,
    parentId: null,
    status: 'not-started',
  }
  const item: ProductionFrameItem = {
    id: `canvas-${id}`,
    type: 'production-frame',
    entityId: id,
    ...rect,
  }
  return { item, entity, childCount: 0, latestMedia: null, notes: [] }
}

// A project containing a sequence containing a shot, each nested inside the last.
const project = frame('project-1', 'project', {
  x: 0,
  y: 0,
  width: 2000,
  height: 1400,
})
const sequence = frame('seq-1', 'sequence', {
  x: 100,
  y: 100,
  width: 1200,
  height: 900,
})
const shot = frame('shot-1', 'shot', { x: 200, y: 300, width: 360, height: 230 })
const version = frame('version-1', 'version', {
  x: 1500,
  y: 1100,
  width: 280,
  height: 180,
})

const frames = [project, sequence, shot, version]
const allVisible = new Set(frames.map((candidate) => candidate.item.id))

describe('creationTargetAt', () => {
  it('offers a project on bare canvas', () => {
    const target = creationTargetAt({ x: 5000, y: 5000 }, frames, allVisible)
    expect(target.parent).toBeNull()
    expect(target.type).toBe('project')
  })

  it('offers the child type of the deepest frame under the pointer', () => {
    // This point is inside the project, the sequence and the shot.
    const target = creationTargetAt({ x: 300, y: 400 }, frames, allVisible)
    expect(target.parent?.entity.id).toBe('shot-1')
    expect(target.type).toBe('task')
  })

  it('offers a shot when only the sequence is under the pointer', () => {
    const target = creationTargetAt({ x: 900, y: 400 }, frames, allVisible)
    expect(target.parent?.entity.id).toBe('seq-1')
    expect(target.type).toBe('shot')
  })

  it('refuses when the deepest frame accepts no children', () => {
    const target = creationTargetAt({ x: 1600, y: 1150 }, frames, allVisible)
    expect(target.parent?.entity.id).toBe('version-1')
    expect(target.type).toBeNull()
  })

  it('ignores frames hidden by the current zoom', () => {
    // With the shot not revealed, the sequence is the deepest thing there.
    const visible = new Set([project.item.id, sequence.item.id])
    const target = creationTargetAt({ x: 300, y: 400 }, frames, visible)
    expect(target.parent?.entity.id).toBe('seq-1')
    expect(target.type).toBe('shot')
  })
})

describe('creationRectFor', () => {
  it('centres a default-sized frame on the click', () => {
    const rect = creationRectFor('shot', null, { x: 1000, y: 1000 }, null)
    expect(rect.x).toBe(1000 - rect.width / 2)
    expect(rect.y).toBe(1000 - rect.height / 2)
  })

  it('keeps a new frame clear of the parent header inset', () => {
    const parentRect = { x: 100, y: 100, width: 1200, height: 900 }
    const rect = creationRectFor('shot', parentRect, { x: 110, y: 110 }, null)

    expect(rect.x).toBe(parentRect.x + frameChildInsets.left)
    expect(rect.y).toBe(parentRect.y + frameChildInsets.top)
  })

  it('uses a drawn rect but floors it at the tier minimum', () => {
    const drawn = { x: 400, y: 400, width: 40, height: 20 }
    const rect = creationRectFor('shot', null, { x: 400, y: 400 }, drawn)

    expect(rect.x).toBe(400)
    expect(rect.width).toBeGreaterThanOrEqual(360)
    expect(rect.height).toBeGreaterThanOrEqual(230)
  })

  it('keeps a large drawn rect as drawn', () => {
    const drawn = { x: 400, y: 400, width: 900, height: 600 }
    const rect = creationRectFor('sequence', null, { x: 400, y: 400 }, drawn)
    expect(rect.width).toBe(900)
    expect(rect.height).toBe(600)
  })
})

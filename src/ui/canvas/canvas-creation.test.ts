import { describe, expect, it } from 'bun:test'

import { sequenceCoverSize, shotCardSize } from '../../canvas/derive-layout'
import type { ProductionEntity } from '../../domain/entities'
import {
  creationParentIdFor,
  creationRectFor,
  creationTypeFor,
} from './canvas-creation'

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
]

describe('creationTypeFor', () => {
  it('creates sequences on the overview', () => {
    expect(creationTypeFor(null)).toBe('sequence')
  })

  it('creates shots on a sequence page', () => {
    expect(creationTypeFor('seq-1')).toBe('shot')
  })
})

describe('creationParentIdFor', () => {
  it('parents a shot to the active page', () => {
    expect(creationParentIdFor('seq-1', entities)).toBe('seq-1')
  })

  it('parents a sequence to the project', () => {
    expect(creationParentIdFor(null, entities)).toBe('project-1')
  })

  it('returns null when there is no project to attach to', () => {
    expect(creationParentIdFor(null, [])).toBeNull()
  })
})

describe('creationRectFor', () => {
  it('centres a fixed-size shot card on the pointer', () => {
    const rect = creationRectFor('shot', { x: 1000, y: 800 })
    expect(rect.width).toBe(shotCardSize.width)
    expect(rect.height).toBe(shotCardSize.height)
    expect(rect.x).toBe(1000 - shotCardSize.width / 2)
    expect(rect.y).toBe(800 - shotCardSize.height / 2)
  })

  it('uses the cover footprint for sequences', () => {
    const rect = creationRectFor('sequence', { x: 0, y: 0 })
    expect(rect.width).toBe(sequenceCoverSize.width)
    expect(rect.height).toBe(sequenceCoverSize.height)
  })
})

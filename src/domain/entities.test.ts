import { describe, expect, it } from 'bun:test'

import type { EntityType } from './entities'
import {
  canContain,
  childEntityTypeFor,
  productionLadder,
  rootEntityType,
} from './entities'

const everyType: EntityType[] = [
  'project',
  'sequence',
  'shot',
  'task',
  'version',
  'asset',
  'review',
]

describe('childEntityTypeFor', () => {
  it('walks the ladder and stops at the bottom', () => {
    expect(childEntityTypeFor('project')).toBe('sequence')
    expect(childEntityTypeFor('sequence')).toBe('shot')
    expect(childEntityTypeFor('shot')).toBe('task')
    expect(childEntityTypeFor('task')).toBe('version')
    expect(childEntityTypeFor('version')).toBeNull()
  })

  it('has no child for types outside the ladder', () => {
    expect(childEntityTypeFor('asset')).toBeNull()
    expect(childEntityTypeFor('review')).toBeNull()
  })
})

describe('canContain', () => {
  it('accepts only a project on empty canvas', () => {
    for (const type of everyType) {
      expect(canContain(null, type)).toBe(type === rootEntityType)
    }
  })

  // The whole legality matrix: exactly one pairing per parent is legal, and it
  // is always the next rung down.
  it('accepts exactly the next rung, for every pairing', () => {
    for (const parent of everyType) {
      for (const child of everyType) {
        expect(canContain(parent, child)).toBe(
          childEntityTypeFor(parent) === child,
        )
      }
    }
  })

  it('refuses a frame inside itself, and any skipped rung', () => {
    expect(canContain('sequence', 'sequence')).toBe(false)
    expect(canContain('project', 'shot')).toBe(false)
    expect(canContain('shot', 'sequence')).toBe(false)
    expect(canContain('version', 'version')).toBe(false)
  })

  it('keeps the ladder and the root type in step', () => {
    expect(productionLadder[0]).toBe(rootEntityType)
  })
})

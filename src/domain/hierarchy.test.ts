import { describe, expect, it } from 'bun:test'

import type { ProductionEntity } from './entities'
import {
  collapseToHighestAncestorIds,
  collectEntityAndDescendantIds,
} from './hierarchy'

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

describe('collectEntityAndDescendantIds', () => {
  it('collects the entity with its whole subtree', () => {
    const ids = collectEntityAndDescendantIds('seq-1', entities)

    expect([...ids].sort()).toEqual(['seq-1', 'shot-1', 'shot-2', 'task-1'])
  })
})

describe('collapseToHighestAncestorIds', () => {
  it('keeps only the highest ancestor when descendants are included', () => {
    const collapsed = collapseToHighestAncestorIds(
      ['shot-1', 'seq-1', 'task-1'],
      entities,
    )

    expect(collapsed).toEqual(['seq-1'])
  })

  it('keeps unrelated siblings and preserves order', () => {
    const collapsed = collapseToHighestAncestorIds(
      ['shot-2', 'shot-1'],
      entities,
    )

    expect(collapsed).toEqual(['shot-2', 'shot-1'])
  })

  it('drops duplicate ids', () => {
    const collapsed = collapseToHighestAncestorIds(
      ['shot-1', 'shot-1', 'shot-2'],
      entities,
    )

    expect(collapsed).toEqual(['shot-1', 'shot-2'])
  })

  it('keeps grandchildren only when no selected ancestor exists', () => {
    const collapsed = collapseToHighestAncestorIds(
      ['task-1', 'shot-2'],
      entities,
    )

    expect(collapsed).toEqual(['task-1', 'shot-2'])
  })
})

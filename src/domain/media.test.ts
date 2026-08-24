import { describe, expect, it } from 'bun:test'

import type { ProductionEntity } from './entities'
import type { MediaItem } from './media'
import { findLatestMediaForEntity } from './media'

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
    status: 'not-started',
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
  {
    id: 'version-2',
    type: 'version',
    name: 'layout_v002',
    parentId: 'task-1',
    status: 'in-progress',
  },
]

const media: MediaItem[] = [
  {
    id: 'media-version-1',
    entityId: 'version-1',
    kind: 'image',
    url: 'https://example.com/v001.png',
    label: 'layout_v001 still',
    createdAt: '2026-05-10T10:00:00Z',
  },
  {
    id: 'media-version-2',
    entityId: 'version-2',
    kind: 'video',
    url: 'https://example.com/v002.mp4',
    posterUrl: 'https://example.com/v002.png',
    label: 'layout_v002 playblast',
    createdAt: '2026-05-20T10:00:00Z',
  },
]

describe('findLatestMediaForEntity', () => {
  it('returns media attached directly to the entity', () => {
    const result = findLatestMediaForEntity('version-1', entities, media)
    expect(result?.id).toBe('media-version-1')
  })

  it('rolls up to the newest descendant media for a shot', () => {
    const result = findLatestMediaForEntity('shot-1', entities, media)
    expect(result?.id).toBe('media-version-2')
  })

  it('returns null when neither the entity nor descendants have media', () => {
    const result = findLatestMediaForEntity('shot-2', entities, media)
    expect(result).toBeNull()
  })

  it('picks the newest media by date across branches', () => {
    const seqMedia: MediaItem[] = [
      ...media,
      {
        id: 'media-shot-2',
        entityId: 'shot-2',
        kind: 'image',
        url: 'https://example.com/shot2.png',
        label: 'Shot 2 still',
        createdAt: '2026-05-25T10:00:00Z',
      },
    ]
    const result = findLatestMediaForEntity('seq-1', entities, seqMedia)
    expect(result?.id).toBe('media-shot-2')
  })

  it('does not loop forever when the hierarchy contains a cycle', () => {
    const cyclic: ProductionEntity[] = [
      {
        id: 'shot-a',
        type: 'shot',
        name: 'Shot A',
        parentId: 'shot-b',
        status: 'in-progress',
      },
      {
        id: 'shot-b',
        type: 'shot',
        name: 'Shot B',
        parentId: 'shot-a',
        status: 'in-progress',
      },
    ]
    const cyclicMedia: MediaItem[] = [
      {
        id: 'media-shot-b',
        entityId: 'shot-b',
        kind: 'image',
        url: 'https://example.com/shot-b.png',
        label: 'Shot B still',
        createdAt: '2026-05-01T10:00:00Z',
      },
    ]
    const result = findLatestMediaForEntity('shot-a', cyclic, cyclicMedia)
    expect(result?.id).toBe('media-shot-b')
  })
})

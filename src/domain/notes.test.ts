import { describe, expect, it } from 'bun:test'

import type { EntityNote } from './notes'
import { getNotesForEntity } from './notes'

const notes: EntityNote[] = [
  {
    id: 'note-1',
    entityId: 'shot-1',
    author: 'Maya',
    body: 'Camera drift after frame 1042, please fix.',
    createdAt: '2026-05-10T09:00:00Z',
  },
  {
    id: 'note-2',
    entityId: 'shot-1',
    author: 'Sup. Rivera',
    body: 'Approved pending the drift fix.',
    createdAt: '2026-05-15T14:00:00Z',
  },
  {
    id: 'note-3',
    entityId: 'shot-2',
    author: 'Lee',
    body: 'Plate regrain looks good.',
    createdAt: '2026-05-12T11:00:00Z',
  },
  {
    id: 'note-4',
    entityId: 'shot-1',
    author: 'Noah',
    body: 'Drift fixed in latest version.',
    createdAt: '2026-05-18T10:30:00Z',
  },
]

describe('getNotesForEntity', () => {
  it('returns only notes for the requested entity', () => {
    const result = getNotesForEntity('shot-1', notes)
    expect(result).toHaveLength(3)
    expect(result.every((note) => note.entityId === 'shot-1')).toBe(true)
  })

  it('sorts notes newest first', () => {
    const result = getNotesForEntity('shot-1', notes)
    expect(result.map((note) => note.id)).toEqual([
      'note-4',
      'note-2',
      'note-1',
    ])
  })

  it('returns an empty array for an entity with no notes', () => {
    const result = getNotesForEntity('shot-999', notes)
    expect(result).toEqual([])
  })

  it('does not mutate the input array', () => {
    const original = [...notes]
    getNotesForEntity('shot-1', notes)
    expect(notes).toEqual(original)
  })
})

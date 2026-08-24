import { describe, expect, it } from 'bun:test'

import type { EntityType, ProductionEntity } from './entities'
import { nextEntityName } from './naming'

function entity(name: string, type: EntityType): ProductionEntity {
  return { id: name, type, name, parentId: null, status: 'not-started' }
}

describe('nextEntityName', () => {
  it('starts a sequence series', () => {
    expect(nextEntityName('sequence', [], null)).toBe('SEQ 010')
  })

  it('continues a sequence series in tens, keeping the padding', () => {
    const siblings = [entity('SEQ 010', 'sequence'), entity('SEQ 020', 'sequence')]
    expect(nextEntityName('sequence', siblings, null)).toBe('SEQ 030')
  })

  it('continues from the highest sibling rather than filling a gap', () => {
    const siblings = [entity('SEQ 010', 'sequence'), entity('SEQ 030', 'sequence')]
    expect(nextEntityName('sequence', siblings, null)).toBe('SEQ 040')
  })

  it('ignores the descriptive tail on a sequence name', () => {
    // The mock data names sequences "SEQ 010 - Arrival"; only the number counts.
    const siblings = [entity('SEQ 010 - Arrival', 'sequence')]
    expect(nextEntityName('sequence', siblings, null)).toBe('SEQ 020')
  })

  it('continues past a sibling that was given a descriptive name', () => {
    // A user renames a shot to "SH010_0040 - Reveal"; the next shot must not
    // reuse 0040 just because the name no longer ends in a number.
    const siblings = [
      entity('SH010_0010', 'shot'),
      entity('SH010_0040 - Reveal', 'shot'),
    ]
    expect(nextEntityName('shot', siblings, null)).toBe('SH010_0050')
  })

  it('numbers the first shot from its sequence', () => {
    const sequence = entity('SEQ 030 - Descent', 'sequence')
    expect(nextEntityName('shot', [], sequence)).toBe('SH030_0010')
  })

  it('continues a shot series and keeps its four digits', () => {
    const siblings = [entity('SH010_0010', 'shot'), entity('SH010_0020', 'shot')]
    expect(nextEntityName('shot', siblings, null)).toBe('SH010_0030')
  })

  it('names the first version after its task', () => {
    const task = entity('Matte Painting', 'task')
    expect(nextEntityName('version', [], task)).toBe('matte_painting_v001')
  })

  it('bumps a version by one and keeps the stem', () => {
    const siblings = [entity('anim_v005', 'version'), entity('anim_v006', 'version')]
    expect(nextEntityName('version', siblings, null)).toBe('anim_v007')
  })

  it('rolls a version past its padding', () => {
    expect(
      nextEntityName('version', [entity('comp_v009', 'version')], null),
    ).toBe('comp_v010')
  })

  it('falls back to a unique plain name where there is no convention', () => {
    expect(nextEntityName('task', [], null)).toBe('New Task')
    expect(nextEntityName('task', [entity('New Task', 'task')], null)).toBe(
      'New Task 2',
    )
    expect(nextEntityName('project', [], null)).toBe('New Project')
  })
})

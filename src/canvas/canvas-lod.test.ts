import { describe, expect, it } from 'bun:test'

import {
  cardDensityFor,
  expandedDensityThreshold,
  farDensityThreshold,
} from './canvas-lod'

describe('cardDensityFor', () => {
  it('reads as a poster when far away', () => {
    expect(cardDensityFor(farDensityThreshold - 0.01, false)).toBe('far')
  })

  it('shows the creative minimum at working zoom', () => {
    expect(cardDensityFor(farDensityThreshold, false)).toBe('default')
    expect(cardDensityFor(1, false)).toBe('default')
  })

  it('opens up past the expanded threshold', () => {
    expect(cardDensityFor(expandedDensityThreshold + 0.01, false)).toBe(
      'expanded',
    )
  })

  it('opens a selected card at any zoom', () => {
    expect(cardDensityFor(0.2, true)).toBe('expanded')
    expect(cardDensityFor(1, true)).toBe('expanded')
  })
})

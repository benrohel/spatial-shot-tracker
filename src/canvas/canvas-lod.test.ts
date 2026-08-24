import { describe, expect, it } from 'bun:test'

import {
  childFrameTypeFor,
  currentTierLabel,
  frameZIndexFor,
  hiddenChildrenHintFor,
  nextTierScale,
  tierSteps,
  zoomThresholdFor,
} from './canvas-lod'

describe('zoomThresholdFor', () => {
  it('reveals deeper tiers at higher zoom', () => {
    expect(zoomThresholdFor('project')).toBe(0)
    expect(zoomThresholdFor('sequence')).toBe(0)
    expect(zoomThresholdFor('shot')).toBeLessThan(zoomThresholdFor('task'))
    expect(zoomThresholdFor('task')).toBeLessThan(zoomThresholdFor('version'))
  })
})

describe('frameZIndexFor', () => {
  it('paints a child above its parent even when the parent is selected', () => {
    expect(frameZIndexFor('shot', false)).toBeGreaterThan(
      frameZIndexFor('sequence', true),
    )
  })

  it('lifts a selected frame above its siblings', () => {
    expect(frameZIndexFor('shot', true)).toBeGreaterThan(
      frameZIndexFor('shot', false),
    )
  })
})

describe('childFrameTypeFor', () => {
  it('walks the production ladder and stops at version', () => {
    expect(childFrameTypeFor('project')).toBe('sequence')
    expect(childFrameTypeFor('sequence')).toBe('shot')
    expect(childFrameTypeFor('shot')).toBe('task')
    expect(childFrameTypeFor('task')).toBe('version')
    expect(childFrameTypeFor('version')).toBeNull()
  })
})

describe('hiddenChildrenHintFor', () => {
  it('says nothing for a frame without children', () => {
    expect(hiddenChildrenHintFor('sequence', 0, 0.1)).toBeNull()
  })

  it('says nothing once the child tier is revealed', () => {
    const revealed = zoomThresholdFor('shot')
    expect(hiddenChildrenHintFor('sequence', 3, revealed)).toBeNull()
  })

  it('counts hidden children and pluralises', () => {
    expect(hiddenChildrenHintFor('sequence', 3, 0.1)).toBe('3 shots — zoom in')
    expect(hiddenChildrenHintFor('sequence', 1, 0.1)).toBe('1 shot — zoom in')
  })
})

describe('tier stepping', () => {
  it('names the deepest revealed tier', () => {
    expect(currentTierLabel(0.1)).toBe('Sequences')
    expect(currentTierLabel(0.5)).toBe('Shots')
    expect(currentTierLabel(0.8)).toBe('Tasks')
    expect(currentTierLabel(2)).toBe('Versions')
  })

  it('steps to the next tier preset in either direction', () => {
    expect(nextTierScale(0.22, 1)).toBe(0.42)
    expect(nextTierScale(0.42, -1)).toBe(0.22)
  })

  it('steps from between presets, relative to the tier actually revealed', () => {
    // 0.3 still shows sequences, so stepping in reaches shots — not tasks.
    expect(nextTierScale(0.3, 1)).toBe(0.42)
    expect(nextTierScale(0.3, -1)).toBeNull()
  })

  it('stops at both ends of the ladder', () => {
    expect(nextTierScale(0.05, -1)).toBeNull()
    expect(nextTierScale(2.4, 1)).toBeNull()
  })

  it('reveals its tier at every preset scale', () => {
    for (const step of tierSteps) {
      expect(step.scale).toBeGreaterThanOrEqual(zoomThresholdFor(step.type))
    }
  })
})

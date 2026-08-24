import { describe, expect, it } from 'bun:test'

import {
  activeToolOf,
  canvasTools,
  emptyCanvasIntentOf,
  escapeTool,
  finishPlacement,
  holdSpace,
  initialToolState,
  selectTool,
  toolForShortcut,
} from './canvas-tools'

describe('tool definitions', () => {
  it('gives every tool a unique id and shortcut', () => {
    const ids = new Set(canvasTools.map((tool) => tool.id))
    const shortcuts = new Set(canvasTools.map((tool) => tool.shortcut))
    expect(ids.size).toBe(canvasTools.length)
    expect(shortcuts.size).toBe(canvasTools.length)
  })

  it('resolves shortcuts regardless of case', () => {
    expect(toolForShortcut('v')).toBe('select')
    expect(toolForShortcut('H')).toBe('hand')
    expect(toolForShortcut('q')).toBeNull()
  })
})

describe('tool state', () => {
  it('starts on select', () => {
    expect(activeToolOf(initialToolState)).toBe('select')
    expect(emptyCanvasIntentOf(initialToolState)).toBe('marquee')
  })

  it('pans from empty canvas with the hand', () => {
    const state = selectTool(initialToolState, 'hand')
    expect(emptyCanvasIntentOf(state)).toBe('pan')
  })

  it('overrides any tool with the hand while space is held', () => {
    const state = holdSpace(selectTool(initialToolState, 'note'), true)

    expect(activeToolOf(state)).toBe('hand')
    expect(emptyCanvasIntentOf(state)).toBe('pan')

    const released = holdSpace(state, false)
    expect(activeToolOf(released)).toBe('note')
  })

  it('hands an unlocked placement tool back to select', () => {
    const state = selectTool(initialToolState, 'note')
    expect(activeToolOf(finishPlacement(state))).toBe('select')
  })

  it('keeps a locked placement tool active', () => {
    const state = selectTool(initialToolState, 'note', { locked: true })
    expect(activeToolOf(finishPlacement(state))).toBe('note')
  })

  it('leaves a navigation tool alone after a placement', () => {
    const state = selectTool(initialToolState, 'hand')
    expect(finishPlacement(state)).toBe(state)
  })

  it('de-escalates to select on escape', () => {
    const state = selectTool(initialToolState, 'arrow', { locked: true })
    const escaped = escapeTool(state)

    expect(escaped.selected).toBe('select')
    expect(escaped.locked).toBe(false)
  })

  it('reports nothing to cancel when escape hits plain select', () => {
    // Same reference: the caller lets the key fall through to the selection.
    expect(escapeTool(initialToolState)).toBe(initialToolState)
  })

  it('ignores a no-op selection', () => {
    expect(selectTool(initialToolState, 'select')).toBe(initialToolState)
  })
})

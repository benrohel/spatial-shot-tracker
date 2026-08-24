import type { CanvasToolId } from './canvas/canvas-tools'

// Surfaces that are designed and reachable in the UI but not wired up yet.
// Keeping them behind a flag beats a long-lived branch: the shape is visible,
// the behaviour is honest about not existing.
export const flags = {
  // A2/A3 — typed entity creation and freeform artifacts.
  canvasCreationTools: false,
  // D2 — comment pins.
  canvasCommentTool: false,
}

export function isCanvasToolEnabled(id: CanvasToolId): boolean {
  if (id === 'comment') {
    return flags.canvasCommentTool
  }

  if (id === 'frame' || id === 'note' || id === 'image' || id === 'arrow') {
    return flags.canvasCreationTools
  }

  return true
}

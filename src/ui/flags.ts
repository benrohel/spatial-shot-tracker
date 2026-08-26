import type { CanvasToolId } from './canvas/canvas-tools'

// Surfaces that are designed and reachable in the UI but not wired up yet.
// Keeping them behind a flag beats a long-lived branch: the shape is visible,
// the behaviour is honest about not existing.
export const flags = {
  // S1 — sequence pages: hierarchy as navigation, not geometry
  // (docs/10-sequence-pages.md).
  sequencePages: true,
  // A2 — typed entity creation.
  canvasFrameTool: true,
  // A3 — freeform artifacts.
  canvasArtifactTools: false,
  // D2 — comment pins.
  canvasCommentTool: false,
}

export function isCanvasToolEnabled(id: CanvasToolId): boolean {
  if (id === 'comment') {
    return flags.canvasCommentTool
  }

  if (id === 'frame') {
    return flags.canvasFrameTool
  }

  if (id === 'note' || id === 'image' || id === 'arrow') {
    return flags.canvasArtifactTools
  }

  return true
}

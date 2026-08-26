// The canvas tool model.
//
// One tool is in effect at a time and it decides what a press on empty canvas
// means. Kept as a pure state machine — the signal wrapper lives in
// canvas-gestures.ts — so the transitions can be tested without a DOM.

export type CanvasToolId =
  | 'select'
  | 'hand'
  | 'frame'
  | 'note'
  | 'image'
  | 'arrow'
  | 'comment'

export type CanvasToolGroup = 'navigate' | 'create' | 'annotate'

export interface CanvasToolDefinition {
  id: CanvasToolId
  label: string
  hint: string
  glyph: string
  shortcut: string
  group: CanvasToolGroup
  // Placement tools drop one item and hand back to Select, unless locked.
  places: boolean
}

export const canvasTools: CanvasToolDefinition[] = [
  {
    id: 'select',
    label: 'Select',
    hint: 'Select and move frames — drag empty canvas to marquee',
    glyph: '⌖',
    shortcut: 'V',
    group: 'navigate',
    places: false,
  },
  {
    id: 'hand',
    label: 'Hand',
    hint: 'Pan the canvas — hold Space from any tool',
    glyph: '✋',
    shortcut: 'H',
    group: 'navigate',
    places: false,
  },
  {
    id: 'frame',
    label: 'Frame',
    hint: 'Create a shot on this page — a sequence on the overview',
    glyph: '▤',
    shortcut: 'F',
    group: 'create',
    places: true,
  },
  {
    id: 'note',
    label: 'Note',
    hint: 'Drop a note',
    glyph: '▭',
    shortcut: 'N',
    group: 'create',
    places: true,
  },
  {
    id: 'image',
    label: 'Image',
    hint: 'Place an image',
    glyph: '▣',
    shortcut: 'I',
    group: 'create',
    places: true,
  },
  {
    id: 'arrow',
    label: 'Arrow',
    hint: 'Draw an arrow',
    glyph: '↗',
    shortcut: 'A',
    group: 'create',
    places: true,
  },
  {
    id: 'comment',
    label: 'Comment',
    hint: 'Leave a comment',
    glyph: '◌',
    shortcut: 'C',
    group: 'annotate',
    places: true,
  },
]

const toolsById = new Map(canvasTools.map((tool) => [tool.id, tool]))

export function toolDefinition(id: CanvasToolId): CanvasToolDefinition {
  const tool = toolsById.get(id)
  if (tool === undefined) {
    throw new Error(`unknown canvas tool: ${id}`)
  }
  return tool
}

export function toolForShortcut(key: string): CanvasToolId | null {
  const normalised = key.toLowerCase()
  const match = canvasTools.find(
    (tool) => tool.shortcut.toLowerCase() === normalised,
  )
  return match?.id ?? null
}

export interface ToolState {
  selected: CanvasToolId
  // A locked placement tool keeps placing instead of handing back to Select.
  locked: boolean
  // Space temporarily overrides whatever is selected with the hand.
  spaceHeld: boolean
}

export const initialToolState: ToolState = {
  selected: 'select',
  locked: false,
  spaceHeld: false,
}

export function activeToolOf(state: ToolState): CanvasToolId {
  return state.spaceHeld ? 'hand' : state.selected
}

// What a press on empty canvas means under the tool in effect.
export function emptyCanvasIntentOf(state: ToolState): 'pan' | 'marquee' {
  return activeToolOf(state) === 'hand' ? 'pan' : 'marquee'
}

export function selectTool(
  state: ToolState,
  id: CanvasToolId,
  options: { locked?: boolean } = {},
): ToolState {
  const locked = options.locked ?? false

  if (state.selected === id && state.locked === locked) {
    return state
  }

  return { ...state, selected: id, locked }
}

export function holdSpace(state: ToolState, held: boolean): ToolState {
  return state.spaceHeld === held ? state : { ...state, spaceHeld: held }
}

// Called once a placement lands. An unlocked tool hands back to Select so the
// next drag moves what was just created instead of making another one.
export function finishPlacement(state: ToolState): ToolState {
  if (state.locked || !toolDefinition(state.selected).places) {
    return state
  }
  return { ...state, selected: 'select', locked: false }
}

// Escape de-escalates one rung. Returning the same state means there was
// nothing to cancel, so the caller can let the key fall through to whatever
// handles it next (clearing the selection).
export function escapeTool(state: ToolState): ToolState {
  if (state.selected === 'select' && !state.locked) {
    return state
  }
  return { ...state, selected: 'select', locked: false }
}

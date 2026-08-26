import { createSignal } from 'solid-js'

// Which page the canvas is showing: a sequence's id, or null for the
// overview. Navigation is view state, not history — switching pages never
// enters the command stack, and undo never changes where you are standing
// (docs/10-sequence-pages.md).
export interface ViewStore {
  activePageId: () => string | null
  enterPage(sequenceId: string): void
  exitToOverview(): void
}

export function createViewStore(): ViewStore {
  const [activePageId, setActivePageId] = createSignal<string | null>(null)

  return {
    activePageId,
    enterPage: (sequenceId) => setActivePageId(sequenceId),
    exitToOverview: () => setActivePageId(null),
  }
}

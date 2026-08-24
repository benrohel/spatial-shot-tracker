// Undo/redo for the canvas.
//
// Every mutation runs as a command against a single piece of state. The stack
// records the state on either side of the command, so undo restores an exact
// prior state instead of trying to reconstruct one by inverting arithmetic —
// which resize cannot do anyway, since it clamps against minimum sizes and
// child bounds.
//
// Entries are cheap: the reducers copy only the items they change, so a
// snapshot is an array of mostly-shared references.

export interface Command<S> {
  label: string
  // Commands emitted by one gesture (a drag, a resize) share a key and
  // collapse into a single history entry.
  coalesceKey?: string
  apply(state: S): S
}

export interface HistoryEntry<S> {
  label: string
  coalesceKey?: string
  before: S
  after: S
}

export interface CommandStack<S> {
  run(command: Command<S>): void
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
  undoLabel(): string | null
  redoLabel(): string | null
  depth(): number
}

export interface CommandStackOptions<S> {
  read: () => S
  write: (next: S) => void
  // Older entries fall off the bottom; the canvas does not need infinite history.
  limit?: number
}

const defaultLimit = 200

export function createCommandStack<S>(
  options: CommandStackOptions<S>,
): CommandStack<S> {
  const limit = options.limit ?? defaultLimit
  const undoStack: HistoryEntry<S>[] = []
  const redoStack: HistoryEntry<S>[] = []
  // The entry a coalescing command may still merge into. Cleared by undo, redo,
  // or any command with a different key, so a gesture can never absorb work
  // that happened after it.
  let openEntry: HistoryEntry<S> | null = null

  function run(command: Command<S>): void {
    const before = options.read()
    const after = command.apply(before)

    if (after === before) {
      return
    }

    options.write(after)

    if (
      command.coalesceKey !== undefined &&
      openEntry !== null &&
      openEntry.coalesceKey === command.coalesceKey
    ) {
      openEntry.after = after
      return
    }

    const entry: HistoryEntry<S> = {
      label: command.label,
      coalesceKey: command.coalesceKey,
      before,
      after,
    }
    undoStack.push(entry)
    redoStack.length = 0
    openEntry = command.coalesceKey === undefined ? null : entry

    while (undoStack.length > limit) {
      undoStack.shift()
    }
  }

  function undo(): void {
    const entry = undoStack.pop()
    if (entry === undefined) {
      return
    }
    openEntry = null
    options.write(entry.before)
    redoStack.push(entry)
  }

  function redo(): void {
    const entry = redoStack.pop()
    if (entry === undefined) {
      return
    }
    openEntry = null
    options.write(entry.after)
    undoStack.push(entry)
  }

  return {
    run,
    undo,
    redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    undoLabel: () => undoStack[undoStack.length - 1]?.label ?? null,
    redoLabel: () => redoStack[redoStack.length - 1]?.label ?? null,
    depth: () => undoStack.length,
  }
}

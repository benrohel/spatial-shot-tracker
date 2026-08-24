import { describe, expect, it } from 'bun:test'

import { createCommandStack } from './command-stack'

function createNumberStack(initial = 0) {
  let state = initial
  const stack = createCommandStack<number>({
    read: () => state,
    write: (next) => {
      state = next
    },
  })
  return { stack, read: () => state }
}

function add(amount: number, coalesceKey?: string) {
  return {
    label: `Add ${amount}`,
    coalesceKey,
    apply: (state: number) => state + amount,
  }
}

describe('createCommandStack', () => {
  it('applies a command and undoes back to the exact prior state', () => {
    const { stack, read } = createNumberStack(10)

    stack.run(add(5))
    expect(read()).toBe(15)

    stack.undo()
    expect(read()).toBe(10)
    expect(stack.canUndo()).toBe(false)
    expect(stack.canRedo()).toBe(true)
  })

  it('redoes what it undid', () => {
    const { stack, read } = createNumberStack()

    stack.run(add(1))
    stack.run(add(2))
    stack.undo()
    stack.undo()
    expect(read()).toBe(0)

    stack.redo()
    stack.redo()
    expect(read()).toBe(3)
    expect(stack.canRedo()).toBe(false)
  })

  it('collapses commands sharing a gesture key into one entry', () => {
    const { stack, read } = createNumberStack()

    for (let step = 0; step < 60; step += 1) {
      stack.run(add(1, 'drag-1'))
    }

    expect(read()).toBe(60)
    expect(stack.depth()).toBe(1)

    stack.undo()
    expect(read()).toBe(0)
  })

  it('keeps separate gestures in separate entries', () => {
    const { stack, read } = createNumberStack()

    stack.run(add(1, 'drag-1'))
    stack.run(add(1, 'drag-1'))
    stack.run(add(10, 'drag-2'))
    stack.run(add(10, 'drag-2'))

    expect(stack.depth()).toBe(2)
    stack.undo()
    expect(read()).toBe(2)
  })

  it('never merges a gesture across an undo', () => {
    const { stack, read } = createNumberStack()

    stack.run(add(1, 'drag-1'))
    stack.undo()
    stack.run(add(1, 'drag-1'))

    expect(stack.depth()).toBe(1)
    stack.undo()
    expect(read()).toBe(0)
  })

  it('drops the redo branch once new work is done', () => {
    const { stack, read } = createNumberStack()

    stack.run(add(1))
    stack.undo()
    expect(stack.canRedo()).toBe(true)

    stack.run(add(5))
    expect(stack.canRedo()).toBe(false)
    expect(read()).toBe(5)
  })

  it('ignores a command that changes nothing', () => {
    const { stack } = createNumberStack()

    stack.run({ label: 'No-op', apply: (state) => state })

    expect(stack.depth()).toBe(0)
    expect(stack.canUndo()).toBe(false)
  })

  it('reports the labels either side of the cursor', () => {
    const { stack } = createNumberStack()

    stack.run(add(1))
    expect(stack.undoLabel()).toBe('Add 1')
    expect(stack.redoLabel()).toBeNull()

    stack.undo()
    expect(stack.undoLabel()).toBeNull()
    expect(stack.redoLabel()).toBe('Add 1')
  })

  it('drops the oldest entries past the limit', () => {
    let state = 0
    const stack = createCommandStack<number>({
      read: () => state,
      write: (next) => {
        state = next
      },
      limit: 3,
    })

    for (let step = 0; step < 5; step += 1) {
      stack.run(add(1))
    }

    expect(stack.depth()).toBe(3)
  })
})

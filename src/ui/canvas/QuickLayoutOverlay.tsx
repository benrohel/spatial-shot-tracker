import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import type { AlignMode, Rect } from '../../canvas/canvas-geometry'

export interface OverlayViewport {
  x: number
  y: number
  scale: number
}

export interface OverlaySize {
  width: number
  height: number
}

interface QuickLayoutOverlayProps {
  bounds: Rect
  viewport: OverlayViewport
  viewportSize: OverlaySize
  selectedCount: number
  isEnabled: boolean
  disabledHint: string | null
  onAlign: (mode: AlignMode) => void
  onDistribute: (axis: 'x' | 'y') => void
  onApplyGrid: (rows: number, columns: number) => void
}

interface AlignButton {
  mode: AlignMode
  glyph: string
  label: string
}

const alignButtons: AlignButton[] = [
  { mode: 'left', glyph: '⇤', label: 'Align left' },
  { mode: 'center-x', glyph: '⇹', label: 'Center horizontally' },
  { mode: 'right', glyph: '⇥', label: 'Align right' },
  { mode: 'top', glyph: '⤒', label: 'Align top' },
  { mode: 'center-y', glyph: '⇕', label: 'Center vertically' },
  { mode: 'bottom', glyph: '⤓', label: 'Align bottom' },
]

const gridPickerMinSize = 4
const gridPickerMaxSize = 8

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function QuickLayoutOverlay(props: QuickLayoutOverlayProps) {
  let rootElement: HTMLDivElement | undefined
  const [overlaySize, setOverlaySize] = createSignal<OverlaySize>({
    width: 320,
    height: 44,
  })

  onMount(() => {
    if (rootElement === undefined) {
      return
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry !== undefined) {
        setOverlaySize({
          width: entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width,
          height:
            entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height,
        })
      }
    })
    observer.observe(rootElement)
    onCleanup(() => observer.disconnect())
  })

  // Screen-space position derived from the live world bbox, clamped inside
  // the viewport so the bar never leaves the visible canvas.
  const position = createMemo(() => {
    const margin = 10
    const overlayGap = 12
    const { width, height } = overlaySize()
    const screenLeft = props.bounds.x * props.viewport.scale + props.viewport.x
    const screenTop = props.bounds.y * props.viewport.scale + props.viewport.y
    const screenWidth = props.bounds.width * props.viewport.scale

    const rawLeft = screenLeft + screenWidth / 2 - width / 2
    const rawTop = screenTop - height - overlayGap

    return {
      left: clamp(
        rawLeft,
        margin,
        Math.max(margin, props.viewportSize.width - width - margin),
      ),
      top: clamp(
        rawTop,
        margin,
        Math.max(margin, props.viewportSize.height - height - margin),
      ),
    }
  })

  return (
    <div
      ref={rootElement}
      class="quick-layout"
      role="toolbar"
      aria-label="Quick layout"
      style={{
        left: `${position().left}px`,
        top: `${position().top}px`,
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <Show
        when={props.isEnabled}
        fallback={<p class="quick-layout__hint">{props.disabledHint}</p>}
      >
        <For each={alignButtons}>
          {(button) => (
            <button
              type="button"
              class="quick-layout__button"
              aria-label={button.label}
              title={button.label}
              onClick={() => props.onAlign(button.mode)}
            >
              {button.glyph}
            </button>
          )}
        </For>

        <span class="quick-layout__divider" aria-hidden="true" />

        <button
          type="button"
          class="quick-layout__button"
          aria-label="Distribute horizontally"
          title="Distribute horizontally (3+ selected)"
          disabled={props.selectedCount < 3}
          onClick={() => props.onDistribute('x')}
        >
          ⫴
        </button>
        <button
          type="button"
          class="quick-layout__button"
          aria-label="Distribute vertically"
          title="Distribute vertically (3+ selected)"
          disabled={props.selectedCount < 3}
          onClick={() => props.onDistribute('y')}
        >
          ⫵
        </button>

        <span class="quick-layout__divider" aria-hidden="true" />

        <GridPicker onApplyGrid={props.onApplyGrid} />
      </Show>
    </div>
  )
}

function GridPicker(props: {
  onApplyGrid: (rows: number, columns: number) => void
}) {
  let pickerElement: HTMLDivElement | undefined
  const [isOpen, setIsOpen] = createSignal(false)
  const [hoverCell, setHoverCell] = createSignal<{
    row: number
    column: number
  } | null>(null)

  // Hovering hands out a fresh {row, column} object per event. Without the
  // value check, every hover tick would ripple through matrixSize → cells()
  // → <For> (keyed by reference), recreating the very button under the
  // pointer — which splits pointerdown/up across two nodes and silently
  // swallows the click.
  function setHoverCellIfChanged(cell: { row: number; column: number }): void {
    setHoverCell((previous) =>
      previous !== null &&
      previous.row === cell.row &&
      previous.column === cell.column
        ? previous
        : cell,
    )
  }

  // The matrix starts at 4×4 and grows toward 8×8 as the hover approaches
  // its current edge, like a word-processor table picker. Equality is by
  // value, so the cell buttons are only rebuilt when the matrix truly grows.
  const matrixSize = createMemo(
    () => {
      const hover = hoverCell()
      const rows =
        hover === null
          ? gridPickerMinSize
          : clamp(hover.row + 1, gridPickerMinSize, gridPickerMaxSize)
      const columns =
        hover === null
          ? gridPickerMinSize
          : clamp(hover.column + 1, gridPickerMinSize, gridPickerMaxSize)
      return { rows, columns }
    },
    undefined,
    {
      equals: (a, b) => a.rows === b.rows && a.columns === b.columns,
    },
  )

  const cells = createMemo(() => {
    const { rows, columns } = matrixSize()
    const list: { row: number; column: number }[] = []
    for (let row = 1; row <= rows; row += 1) {
      for (let column = 1; column <= columns; column += 1) {
        list.push({ row, column })
      }
    }
    return list
  })

  function closePicker(): void {
    setIsOpen(false)
    setHoverCell(null)
  }

  createEffect(() => {
    if (!isOpen()) {
      return
    }

    const handleDocumentPointerDown = (event: PointerEvent): void => {
      if (
        pickerElement !== undefined &&
        event.target instanceof Node &&
        !pickerElement.contains(event.target)
      ) {
        closePicker()
      }
    }
    const handleDocumentKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        // preventDefault marks the Escape as consumed so the app-level
        // "clear selection" handler leaves the selection alone.
        event.preventDefault()
        closePicker()
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleDocumentKeyDown)
    onCleanup(() => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown)
      document.removeEventListener('keydown', handleDocumentKeyDown)
    })
  })

  return (
    <div ref={pickerElement} class="grid-picker">
      <button
        type="button"
        class="quick-layout__button quick-layout__button--grid"
        aria-label="Lay out selection in a grid"
        aria-expanded={isOpen()}
        title="Lay out selection in a grid"
        onClick={() => setIsOpen((open) => !open)}
      >
        Grid
      </button>

      <Show when={isOpen()}>
        <div class="grid-picker__popover" role="dialog" aria-label="Grid size">
          <div
            class="grid-picker__matrix"
            style={{
              'grid-template-columns': `repeat(${matrixSize().columns}, 14px)`,
            }}
            onPointerLeave={() => setHoverCell(null)}
          >
            <For each={cells()}>
              {(cell) => (
                <button
                  type="button"
                  class="grid-picker__cell"
                  classList={{
                    'grid-picker__cell--active':
                      hoverCell() !== null &&
                      cell.row <= (hoverCell()?.row ?? 0) &&
                      cell.column <= (hoverCell()?.column ?? 0),
                  }}
                  aria-label={`${cell.row} × ${cell.column} grid`}
                  onPointerEnter={() => setHoverCellIfChanged(cell)}
                  onFocus={() => setHoverCellIfChanged(cell)}
                  onClick={() => {
                    props.onApplyGrid(cell.row, cell.column)
                    closePicker()
                  }}
                />
              )}
            </For>
          </div>
          <p class="grid-picker__label">
            {hoverCell() === null
              ? 'Pick grid size'
              : `${hoverCell()?.row} × ${hoverCell()?.column}`}
          </p>
        </div>
      </Show>
    </div>
  )
}

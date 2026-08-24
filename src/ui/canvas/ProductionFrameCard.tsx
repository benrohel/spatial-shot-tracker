import { Show, createEffect } from 'solid-js'
import { frameChildInsets } from '../../canvas/canvas-geometry'
import { frameZIndexFor } from '../../canvas/canvas-lod'
import type { ProductionEntity } from '../../domain/entities'
import { FrameMediaPane } from './FrameMediaPane'
import { FrameNotesPane } from './FrameNotesPane'
import type { ProductionFrame } from './frame-types'

function statusLabel(status: ProductionEntity['status']): string {
  return status
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

export function ProductionFrameCard(props: {
  frame: ProductionFrame
  isSelected: boolean
  isDragging: boolean
  isResizing: boolean
  isRenaming: boolean
  isRefused: boolean
  hiddenChildrenHint: string | null
  onCommitRename: (name: string) => void
  onCancelRename: () => void
  onBeginRename: () => void
  onSelect: (entityId: string) => void
  onToggleSelect: (entityId: string) => void
  onPointerDown: (
    event: PointerEvent & { currentTarget: HTMLElement },
    frame: ProductionFrame,
  ) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
}) {
  return (
    <article
      class={`production-frame production-frame--${props.frame.entity.type} production-frame--${props.frame.entity.status}`}
      classList={{
        'production-frame--container': props.frame.childCount > 0,
        'production-frame--dragging': props.isDragging,
        'production-frame--resizing': props.isResizing,
        'production-frame--selected': props.isSelected,
        'production-frame--refused': props.isRefused,
      }}
      style={{
        left: `${props.frame.item.x}px`,
        top: `${props.frame.item.y}px`,
        width: `${props.frame.item.width}px`,
        height: `${props.frame.item.height}px`,
        'z-index': frameZIndexFor(props.frame.entity.type, props.isSelected),
        '--frame-child-inset-top': `${frameChildInsets.top}px`,
        '--frame-child-inset-right': `${frameChildInsets.right}px`,
        '--frame-child-inset-bottom': `${frameChildInsets.bottom}px`,
        '--frame-child-inset-left': `${frameChildInsets.left}px`,
      }}
      tabindex={0}
      onClick={(event) => {
        // Plain-click selection happens on pointer up (so drags do not
        // collapse a multi-selection); only the shift toggle lives here.
        event.stopPropagation()
        if (event.shiftKey) {
          props.onToggleSelect(props.frame.entity.id)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          props.onSelect(props.frame.entity.id)
        }
      }}
      onPointerDown={(event) => props.onPointerDown(event, props.frame)}
      onPointerMove={props.onPointerMove}
      onPointerUp={props.onPointerUp}
      onPointerCancel={props.onPointerUp}
    >
      <header class="production-frame__header">
        <div class="production-frame__topline">
          <span>{props.frame.entity.type}</span>
          <span>{statusLabel(props.frame.entity.status)}</span>
        </div>
        <Show
          when={props.isRenaming}
          fallback={
            <h3 onDblClick={() => props.onBeginRename()}>
              {props.frame.entity.name}
            </h3>
          }
        >
          <FrameNameInput
            name={props.frame.entity.name}
            onCommit={props.onCommitRename}
            onCancel={props.onCancelRename}
          />
        </Show>
        <p class="production-frame__children">
          {props.frame.childCount} children
        </p>
      </header>

      <div class="production-frame__body">
        <FrameMediaPane media={props.frame.latestMedia} />
        <FrameNotesPane notes={props.frame.notes} />
      </div>

      <Show when={props.hiddenChildrenHint}>
        {(hint) => <p class="production-frame__child-hint">{hint()}</p>}
      </Show>

      <span
        class="resize-handle"
        aria-hidden="true"
      />
    </article>
  )
}


// A newly created frame opens straight into this, so naming is part of the
// creation gesture rather than a second trip to the inspector.
function FrameNameInput(props: {
  name: string
  onCommit: (name: string) => void
  onCancel: () => void
}) {
  let input: HTMLInputElement | undefined

  createEffect(() => {
    input?.focus()
    input?.select()
  })

  function commit(): void {
    const value = input?.value.trim() ?? ''
    if (value === '') {
      props.onCancel()
      return
    }
    props.onCommit(value)
  }

  return (
    <input
      ref={input}
      class="production-frame__name-input"
      type="text"
      value={props.name}
      aria-label="Frame name"
      // The card below is a drag handle and the canvas listens for tool keys;
      // neither should see what happens inside the field.
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()

        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        }

        if (event.key === 'Escape') {
          event.preventDefault()
          props.onCancel()
        }
      }}
      onBlur={commit}
    />
  )
}

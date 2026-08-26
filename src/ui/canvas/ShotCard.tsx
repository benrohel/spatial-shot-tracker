import { For, Show, createEffect } from 'solid-js'
import type { CardDensity } from '../../canvas/canvas-lod'
import type { ProductionEntity } from '../../domain/entities'
import type { ProductionFrame } from './frame-types'

// The flat shot card (docs/10-sequence-pages.md). The creative minimum —
// thumbnail, name, status colour, artist, latest note — and nothing else
// until the card is selected or the zoom is close: then tasks and versions
// appear as content inside the card, never as canvas items.

export function statusLabel(status: ProductionEntity['status']): string {
  return status
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

function initialOf(name: string | undefined): string {
  const trimmed = name?.trim()
  return trimmed === undefined || trimmed === '' ? '?' : trimmed[0].toUpperCase()
}

// The last vNNN in a version name is the one that counts ("layout_v003" →
// "v003"), matching the series rule in domain/naming.ts. A version with no
// number falls back to its full name.
function versionNumberOf(name: string): number {
  const match = [...name.matchAll(/v(\d+)/gi)].at(-1)
  return match === undefined ? -1 : Number.parseInt(match[1], 10)
}

function latestVersionSuffixFor(
  task: ProductionEntity,
  versions: ProductionEntity[],
): string | null {
  let latest: ProductionEntity | null = null
  let latestNumber = -1

  for (const version of versions) {
    if (version.parentId !== task.id) {
      continue
    }
    const number = versionNumberOf(version.name)
    if (latest === null || number > latestNumber) {
      latest = version
      latestNumber = number
    }
  }

  if (latest === null) {
    return null
  }

  const match = [...latest.name.matchAll(/v(\d+)/gi)].at(-1)
  return match === undefined ? latest.name : `v${match[1]}`
}

export function ShotCard(props: {
  frame: ProductionFrame
  density: CardDensity
  isSelected: boolean
  isDragging: boolean
  isRenaming: boolean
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
  const latestNote = () => props.frame.notes[0] ?? null
  const poster = () => {
    const media = props.frame.latestMedia
    if (media === null) {
      return null
    }
    return media.kind === 'video' ? (media.posterUrl ?? null) : media.url
  }

  return (
    <article
      class={`shot-card shot-card--${props.frame.entity.status} shot-card--${props.density}`}
      classList={{
        'shot-card--selected': props.isSelected,
        'shot-card--dragging': props.isDragging,
      }}
      style={{
        left: `${props.frame.item.x}px`,
        top: `${props.frame.item.y}px`,
        width: `${props.frame.item.width}px`,
        height: `${props.frame.item.height}px`,
        'z-index': props.isSelected ? 10 : 1,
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
      <div class="shot-card__status-edge" aria-hidden="true" />

      <div class="shot-card__thumb">
        <Show
          when={poster()}
          fallback={<span class="shot-card__thumb-empty">No media</span>}
        >
          {(url) => (
            <img
              src={url()}
              alt={props.frame.latestMedia?.label ?? props.frame.entity.name}
              loading="lazy"
              draggable={false}
            />
          )}
        </Show>
        {/* Far density shows the name over the thumb, poster-style. */}
        <span class="shot-card__thumb-name">{props.frame.entity.name}</span>
      </div>

      <div class="shot-card__body">
        <div class="shot-card__topline">
          <Show
            when={props.isRenaming}
            fallback={
              <h3 onDblClick={() => props.onBeginRename()}>
                {props.frame.entity.name}
              </h3>
            }
          >
            <CardNameInput
              name={props.frame.entity.name}
              onCommit={props.onCommitRename}
              onCancel={props.onCancelRename}
            />
          </Show>
          <span class="shot-card__status">
            {statusLabel(props.frame.entity.status)}
          </span>
        </div>

        <div class="shot-card__artist">
          <span class="shot-card__avatar" aria-hidden="true">
            {initialOf(props.frame.entity.assignee)}
          </span>
          <span class="shot-card__artist-name">
            {props.frame.entity.assignee ?? 'Unassigned'}
          </span>
        </div>

        <Show
          when={latestNote()}
          fallback={<p class="shot-card__note shot-card__note--empty">No notes yet</p>}
        >
          {(note) => (
            <p class="shot-card__note">
              <b>{note().author}</b> · {note().body}
            </p>
          )}
        </Show>
      </div>

      {/* Tasks appear on demand; the expansion overflows the fixed footprint
          rather than resizing it, so nothing else on the page moves when a
          card opens. One pill per task, carrying its latest version — the
          status colours the pill, the version says where it stands. */}
      <Show when={props.density === 'expanded'}>
        <div class="shot-card__expansion" onPointerDown={(event) => event.stopPropagation()}>
          <Show
            when={props.frame.tasks.length > 0}
            fallback={<p class="shot-card__expansion-empty">No tasks yet</p>}
          >
            <div class="shot-card__chips">
              <For each={props.frame.tasks}>
                {(task) => (
                  <span class={`shot-card__chip shot-card__chip--${task.status}`}>
                    {task.name}
                    <Show
                      when={latestVersionSuffixFor(task, props.frame.versions)}
                    >
                      {(suffix) => (
                        <span class="shot-card__chip-version">{suffix()}</span>
                      )}
                    </Show>
                  </span>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>
    </article>
  )
}

// A newly created card opens straight into this, so naming is part of the
// creation gesture rather than a second trip to the inspector.
export function CardNameInput(props: {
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
      class="shot-card__name-input"
      type="text"
      value={props.name}
      aria-label="Card name"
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

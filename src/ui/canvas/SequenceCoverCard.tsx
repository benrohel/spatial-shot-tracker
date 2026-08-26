import { For, Show } from 'solid-js'
import type { ProductionStatus } from '../../domain/entities'
import { CardNameInput } from './ShotCard'
import type { ProductionFrame } from './frame-types'

// The overview's card: a sequence as a cover — poster, roll-up status bar,
// counts. Zoom out *is* the status report (docs/10-sequence-pages.md).
// Double-click (or the open affordance) enters the sequence's page.

const segmentOrder: ProductionStatus[] = [
  'approved',
  'in-progress',
  'review',
  'blocked',
  'not-started',
]

export function SequenceCoverCard(props: {
  frame: ProductionFrame
  isSelected: boolean
  isDragging: boolean
  isRenaming: boolean
  onOpen: (sequenceId: string) => void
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
  const poster = () => {
    const media = props.frame.latestMedia
    if (media === null) {
      return null
    }
    return media.kind === 'video' ? (media.posterUrl ?? null) : media.url
  }

  const segments = () => {
    const counts = props.frame.summary?.statusCounts ?? {}
    return segmentOrder
      .map((status) => ({ status, count: counts[status] ?? 0 }))
      .filter((segment) => segment.count > 0)
  }

  const countsLine = () => {
    const summary = props.frame.summary
    if (summary === null) {
      return ''
    }
    return `${summary.shotCount} shots · ${summary.taskCount} tasks · ${summary.versionCount} versions`
  }

  return (
    <article
      class="sequence-cover"
      classList={{
        'sequence-cover--selected': props.isSelected,
        'sequence-cover--dragging': props.isDragging,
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
        event.stopPropagation()
        if (event.shiftKey) {
          props.onToggleSelect(props.frame.entity.id)
        }
      }}
      onDblClick={(event) => {
        event.stopPropagation()
        props.onOpen(props.frame.entity.id)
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
      <div class="sequence-cover__poster">
        <Show
          when={poster()}
          fallback={<span class="sequence-cover__poster-empty">No media</span>}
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
        <button
          type="button"
          class="sequence-cover__open"
          title="Open sequence — ]"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            props.onOpen(props.frame.entity.id)
          }}
        >
          Open →
        </button>
      </div>

      <div class="sequence-cover__body">
        <Show
          when={props.isRenaming}
          fallback={
            <h3 onDblClick={(event) => {
              event.stopPropagation()
              props.onBeginRename()
            }}>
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

        <div class="sequence-cover__rollup" role="img" aria-label="Status roll-up">
          <For each={segments()}>
            {(segment) => (
              <span
                class={`sequence-cover__segment sequence-cover__segment--${segment.status}`}
                style={{ 'flex-grow': segment.count }}
              />
            )}
          </For>
        </div>

        <p class="sequence-cover__counts">{countsLine()}</p>
      </div>
    </article>
  )
}

import { For, Show } from 'solid-js'
import type { EntityNote } from '../../domain/notes'

function shortNoteDate(createdAt: string): string {
  const date = new Date(createdAt)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function FrameNotesPane(props: { notes: EntityNote[] }) {
  function handleWheel(
    event: WheelEvent & { currentTarget: HTMLDivElement },
  ): void {
    const pane = event.currentTarget

    if (pane.scrollHeight > pane.clientHeight) {
      event.stopPropagation()
    }
  }

  return (
    <div class="production-frame__notes" onWheel={handleWheel}>
      <Show
        when={props.notes.length > 0}
        fallback={<p class="production-frame__notes-empty">No notes yet</p>}
      >
        <For each={props.notes}>
          {(note) => (
            <div class="production-frame__note">
              <div class="production-frame__note-meta">
                <span class="production-frame__note-author">{note.author}</span>
                <span class="production-frame__note-date">
                  {shortNoteDate(note.createdAt)}
                </span>
              </div>
              <p class="production-frame__note-body">{note.body}</p>
            </div>
          )}
        </For>
      </Show>
    </div>
  )
}

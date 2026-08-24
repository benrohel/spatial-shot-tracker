# Comments & Presence

The canvas is where production is organised; comments are where it is discussed.
The target feel is **Slack inside Figma**: threaded, instant, unread-aware,
keyboard-driven — and anchored to a shot, a task, or a single frame of a version.

`comment` already exists in `CanvasItemType`. This gives it a payload and a life.

## What "feels like Slack" means here

- Threads, not a flat log. A comment opens a thread; replies land under it.
- Sending is **optimistic and instant** — the message renders the moment you hit
  Enter, with a pending state, and retries itself on failure.
- Unread state is first-class: a dot for unread, a badge for mentions, and both
  roll up the hierarchy.
- A persistent thread pane on the right, and an **Activity inbox** listing every
  thread you are in, filterable to the current selection or project.
- Presence you can see: avatars in the top bar, live cursors, "typing…".
- Keyboard first: `C` place, `Enter` post, `Shift+Enter` newline, `E` resolve,
  `⌘K` jump to a thread, `⌥↑/↓` walk unread threads and fly the viewport to each.

## Anchors

A thread is anchored, not merely positioned. Three anchor kinds:

- **Entity pin** — anchored to a production entity; moves when its frame moves,
  survives re-layout. The default when you click a frame with `C`.
- **Region** — a rect on an entity's media, in normalised media coordinates, so
  it survives resolution changes. Drag with `C` over a version's media pane.
- **Timecode** — a region plus a frame number on a video version. This is the
  VFX-specific one: "frame 1042, the edge matte pops". Placing it pauses the
  player and stamps the current frame, using the frame domain defined in
  `docs/08-media-and-review.md`. Threads anchored this way appear as markers on
  the review player's scrub bar.
- A thread with no entity is a **loose pin** in world space, for map-level
  discussion.

## Data model

```
CommentThread {
  id, anchor: { entityId?, x, y, mediaRect?, mediaFrame? },
  status: 'open' | 'resolved',
  participantIds, createdAt, resolvedAt?,
  messages: CommentMessage[]
}
CommentMessage { id, threadId, authorId, body, mentions[], createdAt, editedAt?, pending? }
```

- Threads live in the **canvas/collaboration layer**, never in the production
  entity store. They reference `entityId`; they do not extend `ProductionEntity`.
- This forces `CanvasItem` to become a discriminated union with per-type
  payloads (`production-frame` | `note` | `image` | `arrow` | `group` | `comment`)
  instead of today's single flat shape. Do that refactor before building comments.
- Read state is per-user and separate from thread content, so it can stay local
  until there is a backend.

## Comments under semantic zoom

Pins must not litter the map at low zoom.

- Below a frame's reveal threshold, its threads **cluster** into a single count
  badge on the nearest visible ancestor: "12 · 3 unread".
- At reveal, pins fade in with the frame (same cross-fade window as the tier).
- Clicking a cluster zooms to the tightest rect containing its threads.
- Resolved threads hide by default, behind a "show resolved" toggle.

## Panel

The right panel becomes tabbed: **Inspector · Comments · Activity**.

- Comments tab: threads for the current selection, newest first, open above
  resolved. Selecting a thread highlights its pin; selecting a pin scrolls the
  thread into view. One selection model, two views.
- Activity tab: every thread in the project, filtered by unread / mentions / mine.
- Composer supports `@mention` (autocomplete over project members) and paste of
  an image, which becomes an attachment rather than a new canvas item.

## Resolution & notifications

- Resolve collapses the thread and greys the pin; reopening restores it.
- A mention marks the thread unread for the mentioned user and badges every
  ancestor frame up to the project.
- Status changes on an entity post a **system message** into that entity's thread
  ("Ben moved SH_0100 to Review"), which is what makes the canvas read like a
  channel rather than a comment box.

## Presence

- Cursors and selection halos per user, coloured by a stable per-user hue,
  interpolated between updates so they glide rather than teleport.
- Avatars in the top bar; clicking one follows that user's viewport.
- Presence is ephemeral state — never persisted, never in the undo stack.

## Backend path

- All of the above runs against a local mock store first, with a simulated second
  user so the multiplayer feel is testable before any server exists.
- The eventual transport is Yjs for threads (CRDT text, offline-safe) plus an
  awareness channel for presence, behind the same adapter seam as production
  data. Nothing in the UI imports the transport directly.
- Offline: posts queue locally and flush on reconnect; the pending state in the
  message model already covers the UI for it.

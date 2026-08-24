# MVP Roadmap

The ordering is deliberate: **the product is the interface**, so interaction,
media, comments, and responsiveness come before persistence and backends. Every
phase below ships something a user can feel.

## Phase 1: Local prototype — done (uncommitted)

- SolidJS app shell, tree sidebar, inspector panel
- Infinite canvas: pan, wheel zoom, marquee select, drag, resize
- Typed frames with media pane and notes pane
- Semantic zoom via per-tier thresholds, with "N shots — zoom in" roll-ups
- Containment invariant (`expandParentsToFit`) + quick layout (align, distribute, grid)
- Mock production, media, and note data; 45 passing unit tests

Immediate cleanup: unused `capturePointer` breaks `bun run typecheck`
(`src/ui/InfiniteCanvas.tsx:139`), and none of this work is committed yet.

Step-level breakdown for every phase below lives in
`docs/09-implementation-plan.md`.

## Phase 2: Interaction shell

The Figma-like toolbar and the gestures around it. Detail in
`docs/04-interaction-model.md`.

- `CanvasItem` becomes a discriminated union with per-type payloads
- Tool state machine replaces the pan/select mode toggle
- Floating toolbar + contextual selection toolbar (promoting `QuickLayoutOverlay`)
- Typed entity creation, context-typed by the frame under the pointer
- Note, image, arrow, group artifacts
- Command stack with inverses: undo/redo across canvas and production ops
- Keyboard map, hierarchy walk (`Enter`/`Esc`/`Tab`), `⌘K` command palette
- Snapping and spacing guides

Exit criteria: a user can build a project from empty canvas to versions using
only the toolbar and keyboard, and undo all of it.

## Phase 3: Responsiveness pass

Runs against Phase 2's larger surface. Detail in `docs/07-responsiveness.md`.

- Drag on the compositor, single store commit on release
- rAF-batched pointer handling with coalesced events
- Viewport ∩ tier virtualization, cheap frames below a pixel size
- Tier cross-fade replacing threshold pops
- Dev perf overlay + reducer benchmarks in `bun test`

Exit criteria: 60fps drag and pan on a 2,000-frame fixture, with the tests that
prove it.

## Phase 4: Media & review player

The differentiator, and a prerequisite for timecode comments. Detail in
`docs/08-media-and-review.md`.

- `MediaItem` gains a frame domain (fps, frameCount, startFrame, timecode) with
  tested conversions, including 23.976 and 29.97 drop-frame
- `PlaybackController`: frame-accurate play, step, seek, in/out, loop, shuttle
- Video element pool and playback caps, so canvas media scales
- Drop a file on a version to attach it, on a task to cut the next version
- Review player: playlist, scrub bar with comment markers, status actions
- Comparison mode: side-by-side, wipe, difference, blend, hold-to-flash
- Two sources into one WebGL canvas on a single presentation clock
- `unsupported — needs proxy` state for formats the browser cannot decode

Exit criteria: two versions of a shot can be compared frame-locked, stepped a
frame at a time, with the frame number and timecode correct on both.

## Phase 5: Comments & presence (local)

Detail in `docs/05-comments-and-presence.md`.

- Comment threads: entity pin, media region, and video timecode (built on Phase 4)
- Thread pane and activity inbox in a tabbed right panel
- Unread and mention state, rolling up the hierarchy
- Optimistic posting with pending/retry states
- Pin clustering under semantic zoom, and markers on the review scrub bar
- Simulated second user, so the multiplayer feel is testable with no server

## Phase 6: Visual language pass

- Token audit, dark theme, frame anatomy per tier
- Status colour semantics and parent roll-up bars
- Motion tokens and `prefers-reduced-motion`
- Accessibility: focus rings on frames, contrast, screen-reader labels

Phases 5 and 6 can run in parallel; they touch different files.

## Phase 7: Persistence

- Canvas item store and production entity store persisted separately
- Save/load canvas state; SQLite or JSON
- Comment threads and read state persisted
- Migration story for the `CanvasItem` union

## Phase 8: Backend abstraction

- `ProductionBackendAdapter` and `MediaAdapter` interfaces
- Mock adapters (promoting today's mock data)
- Aquarium adapter stub; proxy/transcode requests live behind `MediaAdapter`
- Optimistic commands reconcile through the adapter; UI imports none of it

## Phase 9: Collaboration

- Yjs document for canvas items and comment threads
- WebSocket presence: cursors, selection halos, follow-a-user
- Synced review sessions: one user drives the review player, others follow
  frame-for-frame
- Conflict handling for the containment invariant under concurrent edits

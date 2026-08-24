# Canvas UX

The user explores the production tree by zooming.

Zoomed out:

- show projects/sequences

Medium zoom:

- reveal shots inside sequences

Close zoom:

- reveal tasks inside shots

Very close:

- reveal versions, publishes, thumbnails, notes, review links

All production entities are represented as typed frames.
Users can freely arrange frames, images, notes, and arrows.

## Spatial rules

- A child frame never lies outside its parent frame (shot in sequence, task in shot, version in task).
- The invariant is kept by growing parents, never by blocking children: drag or resize a child past the edge and the parent — and all its ancestors — auto-expands to contain all children plus insets.
- Manually shrinking a parent is clamped so it still contains its children's bounding box plus insets.
- Insets reserve the frame's top region for header, media, and notes; children live below it (`frameChildInsets` in `src/canvas/canvas-geometry.ts`).
- Quick-layout primitives (pure functions, UI later): align (left, center-x, right, top, center-y, bottom), distribute with even gaps along x or y, and grid arrange (rows x columns, overflow continues in extra rows).

## Semantic zoom is a window, not a switch

- Each tier has a reveal scale (`zoomThresholdFor`), but it fades across ±15% of
  that scale instead of popping, and mounts before the fade starts.
- A frame whose children are still hidden shows the roll-up instead: child count,
  aggregated status bar, unread comment badge.
- `[` / `]` step the viewport one tier out or in, so "show me the shots" is a
  keystroke rather than a scroll.

## Creation happens on the canvas

- The toolbar creates typed entities in place, and the type it offers is derived
  from the frame under the pointer — a project accepts sequences, a sequence
  accepts shots, and nothing else is offered.
- Visual drags never reparent. Moving a frame into a foreign parent is a visual
  move until the user explicitly confirms a reparent.
- See `docs/04-interaction-model.md`.

## Media on the canvas

- A frame shows a poster until it passes the media reveal threshold; above it,
  a real player mounts from a shared pool, muted, capped to a few at a time.
- Selecting a version and pressing `R` opens the review player over the canvas;
  comparison mode is two versions on one presentation clock.
- See `docs/08-media-and-review.md`.

## The comment layer

- Comment threads anchor to an entity, to a region of its media, or to a single
  frame of a version, and cluster into a badge on the nearest visible ancestor
  when their own frame is not revealed.
- See `docs/05-comments-and-presence.md`.

## Related

- `docs/04-interaction-model.md` — toolbar, tools, selection, keyboard, undo
- `docs/05-comments-and-presence.md` — comments, presence, activity
- `docs/06-visual-language.md` — frame anatomy, status colour, motion
- `docs/07-responsiveness.md` — performance budgets and rendering rules
- `docs/08-media-and-review.md` — video playback, review player, comparison mode

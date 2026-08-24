# Responsiveness

"Extremely responsive" is a measurable claim, so it gets numbers, an
architecture that can hit them, and tests that fail when it does not.

## Budgets

Measured on a reference project of **2,000 frames** (≈ 12 sequences × 20 shots ×
4 tasks × 2 versions) on a 2021-class laptop:

| Interaction | Budget |
| --- | --- |
| Pointer → paint while dragging / panning / zooming | ≤ 16ms, sustained 60fps |
| Tool click → item on canvas | ≤ 50ms |
| Selection change → chrome updated | ≤ 50ms |
| Comment posted → visible in thread | ≤ 50ms (optimistic; network is irrelevant) |
| Tier reveal (semantic zoom) | no dropped frame during the cross-fade |
| Cold load → interactive canvas | ≤ 1s |
| Any store reducer over 2,000 items | ≤ 4ms |

Nothing in the interactive path may await a promise.

## Where the current build will break these

Grounded in today's code, not hypothetical:

- `handleFramePointerMove` calls `onMoveEntities` on **every pointermove**, and
  `applyMoveEntitiesBy` rebuilds the whole item array and re-runs
  `expandParentsToFit` each time. That is O(n) per event, several times per frame.
- The frame lookup memos (`framesByItemId`, media and notes resolution) recompute
  off the same signal, so a drag re-derives data for frames that did not move.
- Every frame is DOM, including its media and notes panes, so cost scales with
  revealed frames rather than with visible pixels.

## Architecture rules

1. **Drag on the compositor, commit on release.**
   During a drag or resize, apply a CSS transform to the dragged subtree only and
   leave the store untouched. On pointer-up, run one store commit (one undo
   entry). Live parent-expansion is previewed as an outline, not as N store writes.
2. **One commit per animation frame.**
   Pointer handlers write to a mutable gesture buffer; a single rAF loop reads it
   and updates the transform. Use `getCoalescedEvents()` so high-rate pointers do
   not multiply work.
3. **Transform-only viewport.** Pan and zoom already move a single
   `translate/scale` layer — keep it that way. Nothing in the world layer may
   depend on scroll position or trigger layout on pan.
4. **Virtualize by viewport ∩ tier.** `visibleFrameItemIds` is the right idea;
   it must cull by intersection with the viewport rect *and* by tier threshold,
   with a small margin so entering frames are already mounted.
5. **Cheap frames when small.** Below a per-tier pixel size, a frame renders as a
   flat card — no media element, no notes pane, no shadow. Media elements only
   exist for frames above the media threshold, and are torn down when they leave.
6. **Fine-grained reactivity.** Per-frame derived data is memoised per frame id,
   not rebuilt from a whole-collection memo, so moving one frame invalidates one
   frame.
7. **Escape hatch, measured not guessed.** If revealed frames exceed the DOM
   budget, render the far tiers into a single canvas layer as plain rects and
   keep DOM only for the near tier. Only build this once instrumentation shows
   it is needed.

## Semantic zoom without jank

- Reveal is a **window**, not a threshold: a tier fades in across ±15% of its
  scale, so continuous zoom never pops.
- Mount ahead of the fade so no frame appears mid-animation.
- The fade animates `opacity` only — never `filter`, `box-shadow`, or layout.

## Network never blocks

- Every mutation is optimistic with a stored inverse; the adapter reconciles
  afterwards and rolls back on rejection.
- Loads are progressive: the project and sequence tiers render first, deeper
  tiers stream in and are placed by `deriveNestedCanvasLayout` as they land.
- Media thumbnails are lazy and decoded off the main thread (`decoding="async"`).
- Video elements come from a shared pool with playback caps; the media-specific
  budgets live in `docs/08-media-and-review.md`.

## Instrumentation

- A dev-only overlay (`⌥⇧D`): fps, dropped frames in the last second, mounted
  frames, revealed tier, last commit cost.
- Long-task and gesture-latency marks via `performance.measure`, so regressions
  are visible in a trace rather than by feel.

## Regression tests

- Reducer benchmarks in `bun test`: `applyMoveEntitiesBy`, `applyResizeItemBy`,
  and `applyArrangeEntities` over a generated 2,000-item fixture, asserting the
  4ms budget.
- A culling test: given a viewport rect and scale, `visibleFrameItemIds` returns
  only the expected ids — the guard that keeps virtualization honest.
- A gesture test: a synthetic 60-event drag produces exactly **one** store commit.

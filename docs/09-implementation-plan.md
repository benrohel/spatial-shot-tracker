# Implementation Plan

`docs/03-mvp-roadmap.md` says what ships in what order. This says how — a
sequence of PR-sized steps, each with the files it touches and the check that
proves it landed.

## Working agreements

- One step = one branch = one review. If a step exceeds ~400 changed lines, split it.
- Every step lands with `bun run typecheck` clean and `bun test` green. No exceptions.
- Pure logic gets tests; UI gets a manual check listed in the step.
- Any step touching the canvas render or drag path reports the perf overlay
  numbers before and after (once step B1 exists).
- Half-built surfaces sit behind a flag in `src/ui/flags.ts` rather than on a
  long-lived branch.
- Roles from `.agents/`: architect owns Track 0, frontend owns A/C/D/E, qa owns
  the fixtures and benchmarks in Track B, reviewer gates every step.

## Critical path

```
0.1 → 0.2 → 0.3 → 0.4 → A1 → A2 → (A3…A7)
                    └──→ B1 → B2 → B3
C1 → C2 ─────────────────────────→ C3 → C4 → C6 → C7
D1 ──────────────────────────────────────→ D2 → D3
```

`C1`, `C2`, and `D1` are pure modules with no UI dependency — they can be built
in parallel with Track 0 by anyone, at any time. Everything else is ordered.

## Track 0 — Unblock (do first, in order) — **done**

Landed on `canvas-foundation`: b12f202, cce72b2, ba070c9, b06e88b.

**0.1 — Green the build and commit Phase 1** · S · done
- `src/ui/InfiniteCanvas.tsx`: delete unused `capturePointer` (line 139).
- Commit the ~4,900 untracked lines on a branch.
- Done when: `bun run typecheck` exits 0, working tree clean.

**0.2 — Split `InfiniteCanvas.tsx`** · M · *no behaviour change* · done
- 1,129 lines becomes: `ui/canvas/InfiniteCanvas.tsx` (viewport + gestures),
  `ui/canvas/ProductionFrameCard.tsx`, `FrameMediaPane.tsx`, `FrameNotesPane.tsx`,
  `SelectionMarquee.tsx`, and `canvas/canvas-lod.ts` (`zoomThresholdFor`,
  `frameDepthFor`, `frameZIndexFor`, `childFrameTypeFor`, `minimumSizeFor`).
- Done when: 45 tests still pass, canvas behaves identically, no file over 400 lines.
- Landed at 308 lines for the component; `canvas-gestures.ts` is 494 and stays
  that way until B2 rewrites the drag path.

**0.3 — `CanvasItem` becomes a discriminated union** · M · done
- `canvas/canvas-types.ts`: `production-frame | note | image | arrow | group | comment`,
  each with its own payload; shared `Rect` fields stay flat so `canvas-geometry`
  is untouched.
- Update `canvas-store.ts`, `derive-layout.ts`, and the card components to narrow
  by `type`.
- Tests: reducers preserve non-frame items through move/resize/arrange.
- Done when: a hand-written note item round-trips through the store untouched.
- Blocks: A3, D1.

**0.4 — Command stack** · M · done
- New `src/commands/`: `Command { label, apply(), invert() }`, a stack with
  coalescing, `⌘Z` / `⇧⌘Z` wiring in `App.tsx`.
- Convert `moveEntitiesBy`, `resizeItemBy`, `arrangeEntities` into commands.
- Tests: apply→invert restores the exact item array; a coalesced drag is one entry.
- Blocks: everything that mutates. Do not skip ahead of this.

## Track A — Interaction shell

**A1 — Tool state machine + toolbar** · M · done
- New `ui/toolbar/ToolPill.tsx`; `activeTool` signal replaces `CanvasMode`.
- Delete the `canvas-toolbar` title block and Pan/Select toggle; move zoom into
  the pill and add the `[` / `]` tier stepper.
- Space-hold hand, one-shot vs sticky tools, Escape de-escalation ladder.
- Done when: every gesture in today's build still works, driven by the new tools.
- Landed with the creation and comment tools visible but disabled behind
  `src/ui/flags.ts`, so the pill's shape is real while A2/A3/D2 are pending.

**A2 — Typed creation** · L · done
- `domain/entities.ts`: promote `childFrameTypeFor` to `childEntityTypeFor` +
  `canContain(parent, child)` — one source of truth for legality.
- `commands/create-entity.ts`: writes a `ProductionEntity` and a `CanvasItem`,
  one undo entry, parents expand via existing `expandParentsToFit`.
- `domain/naming.ts`: `nextEntityName(siblings, type)` → `SEQ_040`, `SH_0110`, `v004`.
- Inline title edit on create; blocked cursor + refusal pulse on illegal targets.
- Tests: legality matrix across all type pairs; naming series including gaps.
- Done when: a project can be built from empty canvas to a version, and undone.
- The two stores now share one history through `src/workspace/workspace-store.ts`:
  canvas commands are lifted into a workspace state so creation's two writes
  undo as one act.

**A3 — Note, image, arrow artifacts** · M (needs 0.3) — flip `flags.canvasArtifactTools`
**A4 — Selection upgrades** · M — tier-constrained marquee, `Enter`/`Esc`/`Tab`
hierarchy walk, `Alt`-drag duplicate, arrow-key nudge.
**A5 — Snapping** · M — pure `snapRect(moving, siblings, tolerance)` in
`canvas-geometry.ts` with tests, then guides rendered in the world layer.
**A6 — Explicit reparent** · M — `⌘`-drop, confirm chip, escapee tie-line,
`commands/reparent-entity.ts`.
**A7 — Command palette** · M — `⌘K` over a command registry populated by 0.4.

## Track B — Responsiveness

**B1 — Measure before optimising** · M
- `test/fixtures/large-project.ts`: generates 2,000 entities + derived layout.
- Reducer benchmarks asserting the 4ms budget from `docs/07-responsiveness.md`.
- Dev overlay (`⌥⇧D`): fps, dropped frames, mounted frames, last commit cost.
- Done when: the current build's real numbers are recorded in the PR.

**B2 — Drag on the compositor** · L
- Gesture buffer + single rAF commit loop; `getCoalescedEvents()`.
- Dragged subtree moves by CSS transform; store commits once on pointer-up;
  parent expansion previewed as an outline.
- Test: a synthetic 60-event drag produces exactly one store commit.

**B3 — Culling and cheap cards** · M — viewport ∩ tier with margin, plus flat
rendering below a per-tier pixel size. Test: `visibleFrameItemIds` returns only
expected ids for a given viewport rect and scale.

**B4 — Tier cross-fade** · S — ±15% opacity window, mount before fade.

## Track C — Media & review

**C1 — Frame domain** · M · *pure, start any time*
- `domain/media.ts`: fps, frameCount, startFrame, timecode, proxy ladder, state.
- `frameFromTime`, `timeFromFrame`, `timecodeFromFrame`, `frameFromTimecode`.
- Tests: round-trips at 24, 23.976, 25, 29.97 drop-frame, 60.

**C2 — `PlaybackController`** · L · *headless, start any time*
- State machine: play/pause/step/seek/rate/loop/in-out, frame domain only.
- Tests: in/out clamping, loop wrap, shuttle rates, step-while-playing pauses.

**C3 — Video element pool + canvas pane** · L (needs C2, B3)
- `ui/player/video-pool.ts` (~6 elements), poster-first cards, ≤3 concurrent,
  offscreen pause, `unsupported — needs proxy` state.

**C4 — Inspector player** · M — transport UI bound to C2, `rVFC` frame readout.
**C5 — File drop** · M — drop on version attaches, drop on task cuts the next
version (reuses A2's create command).
**C6 — Review player** · L — `R` to enter, playlist rail, viewport zoom/pan,
scrub bar, notes column, status actions, canvas playback paused on entry.
**C7 — Comparison mode** · L
- Sync math first, pure and tested: frame-lock, timecode-lock, manual offset,
  fps mismatch fallback.
- Then the WebGL two-texture surface: wipe, difference, blend, hold-to-flash.
- `clip-path` fallback with difference disabled.

**C8 — `MediaAdapter` seam** · S — `resolve` / `requestProxy`, mock implementation.

## Track D — Comments & presence

**D1 — Thread model + local store** · M · *pure, start any time*
**D2 — Pins and clusters** · M (needs 0.3, D1, B3 for LOD)
**D3 — Thread popover + optimistic composer** · M
**D4 — Right panel tabs + activity inbox + unread rollup** · L
**D5 — Scrub-bar markers** · S (needs C6)
**D6 — Simulated second user** · M — presence and remote posts with no server.

## Track E — Visual language (parallel with D)

**E1** token audit + dark theme · **E2** frame anatomy + status roll-up bars ·
**E3** motion tokens + `prefers-reduced-motion` · **E4** accessibility pass.

## After

Phases 7–9 in `docs/03-mvp-roadmap.md` — persistence, adapters, Yjs — are
sequenced there and do not need task breakdown until Track C and D land, since
their shape depends on what those tracks settle on.

## Next step

A3 (note, image, arrow artifacts) or A4 (selection upgrades). C1, C2 and D1
remain available to run in parallel.

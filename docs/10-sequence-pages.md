# Sequence Pages

The nested-frame canvas works, but it reads as a document, not a space: the
hierarchy does all the talking, shots cannot breathe, and every card carries
too much. This doc replaces the *presentation* model — **a page is a
sequence** — while the domain model, the command stack, and the two-store
workspace survive untouched.

It supersedes the spatial rules and reveal-tier sections of
`docs/02-canvas-ux.md` at shot level and slots into Phase 2 of
`docs/03-mvp-roadmap.md` (the interaction shell) as steps S1–S5.

## The model shift

**Hierarchy becomes navigation, not geometry.**

- A **page** is a sequence. Shots are first-level, free-moving items on their
  page. No sequence frame is drawn around them.
- The **overview** is the project's page: sequences render as cover cards
  (poster, status roll-up, counts). Entering one opens its page.
- **Tasks and versions stop being canvas items.** They render *inside* the
  shot card, on demand (selection / deep zoom), as DOM — never as nested
  rects with their own positions.
- A shot cannot leave its page by dragging. Changing sequence is an explicit
  **Move to…** command. The containment invariant does not need geometry to
  enforce it any more — the page boundary *is* the invariant.
- The card carries the creative minimum: **thumbnail, name, status colour,
  artist, latest note**. Everything else lives in the inspector or the
  expanded card.

What this retires from the hot path: `expandParentsToFit` on every move,
`frameChildInsets`, deep-nesting z-index bands, and the "N shots — zoom in"
roll-up hint. What it keeps: both stores, the command stack, typed creation,
quick layout, marquee, the gesture system.

## Data model changes (small, deliberate)

- `ProductionEntity` gains `assignee?: string`. The card's "artist" line
  reads it; mock data populates it. (Aquarium later maps its user refs here.)
- `CanvasItemBase` gains `pageId?: string`:
  - a `ProductionFrameItem` for a **shot** derives its page from
    `entity.parentId` and never stores it;
  - freeform artifacts (note, image, arrow, group) store the page they were
    drawn on. `pageId === undefined` is legal only during migration.
- Frame item coordinates become **page-local**. Two pages may both have a
  shot at (0, 0); nothing is global except the overview.
- Only shots (and, on the overview, sequences) get canvas items. Task and
  version entities no longer receive items — `deriveNestedCanvasLayout`'s
  recursive measuring goes with them.

## Card density replaces reveal tiers

`canvas-lod.ts` is re-targeted rather than deleted:

```
export type CardDensity = 'far' | 'default' | 'expanded'

cardDensityFor(scale, isSelected):
  scale < 0.45          → 'far'       // thumb + status colour + name
  otherwise             → 'default'   // + artist, latest note
  isSelected || > 1.4   → 'expanded'  // + task chips, version chips
```

`zoomThresholdFor`, `hiddenChildrenHintFor`, `frameDepthFor` and the tier
band z-index retire at page level. `tierSteps` collapses to three stops that
`[` / `]` walk: **overview → page (zoom-to-fit) → selected card expanded**.
The keyboard story gets simpler and better.

## Step S1 — Page model and navigation

The skeleton, behind `flags.sequencePages` so `main` stays shippable.

- New `src/workspace/view-store.ts`: `activePageId: string | null` (null =
  overview), `enterPage(sequenceId)`, `exitToOverview()`. **Navigation is
  view state, not history** — it never enters the command stack.
- `App.tsx`: sidebar's Hierarchy section becomes **Pages** — the sequence
  list with an active highlight, plus "Project overview" at the bottom. The
  tree view survives behind the flag for now.
- `InfiniteCanvas`: `productionFrames` filters to the active page — shots
  whose `parentId === activePageId` (or sequences when on the overview).
  `visibleFrameItemIds` drops its tier test; visibility is viewport ∩ page.
- Breadcrumb in the top bar: `Aurora / SEQ 010 — Arrival`.
- `[` / `]` map to exit/enter page (enter uses the selected sequence, else
  the one nearest viewport centre).

*Exit criteria:* switching pages swaps the shot set with no cross-page
bleed; `[` / `]` walk overview ↔ page; undo never changes the active page.

## Step S2 — The flat shot card

- `ProductionFrameCard` is rebuilt as `ShotCard`: fixed footprint per
  density (no per-card resize — the resize handle and `applyResizeItemBy`
  stay for artifacts only). Thumbnail on top, 3px status edge, name +
  status text, assignee row, latest-note line (`notes[0]`, truncated).
- Expanded density renders task chips and version chips from the entity
  children *as DOM inside the card* — a lookup, not canvas items.
- `derive-layout.ts` becomes `deriveSequencePageLayout(sequenceId,
  entities, existingItems)`: grid-places only shots **missing** an item, so
  manual positions are sticky and a newly created shot still lands
  somewhere sensible. `measureFrameNode` recursion is deleted.
- Move reducer: `applyMoveEntitiesBy` drops the `expandParentsToFit` call —
  a move is now just a translate of the selected shots (and any attached
  artifacts). This is most of the Phase 3 perf problem gone for free.

*Exit criteria:* a page of 20 shots reads like the mock — thumbs, colour,
one line of note; select or zoom in and tasks/versions appear on the card;
drag never grows a parent because there is no parent to grow.

## Step S3 — The overview page

- `SequenceCoverCard`: poster (latest media of the sequence's tree, reusing
  `findLatestMediaForEntity`), segmented status roll-up bar aggregated from
  descendant tasks, shot/task/version counts. Unread badge is a placeholder
  until comments land.
- Enter transitions: clicking a cover (or `]`) flies the viewport, swaps
  pages at the end of the fly. `--motion-fly` from `docs/06-visual-language.md`.
- Overview layout: covers grid-placed by `deriveSequencePageLayout` with
  sequence-sized cards; they are movable like anything else.

*Exit criteria:* zoom out is a status report; each cover's bar matches its
tasks; entering and leaving a sequence keeps your bearings.

## Step S4 — Creation and Move to…

- `creationTargetAt` simplifies: on a sequence page the target parent *is
  the page* — empty canvas creates a **shot**; on the overview it creates a
  **sequence**. `canContain` stays the single source of truth; the
  point-in-frame walk goes. The frame tool stops needing a blocked cursor
  state on pages (there is nowhere illegal to click).
- Tasks and versions are created from the expanded card ("+ task", "+
  version" affordances) or the inspector — `createEntityCommand` unchanged,
  minus the canvas item.
- **Move to…**: dragging a shot onto a page row in the sidebar, or a
  context action, runs `reparentEntityCommand(shotId, sequenceId)` — one
  command, one undo entry: rewrites `entity.parentId` and re-places the
  item on the destination page via `deriveSequencePageLayout`. The confirm
  chip from `docs/04-interaction-model.md` guards the drop.

*Exit criteria:* build a sequence of shots with only the mouse on the page;
move a shot between sequences and undo it as one act.

## Step S5 — Freeform artifacts on pages

- Flip `flags.canvasArtifactTools`. Notes, arrows and groups write
  `pageId`; they render only on their page and move with a shot when
  attached via `entityId`.
- Group gets a visible title chip. "Group = playlist / saved selection" is
  deferred to the review-player phase, but the `memberIds` it needs are
  already in `GroupItem`.

*Exit criteria:* a sticky, an arrow with a label, and a named lasso group
survive page switches and undo, and never appear on another page.

## Tests

- `derive-layout.test.ts` rewrites for per-page placement and sticky
  overrides (missing-items-only).
- `canvas-store` containment cases become **page-scoping** cases: a move
  never mutates items on another page; reducers stay O(selection), not O(n)
  — keep the 2,000-item benchmark, it should get faster.
- `workspace-store.test.ts` adds `reparentEntityCommand` round-trips and
  asserts navigation stays out of history.
- New `canvas-lod` tests for `cardDensityFor` boundaries.
- The mock data gains `assignee` values and a second sequence's worth of
  positioned shots so page switching is exercised.

## What to update, what to retire

| File | Fate |
| --- | --- |
| `domain/*`, `commands/command-stack.ts` | untouched |
| `workspace/workspace-store.ts` | + `reparentEntityCommand`; create drops item for task/version |
| `canvas/canvas-types.ts` | + `pageId` on base |
| `canvas/canvas-store.ts` | reducers lose `expandParentsToFit`; gain page scoping |
| `canvas/canvas-geometry.ts` | `expandParentsToFit`, `frameChildInsets` retire with the last nested caller |
| `canvas/canvas-lod.ts` | reveal tiers → card densities + 3-stop ladder |
| `canvas/derive-layout.ts` | nested measurer → per-page placer |
| `ui/canvas/canvas-creation.ts` | deepest-frame walk → page-typed target |
| `ui/canvas/ProductionFrameCard.tsx` | → `ShotCard` + `SequenceCoverCard` |
| `ui/canvas/InfiniteCanvas.tsx` | page filter, breadcrumb, density wiring |
| `App.tsx` | Pages sidebar, view-store wiring |
| `docs/02`, `docs/03`, `docs/09` | annotate superseded sections, link here |

Sequencing note: S1 and S2 are the risky, load-bearing steps and are worth
doing in that order on the flag; S3–S5 are additive. Land the Phase 1
cleanup first (commit the prototype, fix `bun run typecheck`) so this work
starts from a green tree.

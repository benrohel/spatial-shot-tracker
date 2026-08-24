# Visual Language

The canvas is dense, spatial, and looked at for hours. The visual system exists
to make **type, status, and hierarchy readable at a glance and at any zoom** —
not to decorate.

## Principles

- **The canvas is the interface.** Chrome is quiet, floating, and retreats when
  nothing is selected.
- **Type is legible before text is.** A frame's kind must be identifiable from
  its silhouette, tint, and header alone at 20% zoom, where labels are unreadable.
- **Status is colour; type is form.** Never overload one channel with both.
- **Density over whitespace.** This is a working tool; a shot card should carry
  thumbnail, status, assignee, version count, and unread badge without crowding.

## Theme

- Both themes ship. The token set in `src/index.css` stays the contract; dark is
  a second `:root` block under `prefers-color-scheme` plus an explicit override,
  never a filter.
- Dark is the default for the canvas surface in review contexts, since media
  reads better against it.
- Every colour used by canvas frames must exist as a token. No literal hex in
  component CSS.

## Frame anatomy

Each typed frame is the same skeleton at four densities:

```
┌───────────────────────────────┐
│ ▸ type chip   name    status  │  header  — always visible
│ ┌───────────┐  metadata rows  │  media + meta — from the tier's threshold
│ │ thumbnail │  assignee, due  │
│ └───────────┘  notes preview  │
│  · · children region · · ·    │  children — below frameChildInsets.top
└───────────────────────────────┘
```

- Header height is constant in **screen** pixels within a tier, so headers stay
  readable while the frame scales.
- Type chip: project ▣, sequence ▤, shot ▦, task ◆, version ⬡ — a stable glyph
  plus a per-type accent on the left edge.
- Depth reads through elevation, not borders: each nested tier gets a slightly
  lighter surface and a tighter shadow, so containment is visible without
  counting outlines.

## Status semantics

Fixed mapping, used everywhere — pill, sidebar dot, frame edge, tree row:

| Status | Role |
| --- | --- |
| `not-started` | neutral / muted |
| `in-progress` | accent (the brand teal already in tokens) |
| `review` | attention (amber) |
| `approved` | success (green) |
| `blocked` | danger (red) |

- Never encode status by colour alone: pills carry a glyph, and the tree carries
  the word.
- A parent aggregates children's statuses into a thin segmented bar in its
  header — the "how is this sequence doing" read, without zooming in.

## Typography

- One family (the existing `--sans` stack), three sizes on canvas: title,
  metadata, micro. Frame text never scales below ~11px on screen — under that,
  the tier should be collapsed instead of shrunk.
- Numerals tabular everywhere counts and timecodes appear.

## Motion

Motion exists to explain change. Tokens, not ad-hoc durations:

| Token | Duration | Use |
| --- | --- | --- |
| `--motion-instant` | 0ms | anything under the pointer — drag, resize, pan |
| `--motion-fast` | 120ms ease-out | selection ring, hover, pill state |
| `--motion-base` | 180ms ease-out | panel open, toolbar reveal, thread expand |
| `--motion-tier` | 220ms ease-in-out | semantic-zoom cross-fade |
| `--motion-fly` | 320–420ms | viewport fly-to (zoom to selection, jump to thread) |

- **Never animate what the pointer is dragging.** Direct manipulation is 1:1.
- Tier reveals cross-fade over a scale window rather than popping at a threshold
  (see `docs/02-canvas-ux.md`).
- Viewport moves that the user did not drag (fly-to, follow) are animated so the
  user keeps their bearings; drags are not.
- `prefers-reduced-motion` collapses every non-instant token to a fade or to 0.

## Accessibility

- 4.5:1 contrast for text, 3:1 for the UI edges that carry meaning, in both themes.
- Visible focus rings on every interactive element, including canvas frames —
  the keyboard hierarchy walk in `docs/04-interaction-model.md` depends on it.
- Hit targets ≥ 32px in chrome; canvas frames get an invisible padded hit area
  for their resize handles at low zoom.
- Frames are real focusable DOM nodes with `role`/`aria-label` carrying type,
  name, and status, so the tree and canvas are both navigable by screen reader.

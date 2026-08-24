# Interaction Model

The canvas must feel like a Figma-class direct-manipulation tool that happens to
understand VFX production. Two rules govern every decision here:

1. **Nothing waits.** Every gesture resolves on the next animation frame. No
   interaction blocks on a store rebuild, a layout pass, or the network.
2. **The canvas is typed.** Freeform placement, strict semantics. The tool
   offered to the user is derived from where the pointer is, so an illegal
   structure is never created in the first place.

## Tool state machine

One `activeTool` signal owns pointer intent. `InfiniteCanvas`'s current
`CanvasMode` ('pan' | 'select') collapses into it.

| Key | Tool | Empty-canvas drag | Creates |
| --- | --- | --- | --- |
| `V` | Select | marquee | — |
| `H` (or hold `Space`, or middle-drag) | Hand | pan | — |
| `F` | Typed frame (context-typed) | draw frame | production entity + frame |
| `1`–`5` | Force project / sequence / shot / task / version | draw frame | as above |
| `N` | Note | draw note | canvas note |
| `I` | Image | draw placeholder, or paste/drop a file | canvas image |
| `A` | Arrow | draw connector | canvas arrow |
| `C` | Comment | drag = region comment, click = pin | comment thread |
| `Esc` | — | — | cancels the gesture, returns to Select |

- **One-shot by default, sticky on demand.** A tool places one item then returns
  to Select; double-click the toolbar button (or hold the modifier) to lock it,
  Figma-style.
- **Escape always de-escalates**: cancel drag → cancel tool → clear selection.
  The existing `defaultPrevented` convention in `App.tsx` stays the arbiter.
- Hand and zoom are always available regardless of active tool, so navigation
  never costs a mode switch:
  - plain wheel / two-finger scroll **pans**; pinch (which arrives as
    ctrl+wheel) **zooms** toward the pointer, exponentially so it feels linear
    at every scale
  - space-hold and middle-drag pan from any tool
  - the toolbar and keyboard zoom around the viewport centre, not the origin

## Toolbar

- A floating pill toolbar, bottom-centre of the viewport, over the canvas —
  never a fixed header row. Groups, left to right: **navigate** (select, hand) ·
  **create typed** (the entity tool with its type dropdown) · **create artifact**
  (note, image, arrow) · **comment** · **zoom / tier**.
- The typed-entity button shows the type it will create *right now*, updating
  live as the pointer moves across parents. Its dropdown lists the full ladder
  with illegal types disabled and a one-line reason.
- The **contextual toolbar** floats above the current selection and carries
  actions that only make sense for it: status change, assign, align/distribute/
  grid (today's `QuickLayoutOverlay`, promoted), comment, group. This keeps the
  chrome quiet when nothing is selected.
- The top bar keeps identity, not tools: breadcrumb (`Aurora / SEQ_030 / SH_0100`),
  presence avatars, search, share.
- `⌘K` command palette reaches every command by name — the keyboard-first escape
  hatch that keeps the visible chrome small.

## Typed creation

The legal ladder is already encoded in `childFrameTypeFor`; creation reads from
the same source of truth.

- Empty canvas accepts **project** only. Inside a project frame the tool becomes
  **sequence**, inside a sequence **shot**, inside a shot **task**, inside a task
  **version**. The deepest frame under the cursor wins.
- Illegal placement is *refused visibly*: the cursor takes a blocked state and
  the frame under it pulses. Nothing is created and no dialog appears.
- Creation is a single **command** that writes twice — a `ProductionEntity` via
  the production store and a `CanvasItem` via the canvas store — and pushes one
  undo entry. Neither store learns about the other; the command is the seam.
- New frames size from `baseFrameSizes`, snap to the sibling grid, and let
  `expandParentsToFit` grow ancestors as it already does.
- The title enters inline edit immediately, pre-filled with the next name in the
  series (`SEQ_040`, `SH_0110`, `comp v004`). Enter commits, Escape reverts.

## Selection

- Marquee selects only frames of the **deepest fully revealed tier**, so a lasso
  never returns a mixed bag of sequences and versions and quick-layout stays
  usable (it is sibling-only by design).
- `Enter` descends into the selected frame's children, `Esc` ascends to the
  parent, `Tab` / `Shift+Tab` cycle siblings. Navigating the hierarchy needs no
  pointer.
- `Shift+1` zoom to fit, `Shift+2` zoom to selection, `[` / `]` step one tier out
  or in — the tier step is the typed-canvas equivalent of a zoom preset.
- `Alt`-drag duplicates. Arrow keys nudge 1px, `Shift`+arrow 10px, in world units.

## Reparenting is never implicit

Dragging a shot into another sequence changes production data, and the frontend
rule is that visual drags do not mutate the hierarchy. So:

- A plain drop into a foreign parent moves the frame **visually only**; the frame
  renders as an *escapee* (dashed tie-line back to its real parent).
- Reparenting requires an explicit act: hold `⌘` on drop, or accept the confirm
  chip that appears — "Move SH_0100 into SEQ_040? ⏎". It runs as a production
  command with its own inverse.

## Undo / redo

- A single command stack covering both stores, `⌘Z` / `⇧⌘Z`. Every command
  carries its inverse; nothing is reconstructed by diffing.
- A drag or resize coalesces into one entry, committed on pointer-up.
- Canvas commands apply locally and instantly. Production commands apply
  optimistically and reconcile through the backend adapter; a rejected command
  rolls back its own inverse and surfaces a toast with a retry.

## Snapping

- Sibling edge and centre snapping, tolerance measured in **screen** pixels
  (~6px) and divided by scale, so snapping feels identical at every zoom.
- Equal-spacing guides between siblings, parent-inset guides at the frame's
  content edges.
- `Shift` constrains to an axis; `⌘` suspends snapping for the current drag.

## Non-goals for this pass

Multi-page files, nested groups of groups, freehand drawing, plugin API.

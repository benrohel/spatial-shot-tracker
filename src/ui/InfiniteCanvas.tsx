import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import type { Rect } from '../canvas/canvas-geometry'
import {
  alignRects,
  boundingBox,
  distributeRects,
  frameChildInsets,
  layoutRectsInGrid,
} from '../canvas/canvas-geometry'
import type { CanvasItem } from '../canvas/canvas-types'
import type { EntityType, ProductionEntity } from '../domain/entities'
import { isProductionFrameType } from '../domain/entities'
import { collapseToHighestAncestorIds } from '../domain/hierarchy'
import type { MediaItem } from '../domain/media'
import { findLatestMediaForEntity } from '../domain/media'
import type { EntityNote } from '../domain/notes'
import { getNotesForEntity } from '../domain/notes'
import { QuickLayoutOverlay } from './QuickLayoutOverlay'

interface InfiniteCanvasProps {
  canvasItems: CanvasItem[]
  productionEntities: ProductionEntity[]
  mediaItems: MediaItem[]
  entityNotes: EntityNote[]
  selectedEntityIds: string[]
  onSelectEntity: (entityId: string) => void
  onToggleEntitySelection: (entityId: string) => void
  onSetSelection: (entityIds: string[]) => void
  onClearSelection: () => void
  onMoveEntities: (entityIds: string[], deltaX: number, deltaY: number) => void
  onArrangeEntities: (
    entityIds: string[],
    arrange: (rects: Rect[]) => Rect[],
  ) => void
  onResizeCanvasItem: (
    itemId: string,
    deltaWidth: number,
    deltaHeight: number,
    minWidth: number,
    minHeight: number,
  ) => void
}

interface Viewport {
  x: number
  y: number
  scale: number
}

type CanvasMode = 'pan' | 'select'

interface PanState {
  pointerId: number
  startX: number
  startY: number
  originX: number
  originY: number
}

interface LassoState {
  pointerId: number
  additive: boolean
  startClientX: number
  startClientY: number
  startWorldX: number
  startWorldY: number
  currentWorldX: number
  currentWorldY: number
  hasMoved: boolean
}

interface FrameDragState {
  pointerId: number
  pressedEntityId: string
  entityIds: string[]
  startX: number
  startY: number
  lastX: number
  lastY: number
  hasMoved: boolean
}

interface FrameResizeState {
  pointerId: number
  itemId: string
  lastX: number
  lastY: number
  minWidth: number
  minHeight: number
}

interface ProductionFrame {
  item: CanvasItem
  entity: ProductionEntity
  childCount: number
  latestMedia: MediaItem | null
  notes: EntityNote[]
}

// The nested layout makes root frames very large (the project frame
// transitively contains every descendant), so the default view sits far
// zoomed out and minScale leaves room to see the whole map as small cards.
const minScale = 0.08
const maxScale = 2.4
const initialViewport: Viewport = {
  x: 48,
  y: 90,
  scale: 0.22,
}

// A press that travels less than this many screen pixels counts as a click
// (clear selection / select) instead of a pan, lasso, or drag.
const clickMovementThreshold = 4

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  )
}

function rectContainsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

function lassoToRect(lasso: LassoState): Rect {
  const left = Math.min(lasso.startWorldX, lasso.currentWorldX)
  const top = Math.min(lasso.startWorldY, lasso.currentWorldY)
  return {
    x: left,
    y: top,
    width: Math.abs(lasso.currentWorldX - lasso.startWorldX),
    height: Math.abs(lasso.currentWorldY - lasso.startWorldY),
  }
}

// Children appear once their parent frame is large enough on screen to read:
// project/sequence cards at any zoom, then shots, then tasks, then versions.
function zoomThresholdFor(type: EntityType): number {
  if (type === 'shot') {
    return 0.35
  }

  if (type === 'task') {
    return 0.65
  }

  if (type === 'version') {
    return 1
  }

  return 0
}

// Hierarchy depth drives z-order so child frames always paint above the
// parent frame they sit inside.
function frameDepthFor(type: EntityType): number {
  if (type === 'project') {
    return 0
  }

  if (type === 'sequence') {
    return 1
  }

  if (type === 'shot') {
    return 2
  }

  if (type === 'task') {
    return 3
  }

  return 4
}

function frameZIndexFor(type: EntityType, isSelected: boolean): number {
  // +5 keeps a selected frame above its siblings without overtaking its own
  // children, which live a full depth band (+10) higher.
  return frameDepthFor(type) * 10 + (isSelected ? 5 : 0)
}

function childFrameTypeFor(type: EntityType): EntityType | null {
  if (type === 'project') {
    return 'sequence'
  }

  if (type === 'sequence') {
    return 'shot'
  }

  if (type === 'shot') {
    return 'task'
  }

  if (type === 'task') {
    return 'version'
  }

  return null
}

function hiddenChildrenHintFor(
  frame: ProductionFrame,
  scale: number,
): string | null {
  if (frame.childCount === 0) {
    return null
  }

  const childType = childFrameTypeFor(frame.entity.type)

  if (childType === null || scale >= zoomThresholdFor(childType)) {
    return null
  }

  const label = frame.childCount === 1 ? childType : `${childType}s`
  return `${frame.childCount} ${label} — zoom in`
}

function statusLabel(status: ProductionEntity['status']): string {
  return status
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

function minimumSizeFor(type: EntityType): { width: number; height: number } {
  if (type === 'project' || type === 'sequence') {
    return { width: 480, height: 300 }
  }

  if (type === 'shot') {
    return { width: 360, height: 230 }
  }

  if (type === 'task') {
    return { width: 300, height: 200 }
  }

  return { width: 280, height: 180 }
}

function shortNoteDate(createdAt: string): string {
  const date = new Date(createdAt)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function InfiniteCanvas(props: InfiniteCanvasProps) {
  let viewportElement: HTMLDivElement | undefined
  const [viewport, setViewport] = createSignal<Viewport>(initialViewport)
  const [viewportSize, setViewportSize] = createSignal({
    width: 0,
    height: 0,
  })
  const [canvasMode, setCanvasMode] = createSignal<CanvasMode>('pan')
  const [panState, setPanState] = createSignal<PanState | null>(null)
  const [lassoState, setLassoState] = createSignal<LassoState | null>(null)
  const [frameDragState, setFrameDragState] =
    createSignal<FrameDragState | null>(null)
  const [frameResizeState, setFrameResizeState] =
    createSignal<FrameResizeState | null>(null)

  onMount(() => {
    if (viewportElement === undefined) {
      return
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry !== undefined) {
        setViewportSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        })
      }
    })
    observer.observe(viewportElement)
    onCleanup(() => observer.disconnect())
  })

  const selectedEntityIdSet = createMemo(() => {
    return new Set(props.selectedEntityIds)
  })

  const entityLookup = createMemo(() => {
    return new Map(props.productionEntities.map((entity) => [entity.id, entity]))
  })

  const notesByEntityId = createMemo(() => {
    const notesLookup = new Map<string, EntityNote[]>()

    for (const entity of props.productionEntities) {
      notesLookup.set(entity.id, getNotesForEntity(entity.id, props.entityNotes))
    }

    return notesLookup
  })

  const latestMediaByEntityId = createMemo(() => {
    const mediaLookup = new Map<string, MediaItem | null>()

    for (const entity of props.productionEntities) {
      mediaLookup.set(
        entity.id,
        findLatestMediaForEntity(
          entity.id,
          props.productionEntities,
          props.mediaItems,
        ),
      )
    }

    return mediaLookup
  })

  const childCountByParentId = createMemo(() => {
    const counts = new Map<string, number>()

    for (const entity of props.productionEntities) {
      if (entity.parentId === null) continue
      counts.set(entity.parentId, (counts.get(entity.parentId) ?? 0) + 1)
    }

    return counts
  })

  const productionFrames = createMemo<ProductionFrame[]>(() => {
    const entities = entityLookup()
    const childCounts = childCountByParentId()
    const notesLookup = notesByEntityId()
    const mediaLookup = latestMediaByEntityId()

    return props.canvasItems.flatMap((item) => {
      if (item.type !== 'production-frame' || item.entityId === undefined) {
        return []
      }

      const entity = entities.get(item.entityId)

      if (entity === undefined || !isProductionFrameType(entity.type)) {
        return []
      }

      return [
        {
          item,
          entity,
          childCount: childCounts.get(entity.id) ?? 0,
          latestMedia: mediaLookup.get(entity.id) ?? null,
          notes: notesLookup.get(entity.id) ?? [],
        },
      ]
    })
  })

  const framesByItemId = createMemo(() => {
    return new Map(productionFrames().map((frame) => [frame.item.id, frame]))
  })

  // Stable string ids keep <For> from recreating frame DOM (and killing
  // video playback or pointer capture) on every drag/resize tick.
  const visibleFrameItemIds = createMemo(() => {
    const currentScale = viewport().scale
    const selectedIds = selectedEntityIdSet()

    return productionFrames()
      .filter((frame) => {
        return (
          selectedIds.has(frame.entity.id) ||
          currentScale >= zoomThresholdFor(frame.entity.type)
        )
      })
      .map((frame) => frame.item.id)
  })

  const selectedFrames = createMemo<ProductionFrame[]>(() => {
    const framesByEntityId = new Map(
      productionFrames().map((frame) => [frame.entity.id, frame]),
    )

    return props.selectedEntityIds.flatMap((entityId) => {
      const frame = framesByEntityId.get(entityId)
      return frame === undefined ? [] : [frame]
    })
  })

  const selectionBounds = createMemo<Rect | null>(() => {
    return boundingBox(selectedFrames().map((frame) => frame.item))
  })

  const selectionAreSiblings = createMemo(() => {
    const frames = selectedFrames()
    if (frames.length < 2) {
      return false
    }

    const parentId = frames[0].entity.parentId
    return frames.every((frame) => frame.entity.parentId === parentId)
  })

  const marqueeRect = createMemo<Rect | null>(() => {
    const lasso = lassoState()
    return lasso !== null && lasso.hasMoved ? lassoToRect(lasso) : null
  })

  function screenToWorld(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } {
    const current = viewport()
    const rect = viewportElement?.getBoundingClientRect()
    const left = rect?.left ?? 0
    const top = rect?.top ?? 0

    return {
      x: (clientX - left - current.x) / current.scale,
      y: (clientY - top - current.y) / current.scale,
    }
  }

  function handleWheel(event: WheelEvent & { currentTarget: HTMLDivElement }) {
    event.preventDefault()

    const current = viewport()
    const rect = event.currentTarget.getBoundingClientRect()
    const nextScale = clamp(
      current.scale * (event.deltaY > 0 ? 0.9 : 1.1),
      minScale,
      maxScale,
    )
    const screenX = event.clientX - rect.left
    const screenY = event.clientY - rect.top
    const worldX = (screenX - current.x) / current.scale
    const worldY = (screenY - current.y) / current.scale

    setViewport({
      x: screenX - worldX * nextScale,
      y: screenY - worldY * nextScale,
      scale: nextScale,
    })
  }

  function handlePointerDown(
    event: PointerEvent & { currentTarget: HTMLDivElement },
  ) {
    if (event.button !== 0) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    // Shift+drag always lassos; otherwise the toolbar mode decides whether an
    // empty-canvas drag pans the viewport or draws a marquee.
    if (canvasMode() === 'select' || event.shiftKey) {
      const world = screenToWorld(event.clientX, event.clientY)
      setLassoState({
        pointerId: event.pointerId,
        additive: event.shiftKey,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWorldX: world.x,
        startWorldY: world.y,
        currentWorldX: world.x,
        currentWorldY: world.y,
        hasMoved: false,
      })
      return
    }

    const current = viewport()
    setPanState({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: current.x,
      originY: current.y,
    })
  }

  function handlePointerMove(event: PointerEvent) {
    if (frameResizeState()?.pointerId === event.pointerId) {
      handleResizePointerMove(event)
      return
    }

    if (frameDragState()?.pointerId === event.pointerId) {
      handleFramePointerMove(event)
      return
    }

    const activeLasso = lassoState()

    if (activeLasso?.pointerId === event.pointerId) {
      const world = screenToWorld(event.clientX, event.clientY)
      setLassoState({
        ...activeLasso,
        currentWorldX: world.x,
        currentWorldY: world.y,
        hasMoved:
          activeLasso.hasMoved ||
          Math.hypot(
            event.clientX - activeLasso.startClientX,
            event.clientY - activeLasso.startClientY,
          ) >= clickMovementThreshold,
      })
      return
    }

    const activePan = panState()

    if (activePan === null || activePan.pointerId !== event.pointerId) {
      return
    }

    setViewport((current) => ({
      ...current,
      x: activePan.originX + event.clientX - activePan.startX,
      y: activePan.originY + event.clientY - activePan.startY,
    }))
  }

  function finishLasso(lasso: LassoState): void {
    if (!lasso.hasMoved) {
      // No real drag: treat as an empty-canvas click. An additive (shift)
      // click keeps the current selection untouched.
      if (!lasso.additive) {
        props.onClearSelection()
      }
      return
    }

    const marquee = lassoToRect(lasso)
    const visibleItemIds = new Set(visibleFrameItemIds())
    // A frame that fully contains the marquee is the lasso's container (the
    // user is selecting inside it), not a hit — frames are nested, so without
    // this rule every lasso would collapse to the outermost ancestor.
    const hitEntityIds = productionFrames()
      .filter(
        (frame) =>
          visibleItemIds.has(frame.item.id) &&
          rectsIntersect(frame.item, marquee) &&
          !rectContainsRect(frame.item, marquee),
      )
      .map((frame) => frame.entity.id)

    const merged = lasso.additive
      ? [...props.selectedEntityIds, ...hitEntityIds]
      : hitEntityIds

    props.onSetSelection(
      collapseToHighestAncestorIds(merged, props.productionEntities),
    )
  }

  function handleFramePointerDown(
    event: PointerEvent & { currentTarget: HTMLElement },
    frame: ProductionFrame,
  ) {
    if (event.button !== 0) {
      return
    }

    const frameRect = event.currentTarget.getBoundingClientRect()
    const resizeHitSize = Math.max(12, 28 * viewport().scale)
    const isResizeCorner =
      event.clientX >= frameRect.right - resizeHitSize &&
      event.clientY >= frameRect.bottom - resizeHitSize

    if (isResizeCorner) {
      handleResizePointerDown(event, frame)
      return
    }

    event.stopPropagation()

    // Shift+click toggles membership (handled on click); never starts a drag
    // so a multi-selection can be built without nudging frames around.
    if (event.shiftKey) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    // Pressing a frame that is part of the multi-selection drags the whole
    // selection; pressing any other frame selects it alone and drags just it.
    const isInSelection = props.selectedEntityIds.includes(frame.entity.id)
    const dragEntityIds = isInSelection
      ? [...props.selectedEntityIds]
      : [frame.entity.id]

    if (!isInSelection) {
      props.onSelectEntity(frame.entity.id)
    }

    setFrameResizeState(null)
    setFrameDragState({
      pointerId: event.pointerId,
      pressedEntityId: frame.entity.id,
      entityIds: dragEntityIds,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      hasMoved: false,
    })
  }

  function handleFramePointerMove(event: PointerEvent) {
    const activeResize = frameResizeState()

    if (activeResize?.pointerId === event.pointerId) {
      handleResizePointerMove(event)
      return
    }

    const activeDrag = frameDragState()

    if (activeDrag === null || activeDrag.pointerId !== event.pointerId) {
      return
    }

    event.stopPropagation()

    const currentScale = viewport().scale
    props.onMoveEntities(
      activeDrag.entityIds,
      (event.clientX - activeDrag.lastX) / currentScale,
      (event.clientY - activeDrag.lastY) / currentScale,
    )
    setFrameDragState({
      ...activeDrag,
      lastX: event.clientX,
      lastY: event.clientY,
      hasMoved:
        activeDrag.hasMoved ||
        Math.hypot(
          event.clientX - activeDrag.startX,
          event.clientY - activeDrag.startY,
        ) >= clickMovementThreshold,
    })
  }

  function handleResizePointerDown(
    event: PointerEvent & { currentTarget: HTMLElement },
    frame: ProductionFrame,
  ) {
    if (event.button !== 0) {
      return
    }

    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    props.onSelectEntity(frame.entity.id)
    setFrameDragState(null)

    const minimumSize = minimumSizeFor(frame.entity.type)
    setFrameResizeState({
      pointerId: event.pointerId,
      itemId: frame.item.id,
      lastX: event.clientX,
      lastY: event.clientY,
      minWidth: minimumSize.width,
      minHeight: minimumSize.height,
    })
  }

  function handleResizePointerMove(event: PointerEvent) {
    const activeResize = frameResizeState()

    if (activeResize === null || activeResize.pointerId !== event.pointerId) {
      return
    }

    event.stopPropagation()

    const currentScale = viewport().scale
    props.onResizeCanvasItem(
      activeResize.itemId,
      (event.clientX - activeResize.lastX) / currentScale,
      (event.clientY - activeResize.lastY) / currentScale,
      activeResize.minWidth,
      activeResize.minHeight,
    )
    setFrameResizeState({
      ...activeResize,
      lastX: event.clientX,
      lastY: event.clientY,
    })
  }

  function handleResizePointerUp(event: PointerEvent) {
    const activeResize = frameResizeState()

    if (activeResize?.pointerId === event.pointerId) {
      event.stopPropagation()
      setFrameResizeState(null)
    }
  }

  function handleFramePointerUp(event: PointerEvent) {
    const activeResize = frameResizeState()

    if (activeResize?.pointerId === event.pointerId) {
      handleResizePointerUp(event)
      return
    }

    const activeDrag = frameDragState()

    if (activeDrag?.pointerId === event.pointerId) {
      event.stopPropagation()

      // A press on an already multi-selected frame that never moved is a
      // plain click: collapse the selection to that frame.
      if (!activeDrag.hasMoved && !event.shiftKey) {
        props.onSelectEntity(activeDrag.pressedEntityId)
      }

      setFrameDragState(null)
    }
  }

  function handlePointerUp(event: PointerEvent) {
    if (frameResizeState()?.pointerId === event.pointerId) {
      handleResizePointerUp(event)
      return
    }

    if (frameDragState()?.pointerId === event.pointerId) {
      handleFramePointerUp(event)
      return
    }

    const activeLasso = lassoState()

    if (activeLasso?.pointerId === event.pointerId) {
      finishLasso(activeLasso)
      setLassoState(null)
      return
    }

    const activePan = panState()

    if (activePan?.pointerId === event.pointerId) {
      const panDistance = Math.hypot(
        event.clientX - activePan.startX,
        event.clientY - activePan.startY,
      )

      // A pan that never really moved is an empty-canvas click.
      if (panDistance < clickMovementThreshold) {
        props.onClearSelection()
      }

      setPanState(null)
    }
  }

  function zoomBy(multiplier: number): void {
    setViewport((current) => ({
      ...current,
      scale: clamp(current.scale * multiplier, minScale, maxScale),
    }))
  }

  function arrangeSelection(arrange: (rects: Rect[]) => Rect[]): void {
    props.onArrangeEntities(props.selectedEntityIds, arrange)
  }

  return (
    <section class="canvas-panel" aria-label="Spatial canvas">
      <header class="canvas-toolbar">
        <div>
          <p class="eyebrow">Canvas</p>
          <h2>Semantic Production Map</h2>
        </div>
        <div class="canvas-toolbar__controls">
          <div class="mode-toggle" role="group" aria-label="Canvas mode">
            <button
              type="button"
              aria-pressed={canvasMode() === 'pan'}
              title="Pan mode — drag empty canvas to pan"
              onClick={() => setCanvasMode('pan')}
            >
              Pan
            </button>
            <button
              type="button"
              aria-pressed={canvasMode() === 'select'}
              title="Select mode — drag empty canvas to lasso-select"
              onClick={() => setCanvasMode('select')}
            >
              Select
            </button>
          </div>
          <div class="zoom-controls" aria-label="Zoom controls">
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(0.85)}>
              -
            </button>
            <span>{Math.round(viewport().scale * 100)}%</span>
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.18)}>
              +
            </button>
          </div>
        </div>
      </header>

      <div
        ref={viewportElement}
        class="canvas-viewport"
        classList={{
          'canvas-viewport--panning': panState() !== null,
          'canvas-viewport--select': canvasMode() === 'select',
        }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onScroll={(event) => {
          // Focus can scroll an overflow-hidden container; the canvas pans
          // via transform, so reset any native scroll to avoid a desync.
          event.currentTarget.scrollTo(0, 0)
        }}
      >
        <div
          class="canvas-world"
          style={{
            transform: `translate(${viewport().x}px, ${viewport().y}px) scale(${viewport().scale})`,
          }}
        >
          <For each={visibleFrameItemIds()}>
            {(itemId) => (
              <Show when={framesByItemId().get(itemId)}>
                {(frame) => (
                  <ProductionFrameCard
                    frame={frame()}
                    isSelected={selectedEntityIdSet().has(frame().entity.id)}
                    isDragging={
                      frameDragState()?.entityIds.includes(
                        frame().entity.id,
                      ) === true
                    }
                    isResizing={itemId === frameResizeState()?.itemId}
                    hiddenChildrenHint={hiddenChildrenHintFor(
                      frame(),
                      viewport().scale,
                    )}
                    onSelect={props.onSelectEntity}
                    onToggleSelect={props.onToggleEntitySelection}
                    onPointerDown={handleFramePointerDown}
                    onPointerMove={handleFramePointerMove}
                    onPointerUp={handleFramePointerUp}
                  />
                )}
              </Show>
            )}
          </For>

          <Show when={marqueeRect()}>
            {(rect) => (
              <SelectionMarquee rect={rect()} scale={viewport().scale} />
            )}
          </Show>
        </div>

        <Show when={selectedFrames().length >= 2 && selectionBounds()}>
          {(bounds) => (
            <QuickLayoutOverlay
              bounds={bounds()}
              viewport={viewport()}
              viewportSize={viewportSize()}
              selectedCount={selectedFrames().length}
              isEnabled={selectionAreSiblings()}
              disabledHint="Select siblings to arrange"
              onAlign={(mode) => arrangeSelection((rects) => alignRects(rects, mode))}
              onDistribute={(axis) =>
                arrangeSelection((rects) => distributeRects(rects, axis))
              }
              onApplyGrid={(rows, columns) =>
                arrangeSelection((rects) =>
                  layoutRectsInGrid(rects, rows, columns, 32),
                )
              }
            />
          )}
        </Show>
      </div>
    </section>
  )
}

// The marquee lives in the (scaled) world layer, so the border width is
// divided by the scale to stay 1px on screen.
function SelectionMarquee(props: { rect: Rect; scale: number }) {
  return (
    <div
      class="selection-marquee"
      aria-hidden="true"
      style={{
        left: `${props.rect.x}px`,
        top: `${props.rect.y}px`,
        width: `${props.rect.width}px`,
        height: `${props.rect.height}px`,
        'border-width': `${1 / props.scale}px`,
      }}
    />
  )
}

function ProductionFrameCard(props: {
  frame: ProductionFrame
  isSelected: boolean
  isDragging: boolean
  isResizing: boolean
  hiddenChildrenHint: string | null
  onSelect: (entityId: string) => void
  onToggleSelect: (entityId: string) => void
  onPointerDown: (
    event: PointerEvent & { currentTarget: HTMLElement },
    frame: ProductionFrame,
  ) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: (event: PointerEvent) => void
}) {
  return (
    <article
      class={`production-frame production-frame--${props.frame.entity.type} production-frame--${props.frame.entity.status}`}
      classList={{
        'production-frame--container': props.frame.childCount > 0,
        'production-frame--dragging': props.isDragging,
        'production-frame--resizing': props.isResizing,
        'production-frame--selected': props.isSelected,
      }}
      style={{
        left: `${props.frame.item.x}px`,
        top: `${props.frame.item.y}px`,
        width: `${props.frame.item.width}px`,
        height: `${props.frame.item.height}px`,
        'z-index': frameZIndexFor(props.frame.entity.type, props.isSelected),
        '--frame-child-inset-top': `${frameChildInsets.top}px`,
        '--frame-child-inset-right': `${frameChildInsets.right}px`,
        '--frame-child-inset-bottom': `${frameChildInsets.bottom}px`,
        '--frame-child-inset-left': `${frameChildInsets.left}px`,
      }}
      tabindex={0}
      onClick={(event) => {
        // Plain-click selection happens on pointer up (so drags do not
        // collapse a multi-selection); only the shift toggle lives here.
        event.stopPropagation()
        if (event.shiftKey) {
          props.onToggleSelect(props.frame.entity.id)
        }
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
      <header class="production-frame__header">
        <div class="production-frame__topline">
          <span>{props.frame.entity.type}</span>
          <span>{statusLabel(props.frame.entity.status)}</span>
        </div>
        <h3>{props.frame.entity.name}</h3>
        <p class="production-frame__children">
          {props.frame.childCount} children
        </p>
      </header>

      <div class="production-frame__body">
        <FrameMediaPane media={props.frame.latestMedia} />
        <FrameNotesPane notes={props.frame.notes} />
      </div>

      <Show when={props.hiddenChildrenHint}>
        {(hint) => <p class="production-frame__child-hint">{hint()}</p>}
      </Show>

      <span
        class="resize-handle"
        aria-hidden="true"
      />
    </article>
  )
}

function FrameMediaPane(props: { media: MediaItem | null }) {
  const [isPlaying, setIsPlaying] = createSignal(false)
  let videoElement: HTMLVideoElement | undefined

  function togglePlayback(): void {
    if (videoElement === undefined) {
      return
    }

    if (videoElement.paused) {
      void videoElement.play()
    } else {
      videoElement.pause()
    }
  }

  return (
    <div class="production-frame__media">
      <Show
        when={props.media}
        fallback={
          <div class="production-frame__media-empty">
            <span>No media</span>
          </div>
        }
      >
        {(media) => (
          <>
            <div class="production-frame__media-box">
              <Show
                when={media().kind === 'video'}
                fallback={
                  <img
                    src={media().url}
                    alt={media().label}
                    loading="lazy"
                    draggable={false}
                  />
                }
              >
                <video
                  ref={videoElement}
                  src={media().url}
                  poster={media().posterUrl}
                  preload="none"
                  playsinline
                  muted
                  loop
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                />
                <button
                  type="button"
                  class="production-frame__media-toggle"
                  aria-label={isPlaying() ? 'Pause video' : 'Play video'}
                  title={isPlaying() ? 'Pause video' : 'Play video'}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation()
                    togglePlayback()
                  }}
                >
                  {isPlaying() ? '❚❚' : '▶'}
                </button>
              </Show>
            </div>
            <p class="production-frame__media-caption">{media().label}</p>
          </>
        )}
      </Show>
    </div>
  )
}

function FrameNotesPane(props: { notes: EntityNote[] }) {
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

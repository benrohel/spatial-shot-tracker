import type { Accessor } from 'solid-js'
import { createMemo, createSignal, onCleanup } from 'solid-js'
import type { Rect } from '../../canvas/canvas-geometry'
import { clamp, rectsIntersect } from '../../canvas/canvas-geometry'
import { expandedStepScale } from '../../canvas/canvas-lod'
import type { EntityType } from '../../domain/entities'
import { nextEntityName } from '../../domain/naming'
import {
  createCanvasItemId,
  createEntityId,
} from '../../workspace/workspace-store'
import { isEditingText, isFocusableChrome } from '../dom-utils'
import { isCanvasToolEnabled } from '../flags'
import {
  creationParentIdFor,
  creationRectFor,
  creationTypeFor,
} from './canvas-creation'
import type { CanvasToolId, ToolState } from './canvas-tools'
import {
  activeToolOf,
  emptyCanvasIntentOf,
  escapeTool,
  finishPlacement,
  holdSpace,
  initialToolState,
  selectTool,
  toolForShortcut,
} from './canvas-tools'
import type { ProductionFrame } from './frame-types'
import type { InfiniteCanvasProps } from './canvas-props'

interface Viewport {
  x: number
  y: number
  scale: number
}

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
  // Shared by every move this drag emits, so history keeps one entry for it.
  gestureId: string
  pressedEntityId: string
  entityIds: string[]
  startX: number
  startY: number
  lastX: number
  lastY: number
  hasMoved: boolean
}

// Placing a new card. The type is fixed at pointer-down from the active page,
// so it cannot change mid-gesture; dragging positions the card, it does not
// size it — footprints are fixed.
interface CreationState {
  pointerId: number
  type: EntityType
  currentWorldX: number
  currentWorldY: number
}

const minScale = 0.2
const maxScale = 2.4
// Pages are small worlds: the default view sits close enough to read the
// creative minimum on every card.
const initialViewport: Viewport = {
  x: 80,
  y: 72,
  scale: 0.85,
}

// A press that travels less than this many screen pixels counts as a click
// (clear selection / select) instead of a pan, lasso, or drag.
const clickMovementThreshold = 4

// Monotonic per session; only ever compared for equality.
let gestureSequence = 0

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

export interface CanvasGestureContext {
  props: InfiniteCanvasProps
  getViewportSize: () => { width: number; height: number }
  // Renaming is component state; creation hands straight into it.
  beginRename: (entityId: string) => void
  // Read lazily: the frame memos are defined after this factory runs.
  productionFrames: Accessor<ProductionFrame[]>
  visibleFrameItemIds: Accessor<string[]>
  getViewportElement: () => HTMLDivElement | undefined
}

// Owns every pointer gesture on the canvas — pan, lasso, card drag, card
// placement — plus the viewport they all read from. Kept apart from rendering
// so the gesture path can be reworked (rAF batching, compositor drags)
// without touching the component tree.
export function createCanvasGestures(ctx: CanvasGestureContext) {
  const props = ctx.props
  const productionFrames = ctx.productionFrames
  const visibleFrameItemIds = ctx.visibleFrameItemIds

  const [viewport, setViewport] = createSignal<Viewport>(initialViewport)
  const [toolState, setToolState] = createSignal<ToolState>(initialToolState)
  const activeTool = createMemo(() => activeToolOf(toolState()))
  const [creationState, setCreationState] = createSignal<CreationState | null>(
    null,
  )
  const [panState, setPanState] = createSignal<PanState | null>(null)
  const [lassoState, setLassoState] = createSignal<LassoState | null>(null)
  const [frameDragState, setFrameDragState] =
    createSignal<FrameDragState | null>(null)

  const marqueeRect = createMemo<Rect | null>(() => {
    const lasso = lassoState()
    return lasso !== null && lasso.hasMoved ? lassoToRect(lasso) : null
  })

  function screenToWorld(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } {
    const current = viewport()
    const rect = ctx.getViewportElement()?.getBoundingClientRect()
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

    // A trackpad pinch arrives as ctrl+wheel. A plain wheel scrolls, which on
    // an infinite canvas means pan — the only way to reach the rest of the map
    // without leaving the Select tool.
    if (!event.ctrlKey && !event.metaKey) {
      setViewport({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      })
      return
    }

    // Exponential so a pinch feels linear at every zoom.
    const nextScale = clamp(
      current.scale * Math.exp(-event.deltaY * 0.01),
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

  // The type the frame tool creates on this page. There is nowhere illegal
  // to click any more: the page decides, not the frame under the pointer.
  const creationType = createMemo<EntityType | null>(() => {
    if (activeTool() !== 'frame') {
      return null
    }

    return creationTypeFor(props.activePageId)
  })

  function beginCreation(event: PointerEvent, element: HTMLElement): void {
    const world = screenToWorld(event.clientX, event.clientY)

    event.stopPropagation()
    element.setPointerCapture(event.pointerId)
    setFrameDragState(null)
    setCreationState({
      pointerId: event.pointerId,
      type: creationTypeFor(props.activePageId),
      currentWorldX: world.x,
      currentWorldY: world.y,
    })
  }

  function finishCreation(creation: CreationState): void {
    const rect = creationRectFor(creation.type, {
      x: creation.currentWorldX,
      y: creation.currentWorldY,
    })
    const parentId = creationParentIdFor(
      props.activePageId,
      props.productionEntities,
    )
    const parent =
      parentId === null
        ? null
        : (props.productionEntities.find((entity) => entity.id === parentId) ??
          null)
    const siblings = props.productionEntities.filter(
      (entity) =>
        entity.parentId === parentId && entity.type === creation.type,
    )
    const entityId = createEntityId(creation.type)

    props.onCreateEntity({
      entityId,
      itemId: createCanvasItemId(entityId),
      type: creation.type,
      name: nextEntityName(creation.type, siblings, parent),
      parentId,
      rect,
    })
    props.onSelectEntity(entityId)
    // An unlocked tool hands back to Select, so the next drag moves what was
    // just created instead of making another one.
    setToolState((current) => finishPlacement(current))
    ctx.beginRename(entityId)
  }

  // The card that would land, following the pointer.
  const creationPreview = createMemo<Rect | null>(() => {
    const creation = creationState()

    if (creation === null) {
      return null
    }

    return creationRectFor(creation.type, {
      x: creation.currentWorldX,
      y: creation.currentWorldY,
    })
  })

  function handlePointerDown(
    event: PointerEvent & { currentTarget: HTMLDivElement },
  ) {
    if (event.button === 0 && activeTool() === 'frame') {
      beginCreation(event, event.currentTarget)
      return
    }

    // Middle-drag pans from any tool, the way every canvas app behaves.
    const isMiddleDrag = event.button === 1

    if (event.button !== 0 && !isMiddleDrag) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    // Shift+drag always lassos; otherwise the tool in effect decides whether an
    // empty-canvas drag pans the viewport or draws a marquee.
    const marquees =
      !isMiddleDrag &&
      (event.shiftKey || emptyCanvasIntentOf(toolState()) === 'marquee')

    if (marquees) {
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
    const activeCreation = creationState()

    if (activeCreation?.pointerId === event.pointerId) {
      const world = screenToWorld(event.clientX, event.clientY)
      setCreationState({
        ...activeCreation,
        currentWorldX: world.x,
        currentWorldY: world.y,
      })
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

    // Cards are flat siblings on the page, so a lasso is a plain
    // intersection test — no container/ancestor rules any more.
    const marquee = lassoToRect(lasso)
    const visibleItemIds = new Set(visibleFrameItemIds())
    const hitEntityIds = productionFrames()
      .filter(
        (frame) =>
          visibleItemIds.has(frame.item.id) &&
          rectsIntersect(frame.item, marquee),
      )
      .map((frame) => frame.entity.id)

    const merged = lasso.additive
      ? [...new Set([...props.selectedEntityIds, ...hitEntityIds])]
      : hitEntityIds

    props.onSetSelection(merged)
  }

  function handleFramePointerDown(
    event: PointerEvent & { currentTarget: HTMLElement },
    frame: ProductionFrame,
  ) {
    if (event.button !== 0) {
      return
    }

    // With the placement tool up, a press anywhere places on the page — a
    // card under the pointer does not change what is created.
    if (activeTool() === 'frame') {
      beginCreation(event, event.currentTarget)
      return
    }

    event.stopPropagation()

    // Shift+click toggles membership (handled on click); never starts a drag
    // so a multi-selection can be built without nudging cards around.
    if (event.shiftKey) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    // Pressing a card that is part of the multi-selection drags the whole
    // selection; pressing any other card selects it alone and drags just it.
    const isInSelection = props.selectedEntityIds.includes(frame.entity.id)
    const dragEntityIds = isInSelection
      ? [...props.selectedEntityIds]
      : [frame.entity.id]

    if (!isInSelection) {
      props.onSelectEntity(frame.entity.id)
    }

    gestureSequence += 1
    setFrameDragState({
      pointerId: event.pointerId,
      gestureId: `drag-${gestureSequence}`,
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
    if (creationState()?.pointerId === event.pointerId) {
      handlePointerMove(event)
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
      activeDrag.gestureId,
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

  function handleFramePointerUp(event: PointerEvent) {
    if (creationState()?.pointerId === event.pointerId) {
      handlePointerUp(event)
      return
    }

    const activeDrag = frameDragState()

    if (activeDrag?.pointerId === event.pointerId) {
      event.stopPropagation()

      // A press on an already multi-selected card that never moved is a
      // plain click: collapse the selection to that card.
      if (!activeDrag.hasMoved && !event.shiftKey) {
        props.onSelectEntity(activeDrag.pressedEntityId)
      }

      setFrameDragState(null)
    }
  }

  function handlePointerUp(event: PointerEvent) {
    const activeCreation = creationState()

    if (activeCreation?.pointerId === event.pointerId) {
      event.stopPropagation()
      setCreationState(null)
      finishCreation(activeCreation)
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

  // Zooming from the toolbar or the keyboard holds the centre of the viewport
  // still; only the wheel zooms toward the pointer.
  function zoomToScale(nextScale: number): void {
    const size = ctx.getViewportSize()

    setViewport((current) => {
      const scale = clamp(nextScale, minScale, maxScale)
      const centreX = size.width / 2
      const centreY = size.height / 2
      const worldX = (centreX - current.x) / current.scale
      const worldY = (centreY - current.y) / current.scale

      return {
        x: centreX - worldX * scale,
        y: centreY - worldY * scale,
        scale,
      }
    })
  }

  function zoomBy(multiplier: number): void {
    zoomToScale(viewport().scale * multiplier)
  }

  // Each page starts from the same framing; entering or leaving a page resets
  // the viewport so you always land with your bearings.
  function resetViewport(): void {
    setViewport(initialViewport)
  }

  // The three-stop ladder (docs/10-sequence-pages.md): overview → page →
  // selected card expanded. `[` walks out, `]` walks in.
  function stepView(direction: 1 | -1): boolean {
    if (direction === -1) {
      if (props.activePageId !== null) {
        props.onExitToOverview()
        return true
      }
      return false
    }

    if (props.activePageId === null) {
      const selectedSequence = props.productionEntities.find(
        (entity) =>
          props.selectedEntityIds.includes(entity.id) &&
          entity.type === 'sequence',
      )
      const firstSequence = props.productionEntities.find(
        (entity) => entity.type === 'sequence',
      )
      const target = selectedSequence ?? firstSequence

      if (target === undefined) {
        return false
      }

      props.onEnterPage(target.id)
      return true
    }

    // Already on a page: step into the selection.
    zoomToScale(expandedStepScale)
    return true
  }

  function chooseTool(id: CanvasToolId, options: { locked?: boolean } = {}): void {
    if (!isCanvasToolEnabled(id)) {
      return
    }
    setToolState((current) => selectTool(current, id, options))
  }

  // Registered in the capture phase so Escape can de-escalate the tool before
  // the window-level fallback in App.tsx clears the selection.
  function handleKeyDown(event: KeyboardEvent): void {
    if (isEditingText(event.target) || event.altKey) {
      return
    }

    if (event.key === 'Escape') {
      if (creationState() !== null) {
        setCreationState(null)
        event.preventDefault()
        return
      }

      const next = escapeTool(toolState())

      if (next !== toolState()) {
        setToolState(next)
        event.preventDefault()
      }
      return
    }

    if (event.metaKey || event.ctrlKey) {
      return
    }

    if (event.key === ' ') {
      if (isFocusableChrome(event.target)) {
        return
      }
      if (!event.repeat) {
        setToolState((current) => holdSpace(current, true))
      }
      event.preventDefault()
      return
    }

    if (event.key === '[' || event.key === ']') {
      if (stepView(event.key === ']' ? 1 : -1)) {
        event.preventDefault()
      }
      return
    }

    const tool = toolForShortcut(event.key)

    if (tool !== null && isCanvasToolEnabled(tool)) {
      chooseTool(tool)
      event.preventDefault()
    }
  }

  function handleKeyUp(event: KeyboardEvent): void {
    if (event.key === ' ') {
      setToolState((current) => holdSpace(current, false))
    }
  }

  // A window that loses focus mid-hold would otherwise keep the hand tool on.
  function releaseSpace(): void {
    setToolState((current) => holdSpace(current, false))
  }

  window.addEventListener('keydown', handleKeyDown, { capture: true })
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('blur', releaseSpace)
  onCleanup(() => {
    window.removeEventListener('keydown', handleKeyDown, { capture: true })
    window.removeEventListener('keyup', handleKeyUp)
    window.removeEventListener('blur', releaseSpace)
  })

  return {
    viewport,
    toolState,
    activeTool,
    chooseTool,
    stepView,
    resetViewport,
    panState,
    lassoState,
    frameDragState,
    marqueeRect,
    creationPreview,
    creationType,
    handleWheel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleFramePointerDown,
    handleFramePointerMove,
    handleFramePointerUp,
    zoomBy,
    zoomToScale,
  }
}

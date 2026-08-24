import type { Accessor } from 'solid-js'
import { createMemo, createSignal } from 'solid-js'
import type { Rect } from '../../canvas/canvas-geometry'
import {
  clamp,
  rectContainsRect,
  rectsIntersect,
} from '../../canvas/canvas-geometry'
import { minimumSizeFor } from '../../canvas/canvas-lod'
import { collapseToHighestAncestorIds } from '../../domain/hierarchy'
import type { ProductionFrame } from './frame-types'
import type { InfiniteCanvasProps } from './canvas-props'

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

interface FrameResizeState {
  pointerId: number
  gestureId: string
  itemId: string
  lastX: number
  lastY: number
  minWidth: number
  minHeight: number
}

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
  // Read lazily: the frame memos are defined after this factory runs.
  productionFrames: Accessor<ProductionFrame[]>
  visibleFrameItemIds: Accessor<string[]>
  getViewportElement: () => HTMLDivElement | undefined
}

// Owns every pointer gesture on the canvas — pan, lasso, frame drag, frame
// resize — plus the viewport they all read from. Kept apart from rendering so
// the gesture path can be reworked (rAF batching, compositor drags) without
// touching the component tree.
export function createCanvasGestures(ctx: CanvasGestureContext) {
  const props = ctx.props
  const productionFrames = ctx.productionFrames
  const visibleFrameItemIds = ctx.visibleFrameItemIds

  const [viewport, setViewport] = createSignal<Viewport>(initialViewport)
  const [canvasMode, setCanvasMode] = createSignal<CanvasMode>('pan')
  const [panState, setPanState] = createSignal<PanState | null>(null)
  const [lassoState, setLassoState] = createSignal<LassoState | null>(null)
  const [frameDragState, setFrameDragState] =
    createSignal<FrameDragState | null>(null)
  const [frameResizeState, setFrameResizeState] =
    createSignal<FrameResizeState | null>(null)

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
    gestureSequence += 1
    setFrameResizeState({
      pointerId: event.pointerId,
      gestureId: `resize-${gestureSequence}`,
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
      activeResize.gestureId,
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

  return {
    viewport,
    canvasMode,
    setCanvasMode,
    panState,
    lassoState,
    frameDragState,
    frameResizeState,
    marqueeRect,
    handleWheel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleFramePointerDown,
    handleFramePointerMove,
    handleFramePointerUp,
    zoomBy,
  }
}

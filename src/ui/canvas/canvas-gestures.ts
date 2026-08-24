import type { Accessor } from 'solid-js'
import { createMemo, createSignal, onCleanup } from 'solid-js'
import type { Rect } from '../../canvas/canvas-geometry'
import {
  clamp,
  rectContainsRect,
  rectsIntersect,
} from '../../canvas/canvas-geometry'
import { nextTierScale } from '../../canvas/canvas-lod'
import { minimumSizeFor } from '../../canvas/canvas-lod'
import type { EntityType } from '../../domain/entities'
import { nextEntityName } from '../../domain/naming'
import {
  createCanvasItemId,
  createEntityId,
} from '../../workspace/workspace-store'
import { collapseToHighestAncestorIds } from '../../domain/hierarchy'
import { isEditingText, isFocusableChrome } from '../dom-utils'
import { isCanvasToolEnabled } from '../flags'
import {
  creationRectFor,
  creationTargetAt,
  rectBetween,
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

// Drawing a new frame. The type is fixed at pointer-down from whatever the
// frame under the pointer accepts, so it cannot change mid-drag.
interface CreationState {
  pointerId: number
  type: EntityType
  parentEntityId: string | null
  parentRect: Rect | null
  startWorldX: number
  startWorldY: number
  currentWorldX: number
  currentWorldY: number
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
  getViewportSize: () => { width: number; height: number }
  // Renaming is component state; creation hands straight into it.
  beginRename: (entityId: string) => void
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
  const [toolState, setToolState] = createSignal<ToolState>(initialToolState)
  const activeTool = createMemo(() => activeToolOf(toolState()))
  const [creationState, setCreationState] = createSignal<CreationState | null>(
    null,
  )
  // World point under the pointer, tracked only while a placement tool is up,
  // so the toolbar can name the type that would be created right here.
  const [hoverPoint, setHoverPoint] = createSignal<{
    x: number
    y: number
  } | null>(null)
  // Bumped on every refusal so the same frame can pulse twice in a row.
  const [refusal, setRefusal] = createSignal<{
    entityId: string
    token: number
  } | null>(null)
  let refusalToken = 0
  let refusalTimer: ReturnType<typeof setTimeout> | undefined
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

  function refuse(entityId: string): void {
    refusalToken += 1
    setRefusal({ entityId, token: refusalToken })
    clearTimeout(refusalTimer)
    refusalTimer = setTimeout(() => setRefusal(null), 420)
  }

  // Resolves what a press at this point would create, from the frame under it.
  function targetAt(clientX: number, clientY: number) {
    const world = screenToWorld(clientX, clientY)
    return {
      world,
      target: creationTargetAt(
        world,
        productionFrames(),
        new Set(visibleFrameItemIds()),
      ),
    }
  }

  // The type the frame tool would create where the pointer is now.
  const creationType = createMemo<EntityType | null>(() => {
    if (activeTool() !== 'frame') {
      return null
    }

    const point = hoverPoint()

    if (point === null) {
      return null
    }

    return creationTargetAt(
      point,
      productionFrames(),
      new Set(visibleFrameItemIds()),
    ).type
  })

  function beginCreation(event: PointerEvent, element: HTMLElement): boolean {
    const { world, target } = targetAt(event.clientX, event.clientY)

    if (target.type === null) {
      if (target.parent !== null) {
        refuse(target.parent.entity.id)
      }
      return false
    }

    event.stopPropagation()
    element.setPointerCapture(event.pointerId)
    setFrameDragState(null)
    setFrameResizeState(null)
    setCreationState({
      pointerId: event.pointerId,
      type: target.type,
      parentEntityId: target.parent?.entity.id ?? null,
      parentRect: target.parent?.item ?? null,
      startWorldX: world.x,
      startWorldY: world.y,
      currentWorldX: world.x,
      currentWorldY: world.y,
      hasMoved: false,
    })
    return true
  }

  function finishCreation(creation: CreationState): void {
    const drawn = creation.hasMoved
      ? rectBetween(
          { x: creation.startWorldX, y: creation.startWorldY },
          { x: creation.currentWorldX, y: creation.currentWorldY },
        )
      : null
    const rect = creationRectFor(
      creation.type,
      creation.parentRect,
      { x: creation.startWorldX, y: creation.startWorldY },
      drawn,
    )

    const parent =
      creation.parentEntityId === null
        ? null
        : (props.productionEntities.find(
            (entity) => entity.id === creation.parentEntityId,
          ) ?? null)
    const siblings = props.productionEntities.filter(
      (entity) =>
        entity.parentId === creation.parentEntityId &&
        entity.type === creation.type,
    )
    const entityId = createEntityId(creation.type)

    props.onCreateEntity({
      entityId,
      itemId: createCanvasItemId(entityId),
      type: creation.type,
      name: nextEntityName(creation.type, siblings, parent),
      parentId: creation.parentEntityId,
      rect,
    })
    props.onSelectEntity(entityId)
    // An unlocked tool hands back to Select, so the next drag moves what was
    // just created instead of making another one.
    setToolState((current) => finishPlacement(current))
    ctx.beginRename(entityId)
  }

  const creationPreview = createMemo<Rect | null>(() => {
    const creation = creationState()

    if (creation === null || !creation.hasMoved) {
      return null
    }

    return creationRectFor(
      creation.type,
      creation.parentRect,
      { x: creation.startWorldX, y: creation.startWorldY },
      rectBetween(
        { x: creation.startWorldX, y: creation.startWorldY },
        { x: creation.currentWorldX, y: creation.currentWorldY },
      ),
    )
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
        hasMoved:
          activeCreation.hasMoved ||
          Math.hypot(
            world.x - activeCreation.startWorldX,
            world.y - activeCreation.startWorldY,
          ) *
            viewport().scale >=
            clickMovementThreshold,
      })
      return
    }

    if (activeTool() === 'frame') {
      setHoverPoint(screenToWorld(event.clientX, event.clientY))
    }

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

    // With a placement tool up, a press on a frame creates inside it rather
    // than dragging it.
    if (activeTool() === 'frame') {
      beginCreation(event, event.currentTarget)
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
    if (creationState()?.pointerId === event.pointerId) {
      handlePointerMove(event)
      return
    }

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
    if (creationState()?.pointerId === event.pointerId) {
      handlePointerUp(event)
      return
    }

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
    const activeCreation = creationState()

    if (activeCreation?.pointerId === event.pointerId) {
      event.stopPropagation()
      setCreationState(null)
      finishCreation(activeCreation)
      return
    }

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

  // Steps the viewport between tier presets: "show me the shots".
  function stepTier(direction: 1 | -1): boolean {
    const scale = nextTierScale(viewport().scale, direction)

    if (scale === null) {
      return false
    }

    zoomToScale(scale)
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
      if (stepTier(event.key === ']' ? 1 : -1)) {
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
    clearTimeout(refusalTimer)
    window.removeEventListener('keydown', handleKeyDown, { capture: true })
    window.removeEventListener('keyup', handleKeyUp)
    window.removeEventListener('blur', releaseSpace)
  })

  return {
    viewport,
    toolState,
    activeTool,
    chooseTool,
    stepTier,
    panState,
    lassoState,
    frameDragState,
    frameResizeState,
    marqueeRect,
    creationPreview,
    creationType,
    refusal,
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

import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import type { Rect } from '../../canvas/canvas-geometry'
import {
  alignRects,
  boundingBox,
  distributeRects,
  layoutRectsInGrid,
} from '../../canvas/canvas-geometry'
import {
  currentTierLabel,
  hiddenChildrenHintFor,
  zoomThresholdFor,
} from '../../canvas/canvas-lod'
import { isProductionFrameItem } from '../../canvas/canvas-types'
import { isProductionFrameType } from '../../domain/entities'
import type { MediaItem } from '../../domain/media'
import { findLatestMediaForEntity } from '../../domain/media'
import type { EntityNote } from '../../domain/notes'
import { getNotesForEntity } from '../../domain/notes'
import { CanvasToolbar } from './CanvasToolbar'
import { ProductionFrameCard } from './ProductionFrameCard'
import { QuickLayoutOverlay } from './QuickLayoutOverlay'
import { SelectionMarquee } from './SelectionMarquee'
import { createCanvasGestures } from './canvas-gestures'
import type { InfiniteCanvasProps } from './canvas-props'
import type { ProductionFrame } from './frame-types'

export function InfiniteCanvas(props: InfiniteCanvasProps) {
  let viewportElement: HTMLDivElement | undefined
  const [viewportSize, setViewportSize] = createSignal({
    width: 0,
    height: 0,
  })
  // Which frame is showing its name field. Purely presentational: the rename
  // itself is a command, run on commit.
  const [renamingEntityId, setRenamingEntityId] = createSignal<string | null>(
    null,
  )
  const gestures = createCanvasGestures({
    props,
    productionFrames: () => productionFrames(),
    visibleFrameItemIds: () => visibleFrameItemIds(),
    getViewportElement: () => viewportElement,
    getViewportSize: viewportSize,
    beginRename: setRenamingEntityId,
  })
  const {
    activeTool,
    frameDragState,
    frameResizeState,
    marqueeRect,
    panState,
    toolState,
    viewport,
    zoomBy,
  } = gestures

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
      if (!isProductionFrameItem(item)) {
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
  function arrangeSelection(arrange: (rects: Rect[]) => Rect[]): void {
    props.onArrangeEntities(props.selectedEntityIds, arrange)
  }

  return (
    <section class="canvas-panel" aria-label="Spatial canvas">
      <div
        ref={viewportElement}
        class="canvas-viewport"
        classList={{
          'canvas-viewport--panning': panState() !== null,
          'canvas-viewport--hand': activeTool() === 'hand',
          'canvas-viewport--placing':
            activeTool() !== 'hand' && activeTool() !== 'select',
          // The frame tool refuses outright where nothing may be created.
          'canvas-viewport--blocked':
            activeTool() === 'frame' && gestures.creationType() === null,
        }}
        onWheel={gestures.handleWheel}
        onPointerDown={gestures.handlePointerDown}
        onPointerMove={gestures.handlePointerMove}
        onPointerUp={gestures.handlePointerUp}
        onPointerCancel={gestures.handlePointerUp}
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
                    isRenaming={renamingEntityId() === frame().entity.id}
                    isRefused={
                      gestures.refusal()?.entityId === frame().entity.id
                    }
                    onBeginRename={() =>
                      setRenamingEntityId(frame().entity.id)
                    }
                    onCommitRename={(name) => {
                      props.onRenameEntity(frame().entity.id, name)
                      setRenamingEntityId(null)
                    }}
                    onCancelRename={() => setRenamingEntityId(null)}
                    hiddenChildrenHint={hiddenChildrenHintFor(
                      frame().entity.type,
                      frame().childCount,
                      viewport().scale,
                    )}
                    onSelect={props.onSelectEntity}
                    onToggleSelect={props.onToggleEntitySelection}
                    onPointerDown={gestures.handleFramePointerDown}
                    onPointerMove={gestures.handleFramePointerMove}
                    onPointerUp={gestures.handleFramePointerUp}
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

          <Show when={gestures.creationPreview()}>
            {(rect) => (
              <div
                class="creation-preview"
                aria-hidden="true"
                style={{
                  left: `${rect().x}px`,
                  top: `${rect().y}px`,
                  width: `${rect().width}px`,
                  height: `${rect().height}px`,
                  'border-width': `${2 / viewport().scale}px`,
                }}
              />
            )}
          </Show>
        </div>

        <CanvasToolbar
          toolState={toolState()}
          activeTool={activeTool()}
          scale={viewport().scale}
          tierLabel={currentTierLabel(viewport().scale)}
          creationType={gestures.creationType()}
          onChooseTool={gestures.chooseTool}
          onZoomBy={zoomBy}
          onStepTier={(direction) => gestures.stepTier(direction)}
        />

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

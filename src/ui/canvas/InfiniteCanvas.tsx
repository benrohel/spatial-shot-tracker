import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from 'solid-js'
import type { Rect } from '../../canvas/canvas-geometry'
import {
  alignRects,
  boundingBox,
  distributeRects,
  layoutRectsInGrid,
} from '../../canvas/canvas-geometry'
import { cardDensityFor } from '../../canvas/canvas-lod'
import { isProductionFrameItem } from '../../canvas/canvas-types'
import type { ProductionEntity, ProductionStatus } from '../../domain/entities'
import type { MediaItem } from '../../domain/media'
import { findLatestMediaForEntity } from '../../domain/media'
import type { EntityNote } from '../../domain/notes'
import { getNotesForEntity } from '../../domain/notes'
import { CanvasToolbar } from './CanvasToolbar'
import { QuickLayoutOverlay } from './QuickLayoutOverlay'
import { SelectionMarquee } from './SelectionMarquee'
import { SequenceCoverCard } from './SequenceCoverCard'
import { ShotCard } from './ShotCard'
import { createCanvasGestures } from './canvas-gestures'
import type { InfiniteCanvasProps } from './canvas-props'
import type { ProductionFrame, SequenceSummary } from './frame-types'

export function InfiniteCanvas(props: InfiniteCanvasProps) {
  let viewportElement: HTMLDivElement | undefined
  const [viewportSize, setViewportSize] = createSignal({
    width: 0,
    height: 0,
  })
  // Which card is showing its name field. Purely presentational: the rename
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

  // Entering or leaving a page resets the framing, so every page opens the
  // same way and you never land on some far-flung corner of the last one.
  createEffect(
    on(
      () => props.activePageId,
      () => gestures.resetViewport(),
      { defer: true },
    ),
  )

  const selectedEntityIdSet = createMemo(() => {
    return new Set(props.selectedEntityIds)
  })

  const entityLookup = createMemo(() => {
    return new Map(props.productionEntities.map((entity) => [entity.id, entity]))
  })

  const childrenByParentId = createMemo(() => {
    const children = new Map<string, ProductionEntity[]>()

    for (const entity of props.productionEntities) {
      if (entity.parentId === null) continue
      const siblings = children.get(entity.parentId)
      if (siblings) {
        siblings.push(entity)
      } else {
        children.set(entity.parentId, [entity])
      }
    }

    return children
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

  function summarize(sequence: ProductionEntity): SequenceSummary {
    const children = childrenByParentId()
    const shots = children.get(sequence.id) ?? []
    const statusCounts: Partial<Record<ProductionStatus, number>> = {}
    let taskCount = 0
    let versionCount = 0

    for (const shot of shots) {
      const tasks = children.get(shot.id) ?? []
      taskCount += tasks.length
      for (const task of tasks) {
        statusCounts[task.status] = (statusCounts[task.status] ?? 0) + 1
        versionCount += (children.get(task.id) ?? []).length
      }
    }

    return {
      shotCount: shots.length,
      taskCount,
      versionCount,
      statusCounts,
    }
  }

  // The page filter: shots of the active sequence, or sequence covers on the
  // overview. This is the whole of the containment story now — a card that is
  // not on this page simply does not exist here.
  const productionFrames = createMemo<ProductionFrame[]>(() => {
    const entities = entityLookup()
    const children = childrenByParentId()
    const notesLookup = notesByEntityId()
    const mediaLookup = latestMediaByEntityId()
    const activePageId = props.activePageId

    return props.canvasItems.flatMap((item) => {
      if (!isProductionFrameItem(item)) {
        return []
      }

      const entity = entities.get(item.entityId)

      if (entity === undefined) {
        return []
      }

      const onThisPage =
        activePageId === null
          ? entity.type === 'sequence'
          : entity.type === 'shot' && entity.parentId === activePageId

      if (!onThisPage) {
        return []
      }

      const tasks = entity.type === 'shot' ? (children.get(entity.id) ?? []) : []
      const versions = tasks.flatMap((task) => children.get(task.id) ?? [])

      return [
        {
          item,
          entity,
          childCount: (children.get(entity.id) ?? []).length,
          latestMedia: mediaLookup.get(entity.id) ?? null,
          notes: notesLookup.get(entity.id) ?? [],
          tasks,
          versions,
          summary: entity.type === 'sequence' ? summarize(entity) : null,
        },
      ]
    })
  })

  const framesByItemId = createMemo(() => {
    return new Map(productionFrames().map((frame) => [frame.item.id, frame]))
  })

  // Stable string ids keep <For> from recreating card DOM (and killing
  // pointer capture) on every drag tick.
  const visibleFrameItemIds = createMemo(() => {
    return productionFrames().map((frame) => frame.item.id)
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

  function arrangeSelection(arrange: (rects: Rect[]) => Rect[]): void {
    props.onArrangeEntities(props.selectedEntityIds, arrange)
  }

  const activeSequence = createMemo<ProductionEntity | null>(() => {
    const pageId = props.activePageId
    return pageId === null ? null : (entityLookup().get(pageId) ?? null)
  })

  const projectEntity = createMemo<ProductionEntity | null>(() => {
    return (
      props.productionEntities.find((entity) => entity.type === 'project') ??
      null
    )
  })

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
                  <Show
                    when={frame().entity.type === 'sequence'}
                    fallback={
                      <ShotCard
                        frame={frame()}
                        density={cardDensityFor(
                          viewport().scale,
                          selectedEntityIdSet().has(frame().entity.id),
                        )}
                        isSelected={selectedEntityIdSet().has(frame().entity.id)}
                        isDragging={
                          frameDragState()?.entityIds.includes(
                            frame().entity.id,
                          ) === true
                        }
                        isRenaming={renamingEntityId() === frame().entity.id}
                        onBeginRename={() =>
                          setRenamingEntityId(frame().entity.id)
                        }
                        onCommitRename={(name) => {
                          props.onRenameEntity(frame().entity.id, name)
                          setRenamingEntityId(null)
                        }}
                        onCancelRename={() => setRenamingEntityId(null)}
                        onSelect={props.onSelectEntity}
                        onToggleSelect={props.onToggleEntitySelection}
                        onPointerDown={gestures.handleFramePointerDown}
                        onPointerMove={gestures.handleFramePointerMove}
                        onPointerUp={gestures.handleFramePointerUp}
                      />
                    }
                  >
                    <SequenceCoverCard
                      frame={frame()}
                      isSelected={selectedEntityIdSet().has(frame().entity.id)}
                      isDragging={
                        frameDragState()?.entityIds.includes(
                          frame().entity.id,
                        ) === true
                      }
                      isRenaming={renamingEntityId() === frame().entity.id}
                      onOpen={props.onEnterPage}
                      onBeginRename={() =>
                        setRenamingEntityId(frame().entity.id)
                      }
                      onCommitRename={(name) => {
                        props.onRenameEntity(frame().entity.id, name)
                        setRenamingEntityId(null)
                      }}
                      onCancelRename={() => setRenamingEntityId(null)}
                      onSelect={props.onSelectEntity}
                      onToggleSelect={props.onToggleEntitySelection}
                      onPointerDown={gestures.handleFramePointerDown}
                      onPointerMove={gestures.handleFramePointerMove}
                      onPointerUp={gestures.handleFramePointerUp}
                    />
                  </Show>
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

        {/* Where you are standing: the breadcrumb is the only hierarchy the
            canvas shows. */}
        <div class="canvas-breadcrumb">
          <Show when={activeSequence()}>
            <button
              type="button"
              class="canvas-breadcrumb__back"
              title="Back to overview — ["
              onClick={() => props.onExitToOverview()}
            >
              ‹
            </button>
          </Show>
          <span class="canvas-breadcrumb__project">
            {projectEntity()?.name ?? 'Untitled project'}
          </span>
          <Show when={activeSequence()}>
            {(sequence) => (
              <>
                <span class="canvas-breadcrumb__separator">/</span>
                <span class="canvas-breadcrumb__page">{sequence().name}</span>
              </>
            )}
          </Show>
          <Show when={activeSequence() === null}>
            <span class="canvas-breadcrumb__separator">/</span>
            <span class="canvas-breadcrumb__page">Overview</span>
          </Show>
        </div>

        <CanvasToolbar
          toolState={toolState()}
          activeTool={activeTool()}
          scale={viewport().scale}
          tierLabel={activeSequence() === null ? 'Overview' : 'Sequence'}
          creationType={gestures.creationType()}
          onChooseTool={gestures.chooseTool}
          onZoomBy={zoomBy}
          onStepTier={(direction) => gestures.stepView(direction)}
        />

        <Show when={selectedFrames().length >= 2 && selectionBounds()}>
          {(bounds) => (
            <QuickLayoutOverlay
              bounds={bounds()}
              viewport={viewport()}
              viewportSize={viewportSize()}
              selectedCount={selectedFrames().length}
              isEnabled={true}
              disabledHint=""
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

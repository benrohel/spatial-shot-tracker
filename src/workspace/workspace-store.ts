import { createSignal } from 'solid-js'
import type { Rect } from '../canvas/canvas-geometry'
import {
  applyArrangeEntities,
  applyMoveEntitiesBy,
  applyResizeItemBy,
} from '../canvas/canvas-store'
import type { CanvasItem, ProductionFrameItem } from '../canvas/canvas-types'
import { isProductionFrameItem } from '../canvas/canvas-types'
import { cardSizeFor, deriveSequencePageLayout } from '../canvas/derive-layout'
import type { Command } from '../commands/command-stack'
import { createCommandStack } from '../commands/command-stack'
import type { EntityType, ProductionEntity } from '../domain/entities'

// The workspace is the two systems side by side: production entities are the
// authoritative data, canvas items are where they sit. They stay separate
// types with separate reducers — but they share one history, because creating
// an entity writes to both and has to undo as one act.
export interface WorkspaceState {
  entities: ProductionEntity[]
  items: CanvasItem[]
}

// Preserving identity when nothing changed is what keeps no-ops out of history.
function withItems(state: WorkspaceState, items: CanvasItem[]): WorkspaceState {
  return items === state.items ? state : { ...state, items }
}

export function moveEntitiesCommand(
  entityIds: string[],
  deltaX: number,
  deltaY: number,
  gestureId?: string,
): Command<WorkspaceState> {
  return {
    label:
      entityIds.length > 1 ? `Move ${entityIds.length} cards` : 'Move card',
    coalesceKey: gestureId,
    apply: (state) =>
      withItems(
        state,
        applyMoveEntitiesBy(state.items, entityIds, deltaX, deltaY),
      ),
  }
}

export function resizeItemCommand(
  itemId: string,
  deltaWidth: number,
  deltaHeight: number,
  minWidth: number,
  minHeight: number,
  gestureId?: string,
): Command<WorkspaceState> {
  return {
    label: 'Resize item',
    coalesceKey: gestureId,
    apply: (state) =>
      withItems(
        state,
        applyResizeItemBy(
          state.items,
          itemId,
          deltaWidth,
          deltaHeight,
          minWidth,
          minHeight,
        ),
      ),
  }
}

export function arrangeEntitiesCommand(
  entityIds: string[],
  arrange: (rects: Rect[]) => Rect[],
): Command<WorkspaceState> {
  return {
    label: 'Arrange cards',
    apply: (state) =>
      withItems(
        state,
        applyArrangeEntities(state.items, entityIds, arrange),
      ),
  }
}

// Ids are generated before the command runs, so redo reuses the same one and
// anything that referenced the created entity still resolves.
let entitySequence = 0

export function createEntityId(type: EntityType): string {
  entitySequence += 1
  return `${type}-${entitySequence}`
}

export function createCanvasItemId(entityId: string): string {
  return `canvas-${entityId}`
}

// Only shots and sequences live as cards; tasks and versions render inside
// the shot card and never get canvas items (docs/10-sequence-pages.md).
function hasCanvasCard(type: EntityType): boolean {
  return type === 'shot' || type === 'sequence'
}

export interface CreateEntityRequest {
  entityId: string
  itemId: string
  type: EntityType
  name: string
  parentId: string | null
  rect: Rect
}

// The seam the domain model asks for: one command, two writes, one undo entry.
// Neither store knows about the other.
export function createEntityCommand(
  request: CreateEntityRequest,
): Command<WorkspaceState> {
  return {
    label: `Create ${request.type}`,
    apply: (state) => {
      if (state.entities.some((entity) => entity.id === request.entityId)) {
        return state
      }

      const entity: ProductionEntity = {
        id: request.entityId,
        type: request.type,
        name: request.name,
        parentId: request.parentId,
        status: 'not-started',
      }
      const entities = [...state.entities, entity]

      if (!hasCanvasCard(request.type)) {
        return { entities, items: state.items }
      }

      const size = cardSizeFor(request.type)
      const item: ProductionFrameItem = {
        id: request.itemId,
        type: 'production-frame',
        entityId: request.entityId,
        x: request.rect.x,
        y: request.rect.y,
        width: size.width,
        height: size.height,
      }

      return { entities, items: [...state.items, item] }
    },
  }
}

// Changing sequence is an explicit act, never a side effect of dragging: one
// command rewrites the shot's parent and re-places its card on the
// destination page, and both come back out of history as one act.
export function reparentEntityCommand(
  entityId: string,
  newParentId: string,
): Command<WorkspaceState> {
  return {
    label: 'Move to sequence',
    apply: (state) => {
      const target = state.entities.find((entity) => entity.id === entityId)
      const destination = state.entities.find(
        (entity) => entity.id === newParentId,
      )

      if (
        target === undefined ||
        destination === undefined ||
        target.type !== 'shot' ||
        destination.type !== 'sequence' ||
        target.parentId === newParentId
      ) {
        return state
      }

      const entities = state.entities.map((entity) =>
        entity.id === entityId ? { ...entity, parentId: newParentId } : entity,
      )

      // Re-place the card among the destination page's existing items; its
      // old page-local position means nothing on the new page.
      const otherItems = state.items.filter(
        (item) => !(isProductionFrameItem(item) && item.entityId === entityId),
      )
      const placed = deriveSequencePageLayout(newParentId, entities, otherItems)
      const newItem = placed.find((item) => item.entityId === entityId)

      if (newItem === undefined) {
        return { entities, items: state.items }
      }

      return { entities, items: [...otherItems, newItem] }
    },
  }
}

export function renameEntityCommand(
  entityId: string,
  name: string,
): Command<WorkspaceState> {
  return {
    label: 'Rename',
    apply: (state) => {
      const target = state.entities.find((entity) => entity.id === entityId)

      if (target === undefined || target.name === name) {
        return state
      }

      return {
        ...state,
        entities: state.entities.map((entity) =>
          entity.id === entityId ? { ...entity, name } : entity,
        ),
      }
    },
  }
}

export interface WorkspaceStore {
  entities: () => ProductionEntity[]
  items: () => CanvasItem[]
  moveEntitiesBy(
    entityIds: string[],
    deltaX: number,
    deltaY: number,
    gestureId?: string,
  ): void
  resizeItemBy(
    itemId: string,
    deltaWidth: number,
    deltaHeight: number,
    minWidth: number,
    minHeight: number,
    gestureId?: string,
  ): void
  arrangeEntities(entityIds: string[], arrange: (rects: Rect[]) => Rect[]): void
  createEntity(request: CreateEntityRequest): void
  reparentEntity(entityId: string, newParentId: string): void
  renameEntity(entityId: string, name: string): void
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
}

export function createWorkspaceStore(
  initialEntities: ProductionEntity[],
  initialItems: CanvasItem[],
): WorkspaceStore {
  // Two signals rather than one combined one: a move leaves the entity array
  // untouched, and signal equality is identity, so entity consumers do not wake
  // up for every pointer event. The command stack sees them as one state.
  const [entities, setEntities] = createSignal<ProductionEntity[]>(
    initialEntities,
  )
  const [items, setItems] = createSignal<CanvasItem[]>(initialItems)
  // History depth is not reactive on its own, so a version signal lets the UI
  // track whether undo/redo are available.
  const [historyVersion, setHistoryVersion] = createSignal(0)
  const history = createCommandStack<WorkspaceState>({
    read: () => ({ entities: entities(), items: items() }),
    write: (next) => {
      setEntities(() => next.entities)
      setItems(() => next.items)
    },
  })

  function run(command: Command<WorkspaceState>): void {
    history.run(command)
    setHistoryVersion((version) => version + 1)
  }

  return {
    entities,
    items,
    moveEntitiesBy: (entityIds, deltaX, deltaY, gestureId) => {
      run(moveEntitiesCommand(entityIds, deltaX, deltaY, gestureId))
    },
    resizeItemBy: (
      itemId,
      deltaWidth,
      deltaHeight,
      minWidth,
      minHeight,
      gestureId,
    ) => {
      run(
        resizeItemCommand(
          itemId,
          deltaWidth,
          deltaHeight,
          minWidth,
          minHeight,
          gestureId,
        ),
      )
    },
    arrangeEntities: (entityIds, arrange) => {
      run(arrangeEntitiesCommand(entityIds, arrange))
    },
    createEntity: (request) => {
      run(createEntityCommand(request))
    },
    reparentEntity: (entityId, newParentId) => {
      run(reparentEntityCommand(entityId, newParentId))
    },
    renameEntity: (entityId, name) => {
      run(renameEntityCommand(entityId, name))
    },
    undo: () => {
      history.undo()
      setHistoryVersion((version) => version + 1)
    },
    redo: () => {
      history.redo()
      setHistoryVersion((version) => version + 1)
    },
    canUndo: () => {
      historyVersion()
      return history.canUndo()
    },
    canRedo: () => {
      historyVersion()
      return history.canRedo()
    },
  }
}

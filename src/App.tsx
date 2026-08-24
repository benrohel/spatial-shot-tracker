import { createMemo, createSignal, onCleanup } from 'solid-js'
import './App.css'
import { createCanvasStore } from './canvas/canvas-store'
import { mockCanvasItems } from './data/mockCanvasLayout'
import { mockMediaItems } from './data/mockMedia'
import { mockEntityNotes } from './data/mockNotes'
import {
  getProductionChildren,
  mockProductionEntities,
} from './data/mockProduction'
import type { EntityType, ProductionEntity } from './domain/entities'
import { InfiniteCanvas } from './ui/canvas/InfiniteCanvas'

function App() {
  // Selection order matters: the last id is the "primary" entity shown in
  // the Inspector and highlighted in the tree.
  const [selectedEntityIds, setSelectedEntityIds] = createSignal<string[]>([
    'project-aurora',
  ])
  const canvasStore = createCanvasStore(mockCanvasItems, mockProductionEntities)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = createSignal(false)
  const [isInspectorCollapsed, setIsInspectorCollapsed] = createSignal(false)
  const entityLookup = createMemo(() => {
    return new Map(mockProductionEntities.map((entity) => [entity.id, entity]))
  })
  const primarySelectedEntityId = createMemo<string | null>(() => {
    const ids = selectedEntityIds()
    return ids.length > 0 ? ids[ids.length - 1] : null
  })
  const selectedEntity = createMemo(() => {
    const primaryId = primarySelectedEntityId()
    return primaryId === null ? null : (entityLookup().get(primaryId) ?? null)
  })

  function selectEntity(entityId: string): void {
    setSelectedEntityIds([entityId])
  }

  function toggleEntitySelection(entityId: string): void {
    setSelectedEntityIds((current) =>
      current.includes(entityId)
        ? current.filter((id) => id !== entityId)
        : [...current, entityId],
    )
  }

  function clearSelection(): void {
    setSelectedEntityIds([])
  }

  // Typing in a field must never reach the canvas shortcuts.
  function isEditingText(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false
    }
    return (
      target.isContentEditable ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT'
    )
  }

  // Grid-picker (and any future popover) consumes Escape via preventDefault
  // before it reaches this fallback, so closing a popover never also clears
  // the selection.
  function handleWindowKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      clearSelection()
      return
    }

    if (isEditingText(event.target) || event.defaultPrevented) {
      return
    }

    const isUndoChord =
      (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z'

    if (!isUndoChord) {
      return
    }

    event.preventDefault()

    if (event.shiftKey) {
      canvasStore.redo()
    } else {
      canvasStore.undo()
    }
  }

  window.addEventListener('keydown', handleWindowKeyDown)
  onCleanup(() => window.removeEventListener('keydown', handleWindowKeyDown))
  const projectCount = mockProductionEntities.filter(
    (entity) => entity.type === 'project',
  ).length
  const sequenceCount = mockProductionEntities.filter(
    (entity) => entity.type === 'sequence',
  ).length
  const shotCount = mockProductionEntities.filter(
    (entity) => entity.type === 'shot',
  ).length
  const taskCount = mockProductionEntities.filter(
    (entity) => entity.type === 'task',
  ).length
  const versionCount = mockProductionEntities.filter(
    (entity) => entity.type === 'version',
  ).length
  const rootProjects = mockProductionEntities.filter(
    (entity) => entity.type === 'project',
  )

  return (
    <main
      class="app-shell"
      classList={{
        'app-shell--inspector-collapsed': isInspectorCollapsed(),
        'app-shell--sidebar-collapsed': isSidebarCollapsed(),
      }}
    >
      <aside
        class="sidebar"
        classList={{ 'sidebar--collapsed': isSidebarCollapsed() }}
        aria-label="Production tree"
      >
        <button
          type="button"
          class="panel-toggle panel-toggle--sidebar"
          aria-expanded={!isSidebarCollapsed()}
          aria-label={
            isSidebarCollapsed()
              ? 'Expand production tree'
              : 'Collapse production tree'
          }
          title={
            isSidebarCollapsed()
              ? 'Expand production tree'
              : 'Collapse production tree'
          }
          onClick={() => setIsSidebarCollapsed((isCollapsed) => !isCollapsed)}
        >
          {isSidebarCollapsed() ? '>' : '<'}
        </button>

        {!isSidebarCollapsed() && (
          <>
            <div class="sidebar__header">
              <p class="eyebrow">Spatial Shot Tracker</p>
              <h1>Project Aurora</h1>
            </div>

            <dl class="stats">
              <div>
                <dt>Projects</dt>
                <dd>{projectCount}</dd>
              </div>
              <div>
                <dt>Sequences</dt>
                <dd>{sequenceCount}</dd>
              </div>
              <div>
                <dt>Shots</dt>
                <dd>{shotCount}</dd>
              </div>
              <div>
                <dt>Tasks</dt>
                <dd>{taskCount}</dd>
              </div>
              <div>
                <dt>Versions</dt>
                <dd>{versionCount}</dd>
              </div>
            </dl>

            <section class="tree">
              <h2>Hierarchy</h2>
              <ul>
                {rootProjects.map((project) => (
                  <ProductionTreeNode
                    entity={project}
                    selectedEntityId={primarySelectedEntityId()}
                    onSelect={selectEntity}
                  />
                ))}
              </ul>
            </section>
          </>
        )}
      </aside>

      <InfiniteCanvas
        canvasItems={canvasStore.items()}
        productionEntities={mockProductionEntities}
        mediaItems={mockMediaItems}
        entityNotes={mockEntityNotes}
        selectedEntityIds={selectedEntityIds()}
        onSelectEntity={selectEntity}
        onToggleEntitySelection={toggleEntitySelection}
        onSetSelection={(entityIds) => setSelectedEntityIds(entityIds)}
        onClearSelection={clearSelection}
        onMoveEntities={(entityIds, deltaX, deltaY, gestureId) => {
          canvasStore.moveEntitiesBy(entityIds, deltaX, deltaY, gestureId)
        }}
        onArrangeEntities={(entityIds, arrange) => {
          canvasStore.arrangeEntities(entityIds, arrange)
        }}
        onResizeCanvasItem={(
          itemId,
          deltaWidth,
          deltaHeight,
          minWidth,
          minHeight,
          gestureId,
        ) => {
          canvasStore.resizeItemBy(
            itemId,
            deltaWidth,
            deltaHeight,
            minWidth,
            minHeight,
            gestureId,
          )
        }}
      />

      <InspectorPanel
        entity={selectedEntity()}
        parent={getParentEntity(selectedEntity(), entityLookup())}
        isCollapsed={isInspectorCollapsed()}
        onToggleCollapsed={() =>
          setIsInspectorCollapsed((isCollapsed) => !isCollapsed)
        }
      />
    </main>
  )
}

function childrenFor(entity: ProductionEntity): ProductionEntity[] {
  const childType = childTypeFor(entity.type)

  if (childType === null) {
    return []
  }

  return getProductionChildren(entity.id).filter(
    (child) => child.type === childType,
  )
}

function childTypeFor(type: EntityType): EntityType | null {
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

function getParentEntity(
  entity: ProductionEntity | null,
  entities: Map<string, ProductionEntity>,
): ProductionEntity | null {
  if (entity?.parentId === null || entity === null) {
    return null
  }

  return entities.get(entity.parentId) ?? null
}

function ProductionTreeNode(props: {
  entity: ProductionEntity
  selectedEntityId: string | null
  onSelect: (entityId: string) => void
}) {
  const children = childrenFor(props.entity)

  return (
    <li>
      <button
        type="button"
        class="tree-item"
        classList={{
          'tree-item--selected': props.entity.id === props.selectedEntityId,
        }}
        onClick={() => props.onSelect(props.entity.id)}
      >
        <span class={`tree-item__type tree-item__type--${props.entity.type}`}>
          {props.entity.type}
        </span>
        <span>{props.entity.name}</span>
      </button>

      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <ProductionTreeNode
              entity={child}
              selectedEntityId={props.selectedEntityId}
              onSelect={props.onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function InspectorPanel(props: {
  entity: ProductionEntity | null
  parent: ProductionEntity | null
  isCollapsed: boolean
  onToggleCollapsed: () => void
}) {
  const metadataEntries = () => Object.entries(props.entity?.metadata ?? {})

  return (
    <aside
      class="inspector"
      classList={{ 'inspector--collapsed': props.isCollapsed }}
      aria-label="Inspector"
    >
      <button
        type="button"
        class="panel-toggle panel-toggle--inspector"
        aria-expanded={!props.isCollapsed}
        aria-label={props.isCollapsed ? 'Expand inspector' : 'Collapse inspector'}
        title={props.isCollapsed ? 'Expand inspector' : 'Collapse inspector'}
        onClick={props.onToggleCollapsed}
      >
        {props.isCollapsed ? '<' : '>'}
      </button>

      {!props.isCollapsed && (
        <>
          <div class="inspector__header">
            <p class="eyebrow">Inspector</p>
            <h2>{props.entity?.name ?? 'No selection'}</h2>
          </div>

          {props.entity !== null && (
            <>
              <dl class="inspector-fields">
                <div>
                  <dt>Type</dt>
                  <dd>{props.entity.type}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{props.entity.status}</dd>
                </div>
                <div>
                  <dt>Parent</dt>
                  <dd>{props.parent?.name ?? 'None'}</dd>
                </div>
                <div>
                  <dt>ID</dt>
                  <dd>{props.entity.id}</dd>
                </div>
              </dl>

              {props.entity.description !== undefined && (
                <section class="inspector-section">
                  <h3>Description</h3>
                  <p>{props.entity.description}</p>
                </section>
              )}

              <section class="inspector-section">
                <h3>Metadata</h3>
                {metadataEntries().length > 0 ? (
                  <dl class="metadata-list">
                    {metadataEntries().map(([key, value]) => (
                      <div>
                        <dt>{key}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p>No metadata</p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </aside>
  )
}

export default App

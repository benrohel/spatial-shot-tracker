import { For, Show, createMemo, createSignal, onCleanup } from 'solid-js'
import './App.css'

import { mockCanvasItems } from './data/mockCanvasLayout'
import { mockMediaItems } from './data/mockMedia'
import { mockEntityNotes } from './data/mockNotes'
import { mockProductionEntities } from './data/mockProduction'
import type { EntityType, ProductionEntity } from './domain/entities'
import { createViewStore } from './workspace/view-store'
import { createWorkspaceStore } from './workspace/workspace-store'
import { InfiniteCanvas } from './ui/canvas/InfiniteCanvas'

function App() {
  // Selection order matters: the last id is the "primary" entity shown in
  // the Inspector and highlighted in the sidebar.
  const [selectedEntityIds, setSelectedEntityIds] = createSignal<string[]>([])
  const workspace = createWorkspaceStore(mockProductionEntities, mockCanvasItems)
  // Where the canvas is standing. View state, never history.
  const view = createViewStore()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = createSignal(false)
  const [isInspectorCollapsed, setIsInspectorCollapsed] = createSignal(false)
  const entityLookup = createMemo(() => {
    return new Map(workspace.entities().map((entity) => [entity.id, entity]))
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

  function enterPage(sequenceId: string): void {
    view.enterPage(sequenceId)
    clearSelection()
  }

  function exitToOverview(): void {
    view.exitToOverview()
    clearSelection()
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

  // Popovers consume Escape via preventDefault before it reaches this
  // fallback, so closing one never also clears the selection.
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
      workspace.redo()
    } else {
      workspace.undo()
    }
  }

  window.addEventListener('keydown', handleWindowKeyDown)
  onCleanup(() => window.removeEventListener('keydown', handleWindowKeyDown))

  const countByType = createMemo(() => {
    const counts = new Map<EntityType, number>()
    for (const entity of workspace.entities()) {
      counts.set(entity.type, (counts.get(entity.type) ?? 0) + 1)
    }
    return counts
  })

  function countOf(type: EntityType): number {
    return countByType().get(type) ?? 0
  }

  const sequences = createMemo(() =>
    workspace.entities().filter((entity) => entity.type === 'sequence'),
  )

  const shotCountBySequenceId = createMemo(() => {
    const counts = new Map<string, number>()
    for (const entity of workspace.entities()) {
      if (entity.type === 'shot' && entity.parentId !== null) {
        counts.set(entity.parentId, (counts.get(entity.parentId) ?? 0) + 1)
      }
    }
    return counts
  })

  const projectEntity = createMemo(() =>
    workspace.entities().find((entity) => entity.type === 'project'),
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
        aria-label="Pages"
      >
        <button
          type="button"
          class="panel-toggle panel-toggle--sidebar"
          aria-expanded={!isSidebarCollapsed()}
          aria-label={isSidebarCollapsed() ? 'Expand pages' : 'Collapse pages'}
          title={isSidebarCollapsed() ? 'Expand pages' : 'Collapse pages'}
          onClick={() => setIsSidebarCollapsed((isCollapsed) => !isCollapsed)}
        >
          {isSidebarCollapsed() ? '>' : '<'}
        </button>

        {!isSidebarCollapsed() && (
          <>
            <div class="sidebar__header">
              <p class="eyebrow">Spatial Shot Tracker</p>
              <h1>{projectEntity()?.name ?? 'Untitled project'}</h1>
            </div>

            <dl class="stats">
              <div>
                <dt>Sequences</dt>
                <dd>{countOf('sequence')}</dd>
              </div>
              <div>
                <dt>Shots</dt>
                <dd>{countOf('shot')}</dd>
              </div>
              <div>
                <dt>Tasks</dt>
                <dd>{countOf('task')}</dd>
              </div>
              <div>
                <dt>Versions</dt>
                <dd>{countOf('version')}</dd>
              </div>
            </dl>

            <section class="pages" aria-label="Pages">
              <h2>Pages</h2>
              <ul class="pages__list">
                <li>
                  <button
                    type="button"
                    class="page-item page-item--overview"
                    classList={{
                      'page-item--active': view.activePageId() === null,
                    }}
                    onClick={() => exitToOverview()}
                  >
                    <span class="page-item__name">Overview</span>
                    <span class="page-item__count">
                      {countOf('sequence')} seq
                    </span>
                  </button>
                </li>
                <For each={sequences()}>
                  {(sequence) => (
                    <li>
                      <button
                        type="button"
                        class="page-item"
                        classList={{
                          'page-item--active':
                            view.activePageId() === sequence.id,
                        }}
                        onClick={() => enterPage(sequence.id)}
                      >
                        <span class="page-item__name">{sequence.name}</span>
                        <span class="page-item__count">
                          {shotCountBySequenceId().get(sequence.id) ?? 0} shots
                        </span>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </>
        )}
      </aside>

      <InfiniteCanvas
        canvasItems={workspace.items()}
        productionEntities={workspace.entities()}
        mediaItems={mockMediaItems}
        entityNotes={mockEntityNotes}
        selectedEntityIds={selectedEntityIds()}
        activePageId={view.activePageId()}
        onEnterPage={enterPage}
        onExitToOverview={exitToOverview}
        onSelectEntity={selectEntity}
        onToggleEntitySelection={toggleEntitySelection}
        onSetSelection={(entityIds) => setSelectedEntityIds(entityIds)}
        onClearSelection={clearSelection}
        onMoveEntities={(entityIds, deltaX, deltaY, gestureId) => {
          workspace.moveEntitiesBy(entityIds, deltaX, deltaY, gestureId)
        }}
        onArrangeEntities={(entityIds, arrange) => {
          workspace.arrangeEntities(entityIds, arrange)
        }}
        onCreateEntity={(request) => {
          workspace.createEntity(request)
        }}
        onRenameEntity={(entityId, name) => {
          workspace.renameEntity(entityId, name)
        }}
      />

      <InspectorPanel
        entity={selectedEntity()}
        parent={getParentEntity(selectedEntity(), entityLookup())}
        sequences={sequences()}
        isCollapsed={isInspectorCollapsed()}
        onToggleCollapsed={() =>
          setIsInspectorCollapsed((isCollapsed) => !isCollapsed)
        }
        onMoveToSequence={(entityId, sequenceId) => {
          workspace.reparentEntity(entityId, sequenceId)
        }}
      />
    </main>
  )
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

function InspectorPanel(props: {
  entity: ProductionEntity | null
  parent: ProductionEntity | null
  sequences: ProductionEntity[]
  isCollapsed: boolean
  onToggleCollapsed: () => void
  onMoveToSequence: (entityId: string, sequenceId: string) => void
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
                <Show when={props.entity.assignee}>
                  <div>
                    <dt>Assignee</dt>
                    <dd>{props.entity.assignee}</dd>
                  </div>
                </Show>
                <div>
                  <dt>Parent</dt>
                  <dd>{props.parent?.name ?? 'None'}</dd>
                </div>
                <div>
                  <dt>ID</dt>
                  <dd>{props.entity.id}</dd>
                </div>
              </dl>

              <Show when={props.entity.type === 'shot'}>
                <section class="inspector-section">
                  <h3>Move to sequence</h3>
                  {/* Reparenting is never an accident: an explicit act here,
                      one command, one undo entry. */}
                  <select
                    class="inspector-move"
                    aria-label="Move to sequence"
                    value={props.entity.parentId ?? ''}
                    onChange={(event) => {
                      const entity = props.entity
                      const sequenceId = event.currentTarget.value
                      if (entity !== null && sequenceId !== entity.parentId) {
                        props.onMoveToSequence(entity.id, sequenceId)
                      }
                    }}
                  >
                    <For each={props.sequences}>
                      {(sequence) => (
                        <option value={sequence.id}>{sequence.name}</option>
                      )}
                    </For>
                  </select>
                </section>
              </Show>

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

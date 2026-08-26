import type { Rect } from '../../canvas/canvas-geometry'
import type { CreateEntityRequest } from '../../workspace/workspace-store'
import type { CanvasItem } from '../../canvas/canvas-types'
import type { ProductionEntity } from '../../domain/entities'
import type { MediaItem } from '../../domain/media'
import type { EntityNote } from '../../domain/notes'

export interface InfiniteCanvasProps {
  canvasItems: CanvasItem[]
  productionEntities: ProductionEntity[]
  mediaItems: MediaItem[]
  entityNotes: EntityNote[]
  selectedEntityIds: string[]
  // Which page the canvas is showing: a sequence id, or null for the
  // overview. Owned by the view store — never by history.
  activePageId: string | null
  onEnterPage: (sequenceId: string) => void
  onExitToOverview: () => void
  onSelectEntity: (entityId: string) => void
  onToggleEntitySelection: (entityId: string) => void
  onSetSelection: (entityIds: string[]) => void
  onClearSelection: () => void
  onMoveEntities: (
    entityIds: string[],
    deltaX: number,
    deltaY: number,
    gestureId?: string,
  ) => void
  onArrangeEntities: (
    entityIds: string[],
    arrange: (rects: Rect[]) => Rect[],
  ) => void
  onCreateEntity: (request: CreateEntityRequest) => void
  onRenameEntity: (entityId: string, name: string) => void
}

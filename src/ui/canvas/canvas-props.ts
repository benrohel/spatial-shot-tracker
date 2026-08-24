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
  onResizeCanvasItem: (
    itemId: string,
    deltaWidth: number,
    deltaHeight: number,
    minWidth: number,
    minHeight: number,
    gestureId?: string,
  ) => void
  onCreateEntity: (request: CreateEntityRequest) => void
  onRenameEntity: (entityId: string, name: string) => void
}

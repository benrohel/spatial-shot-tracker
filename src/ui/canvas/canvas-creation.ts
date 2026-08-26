import type { Rect } from '../../canvas/canvas-geometry'
import { cardSizeFor } from '../../canvas/derive-layout'
import type { EntityType, ProductionEntity } from '../../domain/entities'

// What a press on the canvas creates. The type is never chosen by the user —
// it is whatever the active page accepts, so an illegal hierarchy cannot be
// drawn in the first place. On a sequence page the target parent *is* the
// page: empty canvas creates a shot. On the overview it creates a sequence.
export function creationTypeFor(activePageId: string | null): EntityType {
  return activePageId === null ? 'sequence' : 'shot'
}

// A sequence created on the overview belongs to the project; a shot belongs
// to the page. Null only when there is no project to attach a sequence to.
export function creationParentIdFor(
  activePageId: string | null,
  entities: ProductionEntity[],
): string | null {
  if (activePageId !== null) {
    return activePageId
  }

  return entities.find((entity) => entity.type === 'project')?.id ?? null
}

// Cards have a fixed footprint, so creation places one centred on the
// pointer — there is nothing to draw out.
export function creationRectFor(
  type: EntityType,
  anchor: { x: number; y: number },
): Rect {
  const size = cardSizeFor(type)

  return {
    x: anchor.x - size.width / 2,
    y: anchor.y - size.height / 2,
    width: size.width,
    height: size.height,
  }
}

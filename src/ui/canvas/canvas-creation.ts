import type { Rect } from '../../canvas/canvas-geometry'
import { frameChildInsets } from '../../canvas/canvas-geometry'
import { frameDepthFor, minimumSizeFor } from '../../canvas/canvas-lod'
import { baseFrameSizes } from '../../canvas/derive-layout'
import type { EntityType } from '../../domain/entities'
import { childEntityTypeFor, rootEntityType } from '../../domain/entities'
import type { ProductionFrame } from './frame-types'

// Where a new frame would go, and what type it would be. The type is never
// chosen by the user — it is whatever the frame under the pointer accepts, so
// an illegal hierarchy cannot be drawn in the first place.

export interface CreationTarget {
  parent: ProductionFrame | null
  // null when the frame under the pointer accepts no children at all.
  type: EntityType | null
}

function containsPoint(rect: Rect, point: { x: number; y: number }): boolean {
  return (
    point.x >= rect.x &&
    point.y >= rect.y &&
    point.x <= rect.x + rect.width &&
    point.y <= rect.y + rect.height
  )
}

export function creationTargetAt(
  point: { x: number; y: number },
  frames: ProductionFrame[],
  visibleItemIds: Set<string>,
): CreationTarget {
  let deepest: ProductionFrame | null = null

  for (const frame of frames) {
    if (!visibleItemIds.has(frame.item.id) || !containsPoint(frame.item, point)) {
      continue
    }

    if (
      deepest === null ||
      frameDepthFor(frame.entity.type) > frameDepthFor(deepest.entity.type)
    ) {
      deepest = frame
    }
  }

  if (deepest === null) {
    // Bare canvas takes a project and nothing else.
    return { parent: null, type: rootEntityType }
  }

  return { parent: deepest, type: childEntityTypeFor(deepest.entity.type) }
}

// Children live below the parent's header inset, never over it.
function clampIntoParent(rect: Rect, parent: Rect | null): Rect {
  if (parent === null) {
    return rect
  }

  return {
    ...rect,
    x: Math.max(rect.x, parent.x + frameChildInsets.left),
    y: Math.max(rect.y, parent.y + frameChildInsets.top),
  }
}

// A click places a default-sized frame centred on the pointer; a drag draws
// one, floored at the size its tier stays readable at.
export function creationRectFor(
  type: EntityType,
  parent: Rect | null,
  anchor: { x: number; y: number },
  drawn: Rect | null,
): Rect {
  const minimum = minimumSizeFor(type)

  if (drawn !== null) {
    return clampIntoParent(
      {
        x: drawn.x,
        y: drawn.y,
        width: Math.max(drawn.width, minimum.width),
        height: Math.max(drawn.height, minimum.height),
      },
      parent,
    )
  }

  const base = baseFrameSizes[type] ?? minimum

  return clampIntoParent(
    {
      x: anchor.x - base.width / 2,
      y: anchor.y - base.height / 2,
      width: base.width,
      height: base.height,
    },
    parent,
  )
}

export function rectBetween(
  start: { x: number; y: number },
  end: { x: number; y: number },
): Rect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

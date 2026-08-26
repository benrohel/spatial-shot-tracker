// Canvas items are visual/spatial data. A production-frame item points at a
// production entity, but the entity itself is never stored here — the two
// systems stay separate (see docs/01-domain-model.md).
//
// Every item carries the same flat rect so canvas-geometry and the store
// reducers can treat any item as a Rect without narrowing first.

export interface CanvasItemBase {
  id: string
  x: number
  y: number
  width: number
  height: number
  // Freeform artifacts may be attached to an entity so they travel with it.
  // A production frame always has one.
  entityId?: string
  // The sequence page a freeform artifact was drawn on (null-ish means the
  // overview). A production frame never stores this: a shot's page is derived
  // from its entity's parentId, so reparenting can never desync the two.
  pageId?: string
}

export interface ProductionFrameItem extends CanvasItemBase {
  type: 'production-frame'
  entityId: string
}

export type NoteColor = 'yellow' | 'blue' | 'green' | 'pink'

export interface NoteItem extends CanvasItemBase {
  type: 'note'
  body: string
  color: NoteColor
}

export interface ImageItem extends CanvasItemBase {
  type: 'image'
  url: string
  alt: string
}

// A straight arrow is its bounding box plus the diagonal it runs along, so it
// translates and resizes with the same rect maths as every other item.
export type ArrowDiagonal = 'nw-se' | 'ne-sw' | 'sw-ne' | 'se-nw'

export interface ArrowItem extends CanvasItemBase {
  type: 'arrow'
  diagonal: ArrowDiagonal
  label?: string
}

export interface GroupItem extends CanvasItemBase {
  type: 'group'
  title: string
  memberIds: string[]
}

// The thread itself lives in the collaboration layer; the item is only its
// anchor on the canvas (see docs/05-comments-and-presence.md).
export interface CommentItem extends CanvasItemBase {
  type: 'comment'
  threadId: string
}

export type CanvasItem =
  | ProductionFrameItem
  | NoteItem
  | ImageItem
  | ArrowItem
  | GroupItem
  | CommentItem

export type CanvasItemType = CanvasItem['type']

export function isProductionFrameItem(
  item: CanvasItem,
): item is ProductionFrameItem {
  return item.type === 'production-frame'
}

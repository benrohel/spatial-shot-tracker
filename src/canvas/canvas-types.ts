export type CanvasItemType =
  | 'production-frame'
  | 'note'
  | 'image'
  | 'arrow'
  | 'group'
  | 'comment'

export interface CanvasItem {
  id: string
  type: CanvasItemType
  entityId?: string
  x: number
  y: number
  width: number
  height: number
}

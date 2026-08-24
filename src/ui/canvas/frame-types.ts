import type { ProductionFrameItem } from '../../canvas/canvas-types'
import type { ProductionEntity } from '../../domain/entities'
import type { MediaItem } from '../../domain/media'
import type { EntityNote } from '../../domain/notes'

// The canvas view model: a production entity joined to the canvas item that
// represents it, plus the data its card renders. Built in InfiniteCanvas and
// read by the card components.
export interface ProductionFrame {
  item: ProductionFrameItem
  entity: ProductionEntity
  childCount: number
  latestMedia: MediaItem | null
  notes: EntityNote[]
}

// The nested layout makes root frames very large (the project frame
// transitively contains every descendant), so the default view sits far
// zoomed out and minScale leaves room to see the whole map as small cards.

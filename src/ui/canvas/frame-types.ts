import type { ProductionFrameItem } from '../../canvas/canvas-types'
import type { ProductionEntity, ProductionStatus } from '../../domain/entities'
import type { MediaItem } from '../../domain/media'
import type { EntityNote } from '../../domain/notes'

// What a sequence cover rolls up from its whole subtree: the "how is this
// sequence doing" read, without entering the page.
export interface SequenceSummary {
  shotCount: number
  taskCount: number
  versionCount: number
  statusCounts: Partial<Record<ProductionStatus, number>>
}

// The canvas view model: a production entity joined to the canvas item that
// represents it, plus the data its card renders. Built in InfiniteCanvas and
// read by the card components.
//
// Tasks and versions are card *content*, not canvas items — a shot's card
// carries them for its expanded density (docs/10-sequence-pages.md).
export interface ProductionFrame {
  item: ProductionFrameItem
  entity: ProductionEntity
  childCount: number
  latestMedia: MediaItem | null
  notes: EntityNote[]
  tasks: ProductionEntity[]
  versions: ProductionEntity[]
  summary: SequenceSummary | null
}

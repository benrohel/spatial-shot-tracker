import { deriveInitialCanvasItems } from '../canvas/derive-layout'
import type { CanvasItem } from '../canvas/canvas-types'
import { mockProductionEntities } from './mockProduction'

// Layout is derived per page from the production hierarchy: sequence covers
// on the overview, each sequence's shots on its own page. Coordinates are
// page-local (docs/10-sequence-pages.md).
export const mockCanvasItems: CanvasItem[] = deriveInitialCanvasItems(
  mockProductionEntities,
)

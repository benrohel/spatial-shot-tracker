import { deriveNestedCanvasLayout } from '../canvas/derive-layout'
import type { CanvasItem } from '../canvas/canvas-types'
import { mockProductionEntities } from './mockProduction'

// Layout is derived from the production hierarchy so every child frame starts
// inside its parent frame (containment invariant satisfied from the start).
export const mockCanvasItems: CanvasItem[] = deriveNestedCanvasLayout(
  mockProductionEntities,
)

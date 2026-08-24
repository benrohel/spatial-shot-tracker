import type { ProductionEntity } from '../domain/entities'
import { frameChildInsets } from './canvas-geometry'
import type { ProductionFrameItem } from './canvas-types'

export const baseFrameSizes: Record<string, { width: number; height: number }> =
  {
    project: { width: 560, height: 320 },
    sequence: { width: 480, height: 300 },
    shot: { width: 360, height: 230 },
    task: { width: 300, height: 200 },
    version: { width: 280, height: 180 },
  }

const fallbackFrameSize = { width: 280, height: 180 }
const childGridGap = 32
const rootFrameSpacing = 200

interface FrameNode {
  entity: ProductionEntity
  children: FrameNode[]
  width: number
  height: number
}

export function deriveNestedCanvasLayout(
  entities: ProductionEntity[],
): ProductionFrameItem[] {
  const knownIds = new Set(entities.map((entity) => entity.id))
  const childrenByParent = new Map<string, ProductionEntity[]>()
  const roots: ProductionEntity[] = []

  for (const entity of entities) {
    if (entity.parentId === null || !knownIds.has(entity.parentId)) {
      roots.push(entity)
      continue
    }
    const siblings = childrenByParent.get(entity.parentId)
    if (siblings) {
      siblings.push(entity)
    } else {
      childrenByParent.set(entity.parentId, [entity])
    }
  }

  const items: ProductionFrameItem[] = []
  let cursorX = 0
  for (const root of roots) {
    const node = measureFrameNode(root, childrenByParent)
    placeFrameNode(node, cursorX, 0, items)
    cursorX += node.width + rootFrameSpacing
  }

  return items
}

function measureFrameNode(
  entity: ProductionEntity,
  childrenByParent: Map<string, ProductionEntity[]>,
): FrameNode {
  const children = (childrenByParent.get(entity.id) ?? []).map((child) =>
    measureFrameNode(child, childrenByParent),
  )
  const base = baseFrameSizes[entity.type] ?? fallbackFrameSize

  if (children.length === 0) {
    return { entity, children, width: base.width, height: base.height }
  }

  const columns = Math.ceil(Math.sqrt(children.length))
  const rows = Math.ceil(children.length / columns)
  const cellWidth = Math.max(...children.map((child) => child.width))
  const cellHeight = Math.max(...children.map((child) => child.height))
  const gridWidth = columns * cellWidth + (columns - 1) * childGridGap
  const gridHeight = rows * cellHeight + (rows - 1) * childGridGap

  return {
    entity,
    children,
    width: Math.max(
      base.width,
      gridWidth + frameChildInsets.left + frameChildInsets.right,
    ),
    height: Math.max(
      base.height,
      gridHeight + frameChildInsets.top + frameChildInsets.bottom,
    ),
  }
}

function placeFrameNode(
  node: FrameNode,
  x: number,
  y: number,
  items: ProductionFrameItem[],
): void {
  items.push({
    id: `canvas-${node.entity.id}`,
    type: 'production-frame',
    entityId: node.entity.id,
    x,
    y,
    width: node.width,
    height: node.height,
  })

  if (node.children.length === 0) {
    return
  }

  const columns = Math.ceil(Math.sqrt(node.children.length))
  const cellWidth = Math.max(...node.children.map((child) => child.width))
  const cellHeight = Math.max(...node.children.map((child) => child.height))

  node.children.forEach((child, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    placeFrameNode(
      child,
      x + frameChildInsets.left + column * (cellWidth + childGridGap),
      y + frameChildInsets.top + row * (cellHeight + childGridGap),
      items,
    )
  })
}

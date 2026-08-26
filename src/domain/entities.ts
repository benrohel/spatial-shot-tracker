export type EntityType =
  | 'project'
  | 'sequence'
  | 'shot'
  | 'task'
  | 'version'
  | 'publish'
  | 'asset'
  | 'review'

export type ProductionStatus =
  | 'not-started'
  | 'in-progress'
  | 'review'
  | 'approved'
  | 'blocked'

export interface ProductionEntity {
  id: string
  type: EntityType
  name: string
  parentId: string | null
  status: ProductionStatus
  // The person on it — what the card's artist line reads. Aquarium later maps
  // its user refs here.
  assignee?: string
  description?: string
  metadata?: Record<string, string>
}

export function isProductionFrameType(type: EntityType): boolean {
  return (
    type === 'project' ||
    type === 'sequence' ||
    type === 'shot' ||
    type === 'task' ||
    type === 'version'
  )
}

// The production ladder, deepest last. Every rule about what may contain what
// reads from this array — the canvas, the toolbar, and the create command all
// ask the same question here rather than each keeping their own copy.
export const productionLadder: EntityType[] = [
  'project',
  'sequence',
  'shot',
  'task',
  'version',
]

// Only a project may sit on bare canvas.
export const rootEntityType: EntityType = 'project'

export function childEntityTypeFor(type: EntityType): EntityType | null {
  const index = productionLadder.indexOf(type)

  if (index === -1 || index === productionLadder.length - 1) {
    return null
  }

  return productionLadder[index + 1]
}

// A null parent means empty canvas.
export function canContain(
  parent: EntityType | null,
  child: EntityType,
): boolean {
  if (parent === null) {
    return child === rootEntityType
  }

  return childEntityTypeFor(parent) === child
}

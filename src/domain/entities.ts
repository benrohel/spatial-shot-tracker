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

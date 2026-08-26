import type { ProductionEntity } from '../domain/entities'

export const mockProductionEntities: ProductionEntity[] = [
  {
    id: 'project-aurora',
    type: 'project',
    name: 'Project Aurora',
    parentId: null,
    status: 'in-progress',
    description: 'Feature animation production tracking.',
    metadata: {
      show: 'Aurora',
      department: 'Feature Animation',
    },
  },
  {
    id: 'seq-010',
    type: 'sequence',
    name: 'SEQ 010 - Arrival',
    parentId: 'project-aurora',
    status: 'in-progress',
    metadata: {
      location: 'Orbital dock',
    },
  },
  {
    id: 'seq-020',
    type: 'sequence',
    name: 'SEQ 020 - Launch',
    parentId: 'project-aurora',
    status: 'review',
    metadata: {
      location: 'Launch corridor',
    },
  },
  {
    id: 'shot-010-0010',
    type: 'shot',
    name: 'SH010_0010',
    parentId: 'seq-010',
    status: 'approved',
    assignee: 'Noah',
    metadata: {
      frameRange: '1001-1064',
    },
  },
  {
    id: 'shot-010-0020',
    type: 'shot',
    name: 'SH010_0020',
    parentId: 'seq-010',
    status: 'in-progress',
    assignee: 'Maya',
    metadata: {
      frameRange: '1001-1120',
    },
  },
  {
    id: 'shot-010-0030',
    type: 'shot',
    name: 'SH010_0030',
    parentId: 'seq-010',
    status: 'blocked',
    assignee: 'Sam',
    metadata: {
      frameRange: '1001-1088',
    },
  },
  {
    id: 'shot-020-0010',
    type: 'shot',
    name: 'SH020_0010',
    parentId: 'seq-020',
    status: 'review',
    assignee: 'Lee',
    metadata: {
      frameRange: '1001-1096',
    },
  },
  {
    id: 'shot-020-0020',
    type: 'shot',
    name: 'SH020_0020',
    parentId: 'seq-020',
    status: 'not-started',
    assignee: 'Maya',
    metadata: {
      frameRange: '1001-1132',
    },
  },
  {
    id: 'task-010-0010-layout',
    type: 'task',
    name: 'Layout',
    parentId: 'shot-010-0010',
    status: 'approved',
    assignee: 'Maya',
    metadata: {
      assignee: 'Maya',
      priority: 'High',
    },
  },
  {
    id: 'task-010-0010-anim',
    type: 'task',
    name: 'Animation',
    parentId: 'shot-010-0010',
    status: 'approved',
    assignee: 'Noah',
    metadata: {
      assignee: 'Noah',
      priority: 'High',
    },
  },
  {
    id: 'task-010-0020-layout',
    type: 'task',
    name: 'Layout',
    parentId: 'shot-010-0020',
    status: 'in-progress',
    assignee: 'Maya',
    metadata: {
      assignee: 'Maya',
      priority: 'Medium',
    },
  },
  {
    id: 'task-010-0020-lighting',
    type: 'task',
    name: 'Lighting',
    parentId: 'shot-010-0020',
    status: 'review',
    assignee: 'Ari',
    metadata: {
      assignee: 'Ari',
      priority: 'Medium',
    },
  },
  {
    id: 'task-010-0030-fx',
    type: 'task',
    name: 'FX',
    parentId: 'shot-010-0030',
    status: 'blocked',
    assignee: 'Sam',
    metadata: {
      assignee: 'Sam',
      priority: 'High',
    },
  },
  {
    id: 'task-020-0010-comp',
    type: 'task',
    name: 'Comp',
    parentId: 'shot-020-0010',
    status: 'review',
    assignee: 'Lee',
    metadata: {
      assignee: 'Lee',
      priority: 'High',
    },
  },
  {
    id: 'task-020-0020-layout',
    type: 'task',
    name: 'Layout',
    parentId: 'shot-020-0020',
    status: 'not-started',
    assignee: 'Maya',
    metadata: {
      assignee: 'Maya',
      priority: 'Low',
    },
  },
  {
    id: 'version-010-0010-layout-v003',
    type: 'version',
    name: 'layout_v003',
    parentId: 'task-010-0010-layout',
    status: 'approved',
    metadata: {
      artist: 'Maya',
      submitted: '2026-05-15',
    },
  },
  {
    id: 'version-010-0010-anim-v006',
    type: 'version',
    name: 'anim_v006',
    parentId: 'task-010-0010-anim',
    status: 'approved',
    metadata: {
      artist: 'Noah',
      submitted: '2026-05-18',
    },
  },
  {
    id: 'version-010-0020-layout-v002',
    type: 'version',
    name: 'layout_v002',
    parentId: 'task-010-0020-layout',
    status: 'in-progress',
    metadata: {
      artist: 'Maya',
      submitted: '2026-05-21',
    },
  },
  {
    id: 'version-010-0020-lighting-v001',
    type: 'version',
    name: 'lighting_v001',
    parentId: 'task-010-0020-lighting',
    status: 'review',
    metadata: {
      artist: 'Ari',
      submitted: '2026-05-24',
    },
  },
  {
    id: 'version-010-0030-fx-v001',
    type: 'version',
    name: 'fx_v001',
    parentId: 'task-010-0030-fx',
    status: 'blocked',
    metadata: {
      artist: 'Sam',
      submitted: '2026-05-26',
    },
  },
  {
    id: 'version-020-0010-comp-v004',
    type: 'version',
    name: 'comp_v004',
    parentId: 'task-020-0010-comp',
    status: 'review',
    metadata: {
      artist: 'Lee',
      submitted: '2026-05-27',
    },
  },
  {
    id: 'version-020-0020-layout-v001',
    type: 'version',
    name: 'layout_v001',
    parentId: 'task-020-0020-layout',
    status: 'not-started',
    metadata: {
      artist: 'Maya',
      submitted: 'Not submitted',
    },
  },
]

export function getProductionEntityById(
  id: string,
): ProductionEntity | undefined {
  return mockProductionEntities.find((entity) => entity.id === id)
}

export function getProductionChildren(parentId: string): ProductionEntity[] {
  return mockProductionEntities.filter((entity) => entity.parentId === parentId)
}

import type { EntityType } from '../domain/entities'

// Level-of-detail rules for the canvas: which tier is revealed at which zoom,
// how tiers stack, and what a frame says while its children are still hidden.
// Pure functions of entity type — no canvas or DOM state.

// Children appear once their parent frame is large enough on screen to read:
// project/sequence cards at any zoom, then shots, then tasks, then versions.
export function zoomThresholdFor(type: EntityType): number {
  if (type === 'shot') {
    return 0.35
  }

  if (type === 'task') {
    return 0.65
  }

  if (type === 'version') {
    return 1
  }

  return 0
}

// Hierarchy depth drives z-order so child frames always paint above the
// parent frame they sit inside.

// Hierarchy depth drives z-order so child frames always paint above the
// parent frame they sit inside.
export function frameDepthFor(type: EntityType): number {
  if (type === 'project') {
    return 0
  }

  if (type === 'sequence') {
    return 1
  }

  if (type === 'shot') {
    return 2
  }

  if (type === 'task') {
    return 3
  }

  return 4
}

export function frameZIndexFor(type: EntityType, isSelected: boolean): number {
  // +5 keeps a selected frame above its siblings without overtaking its own
  // children, which live a full depth band (+10) higher.
  return frameDepthFor(type) * 10 + (isSelected ? 5 : 0)
}

export function childFrameTypeFor(type: EntityType): EntityType | null {
  if (type === 'project') {
    return 'sequence'
  }

  if (type === 'sequence') {
    return 'shot'
  }

  if (type === 'shot') {
    return 'task'
  }

  if (type === 'task') {
    return 'version'
  }

  return null
}

export function minimumSizeFor(type: EntityType): { width: number; height: number } {
  if (type === 'project' || type === 'sequence') {
    return { width: 480, height: 300 }
  }

  if (type === 'shot') {
    return { width: 360, height: 230 }
  }

  if (type === 'task') {
    return { width: 300, height: 200 }
  }

  return { width: 280, height: 180 }
}

// A frame whose children are below their reveal threshold says so, instead of
// looking empty.
export function hiddenChildrenHintFor(
  type: EntityType,
  childCount: number,
  scale: number,
): string | null {
  if (childCount === 0) {
    return null
  }

  const childType = childFrameTypeFor(type)

  if (childType === null || scale >= zoomThresholdFor(childType)) {
    return null
  }

  const label = childCount === 1 ? childType : `${childType}s`
  return `${childCount} ${label} — zoom in`
}

// Zoom presets, one per revealed tier. Stepping between them is how the
// keyboard navigates a typed canvas: "show me the shots" rather than "zoom in
// some amount". Each scale sits just past that tier's reveal threshold.
export interface TierStep {
  type: EntityType
  label: string
  scale: number
}

export const tierSteps: TierStep[] = [
  { type: 'sequence', label: 'Sequences', scale: 0.22 },
  { type: 'shot', label: 'Shots', scale: 0.42 },
  { type: 'task', label: 'Tasks', scale: 0.75 },
  { type: 'version', label: 'Versions', scale: 1.1 },
]

const tierEpsilon = 0.001

// The deepest tier actually revealed at this scale.
export function currentTierIndex(scale: number): number {
  let index = 0
  for (let step = 0; step < tierSteps.length; step += 1) {
    if (scale >= tierSteps[step].scale - tierEpsilon) {
      index = step
    }
  }
  return index
}

export function currentTierLabel(scale: number): string {
  return tierSteps[currentTierIndex(scale)].label
}

// Null at either end of the ladder, so the caller can leave the viewport alone.
export function nextTierScale(scale: number, direction: 1 | -1): number | null {
  const current = currentTierIndex(scale)
  const target = current + direction

  if (target < 0 || target >= tierSteps.length) {
    return null
  }

  return tierSteps[target].scale
}

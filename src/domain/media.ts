import type { ProductionEntity } from './entities'
import { collectEntityAndDescendantIds } from './hierarchy'

export type MediaKind = 'image' | 'video'

export interface MediaItem {
  id: string
  entityId: string
  kind: MediaKind
  url: string
  posterUrl?: string
  label: string
  createdAt: string
}

export function findLatestMediaForEntity(
  entityId: string,
  entities: ProductionEntity[],
  media: MediaItem[],
): MediaItem | null {
  const scopeIds = collectEntityAndDescendantIds(entityId, entities)
  let latest: MediaItem | null = null
  for (const item of media) {
    if (!scopeIds.has(item.entityId)) continue
    if (latest === null || item.createdAt > latest.createdAt) {
      latest = item
    }
  }
  return latest
}

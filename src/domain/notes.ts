export interface EntityNote {
  id: string
  entityId: string
  author: string
  body: string
  createdAt: string
}

export function getNotesForEntity(
  entityId: string,
  notes: EntityNote[],
): EntityNote[] {
  return notes
    .filter((note) => note.entityId === entityId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

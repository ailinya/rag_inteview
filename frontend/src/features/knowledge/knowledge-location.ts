type LocatedEntry = { libraryId: string; parentId: string | null }

export function entriesInLocation<T extends LocatedEntry>(entries: readonly T[], libraryId: string, parentId: string | null) {
  return entries.filter(entry => entry.libraryId === libraryId && entry.parentId === parentId)
}

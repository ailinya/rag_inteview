export type KnowledgeBase = { id: string; name: string; description?: string | null }

export type KnowledgeEntry = {
  id: string
  libraryId: string
  parentId: string | null
  name: string
  kind: 'file' | 'folder'
  updatedAt: string
  file?: File
  sampleText?: string
}

export type KnowledgeData = { libraries: KnowledgeBase[]; entries: KnowledgeEntry[] }

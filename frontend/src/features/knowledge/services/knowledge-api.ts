import { api } from '@/services/api'
import type { KnowledgeBase } from '../types/knowledge'

type PayloadBase = Omit<KnowledgeBase, 'id'> & { id: number | string }

export async function listLibraries(signal?: AbortSignal) {
  const libraries: KnowledgeBase[] = []
  let page = 1
  let hasNextPage: boolean
  do {
    const response = await api<{ docs: PayloadBase[]; hasNextPage: boolean }>(
      '/knowledge-bases?depth=0&limit=100&sort=createdAt&page=' + page, { signal },
    )
    libraries.push(...response.docs.map(doc => ({ ...doc, id: String(doc.id) })))
    hasNextPage = response.hasNextPage
    page += 1
  } while (hasNextPage)
  return libraries
}

export async function createLibrary(name: string) {
  const { doc } = await api<{ doc: PayloadBase }>('/knowledge-bases', {
    method: 'POST', body: JSON.stringify({ name }),
  })
  return { ...doc, id: String(doc.id) }
}

import type { KnowledgeData } from '../types/knowledge'

const libraryId = 'ai'
const seed: KnowledgeData = {
  libraries: [
    { id: libraryId, name: 'AI 学习资料', description: '整理大模型、检索增强生成与智能体工程实践。' },
    { id: 'backend', name: '后端工程' },
    { id: 'design', name: '产品设计' },
  ],
  entries: [
    { id: 'models', libraryId, parentId: null, name: '大模型基础', kind: 'folder', updatedAt: '2026-11-26' },
    { id: 'rag', libraryId, parentId: null, name: 'RAG 实践', kind: 'folder', updatedAt: '2026-11-25' },
    { id: 'retrieval', libraryId, parentId: 'rag', name: '向量检索', kind: 'folder', updatedAt: '2026-11-25' },
    { id: 'transformer', libraryId, parentId: 'models', name: 'Transformer 原理.md', kind: 'file', updatedAt: '2026-11-24',
      sampleText: '# Transformer 原理\n\n自注意力机制让序列中的每个位置结合上下文计算表示。' },
    { id: 'practice', libraryId, parentId: null, name: '智能体工程实践.md', kind: 'file', updatedAt: '2026-11-24',
      sampleText: '# 智能体工程实践\n\n混合检索结合 BM25 的关键词匹配和向量检索的语义召回，再用重排序筛选结果。' },
    { id: 'prompts', libraryId, parentId: null, name: '提示词设计手册.md', kind: 'file', updatedAt: '2026-11-22',
      sampleText: '# 提示词设计手册\n\n先定义任务、输入与期望输出，再加入可验证的示例。' },
    { id: 'mixed', libraryId, parentId: 'retrieval', name: '混合检索笔记.md', kind: 'file', updatedAt: '2026-11-22',
      sampleText: '# 混合检索笔记\n\n当查询既含专有名词又含开放描述时，混合检索可以覆盖两类需求。' },
  ],
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('zhiyu-demo', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadLocalKnowledge(): Promise<KnowledgeData> {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction('workspace').objectStore('workspace').get('knowledge')
      request.onsuccess = () => resolve(request.result ?? seed)
      request.onerror = () => reject(request.error)
    })
  } finally {
    database.close()
  }
}

export async function updateLocalKnowledge(update: (current: KnowledgeData) => KnowledgeData): Promise<KnowledgeData> {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('workspace', 'readwrite')
      const store = transaction.objectStore('workspace')
      const request = store.get('knowledge')
      let next: KnowledgeData
      request.onsuccess = () => {
        next = update(request.result ?? seed)
        store.put(next, 'knowledge')
      }
      transaction.oncomplete = () => resolve(next)
      transaction.onabort = () => reject(transaction.error ?? new Error('保存失败。'))
    })
  } finally {
    database.close()
  }
}

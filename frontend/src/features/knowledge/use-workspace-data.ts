import { useEffect, useState } from 'react'
import { isDemo } from '@/constants/environment'
import { loadLocalKnowledge, updateLocalKnowledge } from './services/local-knowledge'
import { createLibrary, listLibraries } from './services/knowledge-api'
import type { KnowledgeData } from './types/knowledge'

const eventName = 'zhiyu-knowledge-change'
const empty: KnowledgeData = { libraries: [], entries: [] }

export function useWorkspaceData(enabled = true) {
  const [data, setData] = useState<KnowledgeData>(empty)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(enabled)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const loader = isDemo ? loadLocalKnowledge() : listLibraries(controller.signal).then(libraries => ({ libraries, entries: [] }))
    loader.then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(() => {
      if (!controller.signal.aborted) setError('无法加载知识库，请重试。')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })

    function handleChange(event: Event) {
      controller.abort()
      setData((event as CustomEvent<KnowledgeData>).detail)
      setError('')
      setLoading(false)
    }

    if (isDemo) window.addEventListener(eventName, handleChange)
    return () => {
      controller.abort()
      window.removeEventListener(eventName, handleChange)
    }
  }, [attempt, enabled])

  async function updateDemo(update: (current: KnowledgeData) => KnowledgeData) {
    const next = await updateLocalKnowledge(update)
    window.dispatchEvent(new CustomEvent(eventName, { detail: next }))
  }

  async function addLibrary(name: string) {
    if (!isDemo) {
      const library = await createLibrary(name)
      setData(current => ({ ...current, libraries: [...current.libraries, library] }))
      return library.id
    }
    const id = crypto.randomUUID()
    await updateDemo(current => ({ ...current, libraries: [...current.libraries, { id, name }] }))
    return id
  }

  return {
    data, loading, error, updateDemo, addLibrary,
    reload() { setError(''); setLoading(true); setAttempt(value => value + 1) },
  }
}

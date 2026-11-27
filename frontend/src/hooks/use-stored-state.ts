import { useState, type SetStateAction } from 'react'

export function useStoredState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) as T : initialValue
    } catch {
      return initialValue
    }
  })

  function storeValue(update: SetStateAction<T>) {
    const latest = localStorage.getItem(key)
    const current = latest ? JSON.parse(latest) as T : value
    const next = typeof update === 'function' ? (update as (previous: T) => T)(current) : update
    localStorage.setItem(key, JSON.stringify(next))
    setValue(next)
  }
  return { value, storeValue }
}

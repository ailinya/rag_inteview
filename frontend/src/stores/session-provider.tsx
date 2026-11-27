import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { isDemo } from '@/constants/environment'
import { authenticate, demoUser, getSession, logout, type Credentials } from '@/services/auth'
import type { WorkspaceUser } from '@/types/session'

const demoSessionKey = 'zhiyu-demo-session'

type Session = {
  user: WorkspaceUser | null
  loading: boolean
  error: string
  refresh: () => void
  signIn: (values: Credentials, register: boolean) => Promise<void>
  enterDemo: () => void
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider is required')
  return session
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<WorkspaceUser | null>(() =>
    isDemo && sessionStorage.getItem(demoSessionKey) ? demoUser : null)
  const [loading, setLoading] = useState(!isDemo)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (isDemo) return
    const controller = new AbortController()
    getSession(controller.signal)
      .then(currentUser => {
        if (!controller.signal.aborted) setUser(currentUser)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('无法连接账号服务，请检查 API 配置。')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])

  const session: Session = {
    user, loading, error,
    refresh() {
      setError('')
      setLoading(true)
      setAttempt((value) => value + 1)
    },
    async signIn(values, register) {
      setUser(await authenticate(values, register))
    },
    enterDemo() {
      sessionStorage.setItem(demoSessionKey, '1')
      setUser(demoUser)
    },
    async signOut() {
      if (isDemo) sessionStorage.removeItem(demoSessionKey)
      else await logout()
      setUser(null)
    },
  }

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}

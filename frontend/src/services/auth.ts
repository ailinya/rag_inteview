import type { WorkspaceUser } from '@/types/session'
import { api, ApiError } from './api'

type PayloadSession = { user?: (WorkspaceUser & { collection?: string }) | null }
export type Credentials = { username: string; password: string; name?: string }

export const demoUser: WorkspaceUser = { id: 'demo', name: '体验用户', username: 'demo' }

export async function getSession(signal?: AbortSignal): Promise<WorkspaceUser | null> {
  try {
    const { user } = await api<PayloadSession>('/users/me', { signal })
    return user && (!user.collection || user.collection === 'users') ? user : null
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) return null
    throw error
  }
}

export async function authenticate(values: Credentials, register: boolean) {
  const credentials = { username: values.username.trim(), password: values.password }
  if (register) {
    await api('/users', {
      method: 'POST',
      body: JSON.stringify({ ...credentials, name: values.name?.trim() }),
    })
  }
  try {
    await api('/users/login', { method: 'POST', body: JSON.stringify(credentials) })
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403].includes(error.status)) {
      throw new Error('用户名或密码有误，或账号暂时无法登录。')
    }
    throw error
  }
  const user = await getSession()
  if (!user) throw new Error('无法建立登录会话，请检查 API 和 Cookie 配置。')
  return user
}

export async function logout() {
  await api('/users/logout', { method: 'POST' })
}

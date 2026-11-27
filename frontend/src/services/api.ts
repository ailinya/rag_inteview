import { apiBaseUrl } from '@/constants/environment'

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers)
  headers.set('Accept', 'application/json')
  if (typeof options?.body === 'string') headers.set('Content-Type', 'application/json')

  const response = await fetch(apiBaseUrl + path, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new ApiError(response.status, {
      400: '请检查输入内容。',
      401: '请登录后继续。',
      403: '当前账号没有操作权限。',
    }[response.status] || '服务暂时不可用，请稍后重试。')
  }

  if (response.status === 204) return undefined as T
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(502, '接口返回格式错误，请检查 API 地址。')
  }
  return response.json()
}

export const isDemo = import.meta.env.VITE_APP_MODE === 'demo'
export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

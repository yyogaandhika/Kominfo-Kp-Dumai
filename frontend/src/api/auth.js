import apiClient from './client'

export const authApi = {
  login: async (credentials) => {
    await apiClient.get('/auth/csrf')

    const response = await apiClient.post(
        '/auth/login',
        credentials
    )

    return response.data
},
  logout: async () => {
    const response = await apiClient.post('/auth/logout')
    return response.data
  },
  getCurrentUser: async () => {
    if (
      typeof window !== 'undefined' &&
      window.__SI_TUAH_AUTH_PREFETCH__ &&
      import.meta.env.VITE_USE_MOCK !== 'true' &&
      (import.meta.env.VITE_API_BASE_URL || '/api') === '/api'
    ) {
      const prefetchPromise = window.__SI_TUAH_AUTH_PREFETCH__
      window.__SI_TUAH_AUTH_PREFETCH__ = null
      try {
        const res = await prefetchPromise
        if (res.ok) {
          return await res.json()
        }
        const errData = await res.json().catch(() => ({}))
        const err = new Error(errData?.detail || `HTTP ${res.status}`)
        err.response = { status: res.status, data: errData }
        throw err
      } catch (err) {
        if (err?.response) throw err
      }
    }
    const response = await apiClient.get('/auth/me')
    return response.data
  },
  forgotPassword: async (data) => {
    await apiClient.get('/auth/csrf')
    const response = await apiClient.post('/auth/forgot-password', data)
    return response.data
  },
  changePassword: async (data) => {
    await apiClient.get('/auth/csrf')
    const response = await apiClient.post('/auth/change-password', data)
    return response.data
  },
}

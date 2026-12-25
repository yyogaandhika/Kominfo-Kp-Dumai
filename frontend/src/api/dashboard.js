
import apiClient from './client'

export const dashboardApi = {
  getSummary: async (params = {}) => {
    const res = await apiClient.get('/dashboard/summary', { params })
    return res.data
  },

  getTrend: async (params = {}) => {
    const res = await apiClient.get('/dashboard/trend', { params })
    return res.data
  },

  getCorrelation: async (params = {}) => {
    const res = await apiClient.get('/dashboard/correlation', { params })
    return res.data
  },

  getTopInsight: async (params = {}) => {
    const res = await apiClient.get('/dashboard/top-insight', { params })
    return res.data
  },

  getRecommendations: async (params = {}) => {
    const res = await apiClient.get('/dashboard/recommendations', { params })
    return res.data
  },

  getMapData: async (params = {}) => {
    const res = await apiClient.get('/dashboard/map', { params })
    return res.data
  },
}

import api from './api.js'

export async function getGisOverview(params = {}) {
  const { data } = await api.get('/api/gis/overview', { params })
  return data
}

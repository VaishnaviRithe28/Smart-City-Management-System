import api from './api.js'

export async function getAnalyticsOverview() {
  const { data } = await api.get('/api/analytics/overview')
  return data
}

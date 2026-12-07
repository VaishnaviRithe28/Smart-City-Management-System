import api from './api.js'

export async function getAiStatus() {
  const { data } = await api.get('/api/ai/status')
  return data
}

export async function listAiPredictions(params = {}) {
  const { data } = await api.get('/api/ai/predictions', { params })
  return data
}

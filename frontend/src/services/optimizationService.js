import api from './api.js'

export async function listOptimizationRuns(params = {}) {
  const { data } = await api.get('/api/optimization/runs', { params })
  return data
}

export async function getOptimizationRun(id) {
  const { data } = await api.get(`/api/optimization/runs/${id}`)
  return data
}

export async function createOptimizationRun(payload) {
  const { data } = await api.post('/api/optimization/runs', payload)
  return data
}

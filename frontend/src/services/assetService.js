import api from './api.js'

export async function listStreetLights(params = {}) {
  const { data } = await api.get('/api/assets/street-lights', { params })
  return data
}

export async function getStreetLight(id) {
  const { data } = await api.get(`/api/assets/street-lights/${id}`)
  return data
}

export async function updateStreetLight(id, payload) {
  const { data } = await api.patch(`/api/assets/street-lights/${id}`, payload)
  return data
}

export async function listGardens(params = {}) {
  const { data } = await api.get('/api/assets/gardens', { params })
  return data
}

export async function getGarden(id) {
  const { data } = await api.get(`/api/assets/gardens/${id}`)
  return data
}

export async function updateGarden(id, payload) {
  const { data } = await api.patch(`/api/assets/gardens/${id}`, payload)
  return data
}

export async function listCivicAssets(params = {}) {
  const { data } = await api.get('/api/assets', { params })
  return data
}

export async function getCivicAsset(id) {
  const { data } = await api.get(`/api/assets/${id}`)
  return data
}

export async function updateCivicAsset(id, payload) {
  const { data } = await api.patch(`/api/assets/${id}`, payload)
  return data
}

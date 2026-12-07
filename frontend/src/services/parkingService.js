import api from './api.js'

export async function listParkingZones(params = {}) {
  const { data } = await api.get('/api/parking/zones', { params })
  return data
}

export async function getParkingZone(id) {
  const { data } = await api.get(`/api/parking/zones/${id}`)
  return data
}

export async function createParkingZone(payload) {
  const { data } = await api.post('/api/parking/zones', payload)
  return data
}

export async function updateParkingZone(id, payload) {
  const { data } = await api.patch(`/api/parking/zones/${id}`, payload)
  return data
}

export async function updateParkingOccupancy(id, payload) {
  const { data } = await api.patch(`/api/parking/zones/${id}/occupancy`, payload)
  return data
}

export async function listParkingObservations(id, limit = 20) {
  const { data } = await api.get(`/api/parking/zones/${id}/observations`, {
    params: { limit },
  })
  return data
}

export async function createParkingObservation(id, payload) {
  const { data } = await api.post(`/api/parking/zones/${id}/observations`, payload)
  return data
}

export async function analyzeParkingImage(id, file) {
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post(`/api/parking/zones/${id}/analyze-image`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

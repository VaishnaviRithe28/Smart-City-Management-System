import api from './api.js'

export async function listOfficers(params = {}) {
  const { data } = await api.get('/api/officers', { params })
  return data
}

export async function getMyOfficerProfile() {
  const { data } = await api.get('/api/officers/me')
  return data
}

export async function setMyAvailability(isAvailable) {
  const { data } = await api.patch('/api/officers/me/availability', {
    is_available: isAvailable,
  })
  return data
}

export async function listDepartments() {
  const { data } = await api.get('/api/departments')
  return data
}

export async function updateOfficer(officerId, payload) {
  const { data } = await api.patch(`/api/officers/${officerId}`, payload)
  return data
}

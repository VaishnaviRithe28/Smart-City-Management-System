import api from './api.js'

export async function getSafetyPermissions() {
  const { data } = await api.get('/api/safety/permissions')
  return data
}

export async function listSafetyCategories() {
  const { data } = await api.get('/api/safety/categories')
  return data
}

export async function createSafetyReport(payload) {
  const form = new FormData()
  form.append('category', payload.category)
  form.append('description', payload.description)
  if (payload.address) form.append('address', payload.address)
  if (payload.latitude != null) form.append('latitude', payload.latitude)
  if (payload.longitude != null) form.append('longitude', payload.longitude)
  form.append('is_anonymous', payload.is_anonymous ? 'true' : 'false')
  for (const file of payload.files ?? []) {
    form.append('files', file)
  }
  const { data } = await api.post('/api/safety/reports', form)
  return data
}

export async function listSafetyReports(params = {}) {
  const { data } = await api.get('/api/safety/reports', { params })
  return data
}

export async function getSafetyReport(id) {
  const { data } = await api.get(`/api/safety/reports/${id}`)
  return data
}

export async function updateSafetyReportStatus(id, status, note) {
  const { data } = await api.patch(`/api/safety/reports/${id}/status`, {
    status,
    note: note || null,
  })
  return data
}

export async function getSafetyReportImageBlob(reportId, imageId) {
  const { data } = await api.get(
    `/api/safety/reports/${reportId}/images/${imageId}`,
    { responseType: 'blob' },
  )
  return data
}

export async function createSos(payload) {
  const { data } = await api.post('/api/safety/sos', payload)
  return data
}

export async function listMySos(params = {}) {
  const { data } = await api.get('/api/safety/sos/mine', { params })
  return data
}

export async function listSos(params = {}) {
  const { data } = await api.get('/api/safety/sos', { params })
  return data
}

export async function getSos(id) {
  const { data } = await api.get(`/api/safety/sos/${id}`)
  return data
}

export async function acknowledgeSos(id) {
  const { data } = await api.post(`/api/safety/sos/${id}/acknowledge`)
  return data
}

export async function resolveSos(id, note) {
  const { data } = await api.post(`/api/safety/sos/${id}/resolve`, {
    note: note || null,
  })
  return data
}

export async function cancelSos(id) {
  const { data } = await api.post(`/api/safety/sos/${id}/cancel`)
  return data
}

export async function listEmergencyContacts() {
  const { data } = await api.get('/api/safety/emergency-contacts')
  return data
}

export async function createEmergencyContact(payload) {
  const { data } = await api.post('/api/safety/emergency-contacts', payload)
  return data
}

export async function updateEmergencyContact(id, payload) {
  const { data } = await api.put(`/api/safety/emergency-contacts/${id}`, payload)
  return data
}

export async function deleteEmergencyContact(id) {
  await api.delete(`/api/safety/emergency-contacts/${id}`)
}

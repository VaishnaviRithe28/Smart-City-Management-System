import api from './api.js'

export async function listUsers(params = {}) {
  const { data } = await api.get('/api/users', { params })
  return data
}

export async function createUser(payload) {
  const { data } = await api.post('/api/users', payload)
  return data
}

export async function updateUser(userId, payload) {
  const { data } = await api.patch(`/api/users/${userId}`, payload)
  return data
}

export async function deactivateUser(userId) {
  const { data } = await api.delete(`/api/users/${userId}`)
  return data
}

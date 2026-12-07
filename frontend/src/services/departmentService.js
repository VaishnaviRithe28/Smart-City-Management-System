import api from './api.js'

export async function listAllDepartments() {
  const { data } = await api.get('/api/departments/all')
  return data
}

export async function createDepartment(payload) {
  const { data } = await api.post('/api/departments', payload)
  return data
}

export async function updateDepartment(departmentId, payload) {
  const { data } = await api.patch(`/api/departments/${departmentId}`, payload)
  return data
}

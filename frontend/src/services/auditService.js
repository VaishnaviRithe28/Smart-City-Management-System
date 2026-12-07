import api from './api.js'

export async function listAuditLogs(params = {}) {
  const { data } = await api.get('/api/audit-logs', { params })
  return data
}

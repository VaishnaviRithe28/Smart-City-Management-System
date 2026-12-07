import api from './api.js'

function serializeParams(params = {}) {
  return {
    params,
    paramsSerializer: { indexes: null },
  }
}

export async function listComplaints(params = {}) {
  const { data } = await api.get('/api/complaints', serializeParams(params))
  return data
}

export async function listMyComplaints(params = {}) {
  const { data } = await api.get('/api/complaints/my', serializeParams(params))
  return data
}

export async function getComplaint(id) {
  const { data } = await api.get(`/api/complaints/${id}`)
  return data
}

export async function getComplaintSummary() {
  const { data } = await api.get('/api/complaints/summary')
  return data
}

export async function listCategories(serviceType) {
  const { data } = await api.get('/api/complaints/categories', {
    params: serviceType ? { service_type: serviceType } : {},
  })
  return data
}

export async function createComplaint(payload) {
  const form = new FormData()
  form.append('service_type', payload.service_type)
  form.append('title', payload.title)
  form.append('description', payload.description)
  if (payload.issue_type) form.append('issue_type', payload.issue_type)
  if (payload.address) form.append('address', payload.address)
  if (payload.latitude != null) form.append('latitude', payload.latitude)
  if (payload.longitude != null) form.append('longitude', payload.longitude)
  for (const file of payload.files ?? []) {
    form.append('files', file)
  }
  const { data } = await api.post('/api/complaints', form)
  return data
}

export async function updateComplaintStatus(id, status, note) {
  const { data } = await api.patch(`/api/complaints/${id}/status`, {
    status,
    note: note || null,
  })
  return data
}

export async function assignComplaint(id, officerId, note) {
  const { data } = await api.post(`/api/complaints/${id}/assign`, {
    officer_id: Number(officerId),
    note: note || null,
  })
  return data
}

export async function respondToAssignment(id, accept, reason) {
  const { data } = await api.post(`/api/complaints/${id}/assignment-response`, {
    accept,
    reason: reason || null,
  })
  return data
}

export async function uploadEvidence(id, file, description) {
  const form = new FormData()
  form.append('file', file)
  if (description) form.append('description', description)
  const { data } = await api.post(`/api/complaints/${id}/evidence`, form)
  return data
}

export async function addComplaintImages(id, files) {
  const form = new FormData()
  for (const file of files) form.append('files', file)
  const { data } = await api.post(`/api/complaints/${id}/images`, form)
  return data
}

export async function getComplaintImageBlob(complaintId, imageId) {
  const { data } = await api.get(
    `/api/complaints/${complaintId}/images/${imageId}`,
    { responseType: 'blob' },
  )
  return data
}

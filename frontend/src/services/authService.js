import api, { TOKEN_KEY } from './api.js'

export async function registerCitizen(payload) {
  const { data } = await api.post('/api/auth/register', payload)
  return data
}

export async function loginUser(payload) {
  const { data } = await api.post('/api/auth/login', payload)
  localStorage.setItem(TOKEN_KEY, data.access_token)
  return data
}

export async function getCurrentUser() {
  const { data } = await api.get('/api/auth/me')
  return data
}

export async function changePassword(payload) {
  const { data } = await api.post('/api/auth/change-password', payload)
  return data
}

export function logoutUser() {
  localStorage.removeItem(TOKEN_KEY)
}

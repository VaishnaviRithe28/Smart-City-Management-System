import api from './api.js'

export async function listNotifications({ unreadOnly = false, page = 1, size = 20 } = {}) {
  const { data } = await api.get('/api/notifications', {
    params: { unread_only: unreadOnly, page, size },
  })
  return data
}

export async function markNotificationRead(id, isRead = true) {
  const { data } = await api.post(`/api/notifications/${id}/read`, {
    is_read: isRead,
  })
  return data
}

export async function markAllNotificationsRead() {
  const { data } = await api.post('/api/notifications/read-all')
  return data
}

import { apiRequest } from './apiClient'

export async function getMyNotifications(params = {}) {
  return apiRequest('/notifications/my', {
    params,
  })
}

export async function markNotificationAsRead(notificationId) {
  return apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
  })
}

export async function markAllNotificationsAsRead() {
  return apiRequest('/notifications/read-all', {
    method: 'PATCH',
  })
}

export async function deleteNotification(notificationId) {
  return apiRequest(`/notifications/${encodeURIComponent(notificationId)}`, {
    method: 'DELETE',
  })
}

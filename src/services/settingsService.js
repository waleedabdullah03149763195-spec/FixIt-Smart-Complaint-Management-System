import { apiRequest } from './apiClient'

/** Load the stored system settings (admin only). {} before first save. */
export async function getSystemSettings() {
  return apiRequest('/settings')
}

/** Save the whole system settings object (admin only). */
export async function saveSystemSettings(settings) {
  return apiRequest('/settings', {
    method: 'PUT',
    body: { settings },
  })
}

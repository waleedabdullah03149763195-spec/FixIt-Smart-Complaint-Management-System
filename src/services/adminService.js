import { apiRequest } from './apiClient'

// Admin-only staff provisioning. Only a signed-in admin can call these:
// the backend rejects everyone else with 403, and the endpoint itself
// only creates technician or manager accounts — never admins, never users.
/**
 * Create a technician or manager account.
 * @param {{ fullName: string, email: string, password: string, role: 'technician' | 'manager', staffId: string, department?: string, phone?: string }} payload
 */
export async function createStaffAccount(payload) {
  return apiRequest('/rbac/users', {
    method: 'POST',
    body: payload,
  })
}

/** List all accounts (admin only). Pass a role to filter, e.g. 'technician'. */
export async function listUsers(role) {
  return apiRequest('/rbac/users', {
    params: role ? { role } : undefined,
  })
}

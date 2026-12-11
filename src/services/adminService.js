import { apiRequest } from './apiClient'

// Admin-only staff provisioning. Only a signed-in admin can call these:
// the backend rejects everyone else with 403, and the endpoint itself
// only creates technician or manager accounts — never admins, never users.
/**
 * Create a technician or manager account.
 * The Staff ID is allotted by the system — do NOT send one: the response
 * returns the allotted ID (TECH-1001... for technicians, MGR-1001... for
 * managers) on the created user. A staffId may still be passed when
 * migrating an existing roster.
 * @param {{ fullName: string, email: string, password: string, role: 'technician' | 'manager', staffId?: string, department?: string, phone?: string }} payload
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

import { apiRequest } from './apiClient'

// Admin-only staff provisioning. Only a signed-in admin can call these:
// the backend rejects everyone else with 403. Technician/manager accounts
// can be created by any admin; admin accounts ONLY by the owner admin
// (Waleed Abdullah) — non-owner admins get 403 from the backend.
/**
 * Create a technician or manager account.
 * The Staff ID is allotted by the system — do NOT send one: the response
 * returns the allotted ID (TECH-1001... for technicians, MGR-1001... for
 * managers) on the created user. A staffId may still be passed when
 * migrating an existing roster.
 * @param {{ fullName: string, email: string, password: string, role: 'technician' | 'manager' | 'admin', staffId?: string, department?: string, phone?: string }} payload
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

/** Approve a pending technician/manager registration (admin only).
 *  The system allots their TECH-/MGR- ID at approval; response has it. */
export async function approveStaffRegistration(userId) {
  return apiRequest(`/rbac/users/${encodeURIComponent(userId)}/approve`, {
    method: 'PATCH',
    body: {},
  })
}

/** Reject a pending technician/manager registration (admin only). */
export async function rejectStaffRegistration(userId) {
  return apiRequest(`/rbac/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  })
}

/** Edit a technician/manager account (admin only): name, email, phone, department. */
export async function updateStaffAccount(userId, payload) {
  return apiRequest(`/rbac/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
  })
}

/** Load demo/testing data (admin only, idempotent). */
export async function seedDemoData() {
  return apiRequest('/rbac/seed-demo', { method: 'POST', body: {} })
}

/** Remove only demo data (admin only); real accounts untouched. */
export async function removeDemoData() {
  return apiRequest('/rbac/seed-demo', { method: 'DELETE' })
}

/** Delete an account (admin only; admins only by owner, owner never). */
export async function deleteUserAccount(userId) {
  return apiRequest(`/rbac/users/${encodeURIComponent(userId)}`, { method: 'DELETE' })
}

/** Rename a department across all its accounts (admin only). */
export async function renameDepartment(from, to) {
  return apiRequest('/rbac/departments', { method: 'PATCH', body: { from, to } })
}

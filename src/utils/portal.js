// Shared portal rules for the login page (src/pages/Login.jsx).
//
// This module is deliberately free of React / JSX so the same rules can be
// unit-tested in Node (see backend/tests/portal.test.js) and reused by the
// login page. The portal is a *selection*, not a credential: email +
// password are always the real authentication. The portal only decides
// which kind of account the user claims to be signing in as, and the
// login page enforces it against the account's real role from the API.
//
// The four portals are: user (Student / User), admin (Administrator),
// technician, manager.
export const VALID_PORTALS = ['user', 'admin', 'technician', 'manager']

export const PORTAL_LABELS = {
  user: 'User',
  admin: 'Admin',
  technician: 'Technician',
  manager: 'Manager',
}

export const PORTAL_TITLES = {
  user: 'Student / User',
  admin: 'Administrator',
  technician: 'Technician',
  manager: 'Manager',
}

// Staff ID label shown on the portal's optional ID field. Students have no
// Staff ID (their Student ID lives on the register form only); admins have
// no ID field at all.
export const PORTAL_ID_LABELS = {
  technician: 'Technician ID',
  manager: 'Manager ID',
}

// Expected shape of a system-allotted Staff ID, per portal. Managers also
// accept the legacy EMP- prefix (accounts created before the MGR- prefix
// existed, e.g. EMP-201); technicians only ever had TECH-.
export const PORTAL_STAFF_ID_PATTERNS = {
  technician: /^TECH-\d+$/i,
  manager: /^(MGR|EMP)-\d+$/i,
}

export const LOGIN_PORTAL_STORAGE_KEY = 'fixit-login-portal'

export function normalizePortal(value, fallback = 'user') {
  const normalized =
    typeof value === 'string' ? value.trim().toLowerCase() : ''
  return VALID_PORTALS.includes(normalized) ? normalized : fallback
}

/**
 * Message shown when a login succeeded but the account's real role does
 * not match the portal the user picked. Never navigate in that case —
 * the caller must clear the just-created session first.
 */
export function portalMismatchMessage(selectedRole, actualRole) {
  const selectedLabel = PORTAL_LABELS[selectedRole] || 'User'
  const actualLabel = PORTAL_LABELS[actualRole] || 'User'
  const article = actualLabel === 'Admin' ? 'an' : 'a'
  const staffHint =
    selectedRole === 'technician' || selectedRole === 'manager'
      ? ` If you do not have a ${selectedLabel} account, ask an admin to create one for you \u2014 your ${selectedLabel} ID is allotted by the system.`
      : ''
  return (
    `This account is ${article} ${actualLabel} account, not a ${selectedLabel} account. ` +
    `Select the ${actualLabel} portal to sign in with it, or sign in with a ${selectedLabel} account.` +
    staffHint
  )
}

/**
 * Validate the optional Staff ID field for a portal.
 * Returns an error string, or '' when the value is fine (blank is fine —
 * the field is optional and email + password are the real login).
 */
export function validateStaffIdForPortal(role, staffId) {
  const trimmed = typeof staffId === 'string' ? staffId.trim() : ''
  if (!trimmed) {
    // Manager ID is mandatory; Technician ID stays optional.
    return role === 'manager'
      ? 'Manager ID is required. Enter the Manager ID allotted to your account (for example MGR-1001).'
      : ''
  }
  const pattern = PORTAL_STAFF_ID_PATTERNS[role]
  if (!pattern) return ''
  const label = PORTAL_ID_LABELS[role] || 'Staff ID'
  const example = role === 'technician' ? 'TECH-1001' : 'MGR-1001'
  if (!pattern.test(trimmed)) {
    return `${label} must look like ${example}.`
  }
  return ''
}

/** True when the entered Staff ID matches the one stored on the account. */
export function staffIdMatches(accountStaffId, enteredStaffId) {
  const entered = typeof enteredStaffId === 'string' ? enteredStaffId.trim() : ''
  if (!entered) return true // optional field — blank means "do not check"
  const stored = typeof accountStaffId === 'string' ? accountStaffId.trim() : ''
  return stored !== '' && stored.toUpperCase() === entered.toUpperCase()
}

// Role -> dashboard path mapping. Kept in its own module (not in
// AuthContext.jsx) so that file only exports React components/hooks,
// which is what react-refresh requires.
export const ROLE_DASHBOARD_MAP = {
  user: '/user/dashboard',
  admin: '/admin/dashboard',
  technician: '/technician/dashboard',
  manager: '/manager/department-performance',
}

export function getDashboardPathForRole(role) {
  const normalized = typeof role === 'string' ? role.trim().toLowerCase() : ''
  return ROLE_DASHBOARD_MAP[normalized] || '/login'
}

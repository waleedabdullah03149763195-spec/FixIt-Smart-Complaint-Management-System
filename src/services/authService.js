import {
  apiRequest,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  setAuthToken,
  setStoredUser,
} from './apiClient'

export async function registerUser({
  fullName,
  email,
  password,
  studentStaffId,
  department,
  phone,
}) {
  return apiRequest('/auth/register', {
    method: 'POST',
    auth: false,
    body: {
      fullName,
      email,
      password,
      studentStaffId,
      department,
      phone,
    },
  })
}

export async function loginUser({ email, password }) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password },
  })

  if (data?.token) {
    setAuthToken(data.token)
  }
  if (data?.user) {
    setStoredUser(data.user)
  }

  return data
}

export async function getCurrentUser() {
  const data = await apiRequest('/auth/me')
  if (data?.user) {
    setStoredUser(data.user)
  }
  return data
}

export async function updateProfile({ fullName, phone, department }) {
  const data = await apiRequest('/auth/me', {
    method: 'PATCH',
    body: { fullName, phone, department },
  })
  if (data?.user) {
    setStoredUser(data.user)
  }
  return data
}

export async function changePassword({ currentPassword, newPassword }) {
  return apiRequest('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  })
}

export async function forgotPassword({ email }) {
  return apiRequest('/auth/forgot-password', {
    method: 'POST',
    auth: false,
    body: { email },
  })
}

export async function resetPassword({ token, password }) {
  return apiRequest('/auth/reset-password', {
    method: 'POST',
    auth: false,
    body: { token, password },
  })
}

export function logoutUser() {
  clearAuthSession()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fixit:logout'))
  }
}

export { getAuthToken, getStoredUser }

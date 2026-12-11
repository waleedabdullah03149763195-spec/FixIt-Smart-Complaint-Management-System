import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { clearAuthSession, getAuthToken, getStoredUser } from '../services/apiClient'
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService'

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

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (getAuthToken() ? getStoredUser() : null))
  const [isLoading, setIsLoading] = useState(() => Boolean(getAuthToken()))

  useEffect(() => {
    let isMounted = true

    async function restoreSession() {
      const token = getAuthToken()
      if (!token) {
        if (isMounted) {
          setUser(null)
          setIsLoading(false)
        }
        return
      }

      try {
        const data = await getCurrentUser()
        if (isMounted) {
          setUser(data?.user || null)
        }
      } catch {
        clearAuthSession()
        if (isMounted) {
          setUser(null)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    restoreSession()

    const handleUnauthorized = () => {
      if (isMounted) {
        setUser(null)
        setIsLoading(false)
      }
    }

    window.addEventListener('fixit:unauthorized', handleUnauthorized)
    window.addEventListener('fixit:logout', handleUnauthorized)
    return () => {
      isMounted = false
      window.removeEventListener('fixit:unauthorized', handleUnauthorized)
      window.removeEventListener('fixit:logout', handleUnauthorized)
    }
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const data = await loginUser({ email, password })
    setUser(data?.user || null)
    return {
      ...data,
      redirectTo: getDashboardPathForRole(data?.user?.role),
    }
  }, [])

  const register = useCallback(async (payload) => {
    return registerUser(payload)
  }, [])

  const logout = useCallback(() => {
    logoutUser()
    setUser(null)
  }, [])

  const value = {
    user,
    isAuthenticated: Boolean(user && getAuthToken()),
    isLoading,
    login,
    register,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

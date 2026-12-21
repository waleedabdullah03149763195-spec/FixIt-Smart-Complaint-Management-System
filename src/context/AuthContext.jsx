import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { clearAuthSession, getAuthToken, getStoredUser } from '../services/apiClient'
import {
  getCurrentUser,
  googleLoginUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService'
import { getDashboardPathForRole } from '../utils/roleDashboard'
import { applySettings } from '../utils/applySettings'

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

  const login = useCallback(async ({ email, password, portal, managerId }) => {
    const data = await loginUser({ email, password, portal, managerId })
    setUser(data?.user || null)
    return {
      ...data,
      redirectTo: getDashboardPathForRole(data?.user?.role),
    }
  }, [])

  const loginWithGoogle = useCallback(async ({ credential, portal, managerId }) => {
    const data = await googleLoginUser({ credential, portal, managerId })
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

  // Re-fetch the current user (e.g. after a profile update) so every
  // page using useAuth() sees the new name immediately.
  const refreshUser = useCallback(async () => {
    try {
      const data = await getCurrentUser()
      setUser(data?.user || null)
    } catch {
      // Keep the current user on a transient failure.
    }
  }, [])

  // Apply the account's saved appearance settings whenever the user loads
  useEffect(() => {
    applySettings(user?.settings || {})
  }, [user])

  const value = {
    user,
    isAuthenticated: Boolean(user && getAuthToken()),
    isLoading,
    login,
    loginWithGoogle,
    register,
    logout,
    refreshUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- provider + hook together is the standard context pattern; shared helpers live in utils/roleDashboard.js.
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

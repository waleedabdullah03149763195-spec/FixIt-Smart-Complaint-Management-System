// Local dev runs the API on its own port; deployed (e.g. Vercel) the API
// is served from the same domain under /api, so no env var is needed there.
const DEFAULT_API_BASE_URL =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:5000/api'
    : '/api'

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
)
  .trim()
  .replace(/\/+$/, '')

const TOKEN_STORAGE_KEY = 'fixit_auth_token'
const USER_STORAGE_KEY = 'fixit_current_user'

export class ApiError extends Error {
  constructor(status, message, errors = null, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
    this.data = data
  }
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setStoredUser(user) {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      localStorage.removeItem(USER_STORAGE_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
}

export function clearAuthSession() {
  setAuthToken('')
  setStoredUser(null)
}

function buildRequestUrl(endpoint, params) {
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  // API_BASE_URL may be relative ('/api' on the deployed site), so give
  // the URL constructor the page origin as its base.
  const base =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
  const url = new URL(`${API_BASE_URL}${normalizedPath}`, base)

  if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }
  }

  return url.toString()
}

/**
 * Centralized fetch wrapper for FixIt backend API calls.
 */
export async function apiRequest(
  endpoint,
  { method = 'GET', body, headers = {}, params, auth = true, signal } = {}
) {
  const requestHeaders = { ...headers }

  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json'
  }

  const token = auth ? getAuthToken() : ''
  if (auth && token && !requestHeaders.Authorization) {
    requestHeaders.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(buildRequestUrl(endpoint, params), {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the FixIt server. Please check your connection and try again.'
    )
  }

  const data = await response.json().catch(() => null)

  if (!response.ok || (data && data.success === false)) {
    if (response.status === 401 && auth) {
      clearAuthSession()
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('fixit:unauthorized'))
      }
    }

    const fallbackMessage =
      response.status === 401
        ? 'Your session has expired or is invalid. Please sign in again.'
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : 'Request failed. Please try again.'

    throw new ApiError(
      response.status,
      data?.message || fallbackMessage,
      data?.errors || null,
      data
    )
  }

  return data
}

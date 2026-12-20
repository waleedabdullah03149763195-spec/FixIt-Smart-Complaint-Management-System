import jwt from 'jsonwebtoken'
import { isUuid } from '../models/helpers.js'
import { USER_ROLES, findUserById } from '../models/User.js'
import { createHttpError } from './errorHandler.js'

/**
 * Verifies the Authorization Bearer JWT and attaches the Postgres user
 * (safe fields only) to req.user.
 */
export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader) {
      return next(createHttpError(401, 'Access denied. Authorization token is required.'))
    }

    const parts = authHeader.trim().split(/\s+/)
    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
      return next(createHttpError(401, 'Invalid authorization header format. Expected Bearer token.'))
    }

    const token = parts[1]
    const jwtSecret = process.env.JWT_SECRET

    if (!jwtSecret) {
      return next(createHttpError(500, 'Authentication service is not configured.'))
    }

    let decoded
    try {
      decoded = jwt.verify(token, jwtSecret)
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return next(createHttpError(401, 'Authentication token has expired. Please log in again.'))
      }
      if (jwtError.name === 'JsonWebTokenError' || jwtError.name === 'NotBeforeError') {
        return next(createHttpError(401, 'Invalid or malformed authentication token.'))
      }
      return next(createHttpError(401, 'Authentication failed.'))
    }

    if (!decoded || typeof decoded !== 'object' || !decoded.id || !isUuid(decoded.id)) {
      return next(createHttpError(401, 'Invalid authentication token payload.'))
    }

    // Fetch current authoritative user state (including role) from Postgres
    const currentUser = await findUserById(decoded.id)
    if (!currentUser) {
      return next(createHttpError(401, 'Authentication failed. User account no longer exists.'))
    }

    if (currentUser.isActive === false) {
      return next(createHttpError(403, 'Your account has been deactivated by the admin.'))
    }
    req.user = currentUser
    return next()
  } catch (error) {
    return next(error)
  }
}

/**
 * Restricts route access to users whose authoritative Postgres role matches
 * one of the allowed roles.
 */
export function authorizeRoles(...roles) {
  const allowedRoles = roles
    .flat()
    .filter((role) => typeof role === 'string')
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean)

  if (allowedRoles.length === 0) {
    throw new Error('authorizeRoles requires at least one valid role.')
  }

  for (const role of allowedRoles) {
    if (!USER_ROLES.includes(role)) {
      throw new Error(`Invalid role "${role}" passed to authorizeRoles.`)
    }
  }

  return (req, res, next) => {
    if (!req.user) {
      return next(createHttpError(401, 'Authentication required.'))
    }

    const currentRole =
      typeof req.user.role === 'string' ? req.user.role.trim().toLowerCase() : ''

    if (!allowedRoles.includes(currentRole)) {
      return next(
        createHttpError(
          403,
          'Access denied. You do not have permission to access this resource.'
        )
      )
    }

    return next()
  }
}

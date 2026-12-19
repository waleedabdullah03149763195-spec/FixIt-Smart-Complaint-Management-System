/**
 * Helper to create a structured HTTP error for centralized error handling.
 */
export function createHttpError(statusCode, message, errors) {
  const error = new Error(message)
  error.statusCode = statusCode
  error.isOperational = true
  if (errors && Object.keys(errors).length > 0) {
    error.errors = errors
  }
  return error
}

/**
 * Express middleware for unmatched API routes.
 */
export function notFound(req, res, next) {
  const error = new Error(`Route not found - ${req.method} ${req.originalUrl}`)
  error.statusCode = 404
  next(error)
}

const PG_UNIQUE_MESSAGES = {
  users_email_key: 'An account with this email address already exists.',
  users_student_staff_id_key:
    'An account with this Student / Staff ID already exists.',
  users_staff_id_key: 'An account with this Staff ID already exists.',
  feedback_complaint_id_user_id_key:
    'Feedback has already been submitted for this complaint.',
}

function formatPostgresError(err) {
  // 23505 — unique constraint violated (Postgres equivalent of Mongo E11000)
  if (err.code === '23505') {
    const constraint = err.constraint || ''
    const message =
      PG_UNIQUE_MESSAGES[constraint] || 'A record with this value already exists.'
    let errors
    if (constraint === 'users_email_key') errors = { email: message }
    else if (constraint === 'users_student_staff_id_key')
      errors = { studentStaffId: message }
    else if (constraint === 'users_staff_id_key') errors = { staffId: message }
    else if (constraint === 'feedback_complaint_id_user_id_key')
      errors = { complaint: message }
    return { statusCode: 409, message, errors }
  }

  // 23503 — foreign key violated (e.g. referencing a deleted user/complaint)
  if (err.code === '23503') {
    return {
      statusCode: 400,
      message: 'Referenced record does not exist.',
    }
  }

  // 23514 — CHECK constraint violated (e.g. rating outside 1–5)
  if (err.code === '23514') {
    return {
      statusCode: 400,
      message: 'Validation failed. A value is outside its allowed range.',
    }
  }

  // 22P02 — invalid text representation (e.g. a non-UUID string in a UUID column)
  // 22P02 / 42804 / 42703 — bad UUID / type / column
  if (err.code === '22P02' || err.code === '42804') {
    return { statusCode: 400, message: 'Invalid identifier value.' }
  }

  // 22001 — value too long for its column type
  if (err.code === '22001') {
    return {
      statusCode: 400,
      message: 'Validation failed. A value is too long.',
    }
  }

  return null
}

/**
 * Global Express error-handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  // _next is required by Express to recognise this as an error handler.
  void _next
  let statusCode =
    err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500)
  let message = err.message || 'Internal server error'
  let errors = err.errors

  // Malformed JSON payload from express.json()
  if (err.type === 'entity.parse.failed') {
    statusCode = 400
    message = 'Invalid JSON payload in request body.'
  }

  // Postgres driver errors (unique / FK / check / invalid UUID ...)
  const pgError = formatPostgresError(err)
  if (pgError) {
    statusCode = pgError.statusCode
    message = pgError.message
    errors = pgError.errors || errors
  }

  // Mask raw internal/driver error messages for non-operational 500s in production
  if (statusCode >= 500 && !err.isOperational && process.env.NODE_ENV === 'production') {
    message = 'Internal server error.'
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && Object.keys(errors).length > 0 && { errors }),
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack }),
  })
}

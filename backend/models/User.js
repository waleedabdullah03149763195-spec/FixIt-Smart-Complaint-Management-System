import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { query } from '../config/db.js'
import { toIso } from './helpers.js'

export const USER_ROLES = ['user', 'admin', 'technician', 'manager']

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PHONE_FORMAT_REGEX = /^[+]?[\d\s().-]+$/

const normalizeOptionalString = (value) => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

/**
 * Validate user fields the same way the old Mongoose schema did.
 * Returns an `errors` object (empty when valid) — used by the unit tests
 * and by controllers that need a second opinion.
 */
export function validateUserData(data = {}) {
  const errors = {}

  const fullName = typeof data.fullName === 'string' ? data.fullName.trim() : ''
  if (!fullName) errors.fullName = 'Full name is required.'
  else if (fullName.length < 2)
    errors.fullName = 'Full name must be at least 2 characters long.'
  else if (fullName.length > 100)
    errors.fullName = 'Full name cannot exceed 100 characters.'

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  if (!email) errors.email = 'Email address is required.'
  else if (email.length > 254) errors.email = 'Email address cannot exceed 254 characters.'
  else if (!EMAIL_REGEX.test(email)) errors.email = 'Please provide a valid email address.'

  if (data.password !== undefined) {
    if (typeof data.password !== 'string' || !data.password)
      errors.password = 'Password is required.'
    else if (data.password.length < 8)
      errors.password = 'Password must be at least 8 characters long.'
    else if (data.password.length > 128)
      errors.password = 'Password cannot exceed 128 characters.'
  }

  const role = data.role === undefined ? undefined : String(data.role).toLowerCase()
  if (role !== undefined && !USER_ROLES.includes(role)) {
    errors.role = 'Role must be one of: user, admin, technician, or manager.'
  }

  // ID rules per role:
  // - user (student): Student ID is REQUIRED, a Staff ID is not allowed.
  // - technician / manager: a Staff ID (Technician ID / Employee ID) is
  //   REQUIRED, a Student ID is not allowed.
  // - admin: created by the seed script, needs neither ID.
  const studentStaffId = normalizeOptionalString(data.studentStaffId)
  const staffId = normalizeOptionalString(data.staffId)
  if (studentStaffId && (studentStaffId.length < 3 || studentStaffId.length > 50)) {
    errors.studentStaffId = 'Student ID must be between 3 and 50 characters.'
  }
  if (staffId && (staffId.length < 3 || staffId.length > 50)) {
    errors.staffId = 'Staff ID must be between 3 and 50 characters.'
  }
  if (role === 'user') {
    if (!studentStaffId) errors.studentStaffId = 'Student ID is required.'
    if (staffId) errors.staffId = 'Students do not have a Staff ID.'
  } else if (role === 'technician' || role === 'manager') {
    if (!staffId) {
      errors.staffId =
        role === 'technician'
          ? 'Technician ID is required.'
          : 'Employee ID is required.'
    }
    if (studentStaffId) {
      errors.studentStaffId =
        role === 'technician'
          ? 'Technicians do not have a Student ID.'
          : 'Managers do not have a Student ID.'
    }
  }

  if (data.department !== undefined && data.department !== null) {
    const department = String(data.department).trim()
    if (department.length > 120)
      errors.department = 'Department name cannot exceed 120 characters.'
  }

  const phone = normalizeOptionalString(data.phone)
  if (phone) {
    const digits = phone.replace(/\D/g, '')
    if (!PHONE_FORMAT_REGEX.test(phone) || digits.length < 7 || digits.length > 15) {
      errors.phone = 'Please provide a valid phone number (7 to 15 digits).'
    }
  }

  return { errors }
}

/** Convert a `users` row to the safe JSON shape the frontend expects. */
export function toSafeUser(row) {
  if (!row) return null
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    studentStaffId: row.student_staff_id ?? null,
    staffId: row.staff_id ?? null,
    isVerified: row.is_verified ?? false,
    createdByAdmin: row.created_by_admin ?? false,
    department: row.department ?? '',
    phone: row.phone ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    // Compatibility: old code sometimes called req.user.toJSON()
    toJSON() {
      const rest = { ...this }
      delete rest.toJSON
      return rest
    },
  }
}

/** Same as toSafeUser, but the row also carries the password hash (login only). */
export function toUserWithPassword(row) {
  if (!row) return null
  const user = toSafeUser(row)
  user.passwordHash = row.password_hash
  return user
}

export async function hashPassword(plainPassword) {
  const salt = await bcrypt.genSalt(12)
  return bcrypt.hash(plainPassword, salt)
}

export async function comparePassword(candidatePassword, passwordHash) {
  if (!candidatePassword || !passwordHash) return false
  return bcrypt.compare(candidatePassword, passwordHash)
}

/** Create the SHA-256 hashed reset token (raw token is emailed, hash is stored). */
export function createPasswordResetToken() {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex')
  const expires = new Date(Date.now() + 15 * 60 * 1000)
  return { rawToken, hashedToken, expires }
}

export async function createUser({
  fullName,
  email,
  password,
  role = 'user',
  studentStaffId,
  staffId,
  isVerified = false,
  createdByAdmin = false,
  department = '',
  phone,
}) {
  const passwordHash = await hashPassword(password)
  const result = await query(
    `INSERT INTO users (full_name, email, password_hash, role, student_staff_id, staff_id,
                        is_verified, created_by_admin, department, phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      fullName.trim(),
      email.trim().toLowerCase(),
      passwordHash,
      role,
      normalizeOptionalString(studentStaffId) ?? null,
      normalizeOptionalString(staffId) ?? null,
      Boolean(isVerified),
      Boolean(createdByAdmin),
      typeof department === 'string' ? department.trim() : '',
      normalizeOptionalString(phone) ?? null,
    ]
  )
  return toSafeUser(result.rows[0])
}

export async function findUserByEmail(email, { withPassword = false } = {}) {
  const result = await query(
    'SELECT * FROM users WHERE email = $1',
    [String(email).trim().toLowerCase()]
  )
  const row = result.rows[0]
  return withPassword ? toUserWithPassword(row) : toSafeUser(row)
}

export async function findUserById(id) {
  const result = await query('SELECT * FROM users WHERE id = $1', [id])
  return toSafeUser(result.rows[0])
}

export async function findUserByStudentStaffId(studentStaffId) {
  const result = await query('SELECT id FROM users WHERE student_staff_id = $1', [
    studentStaffId,
  ])
  return result.rows[0] || null
}

export async function findUserByStaffId(staffId) {
  const result = await query('SELECT id FROM users WHERE staff_id = $1', [staffId])
  return result.rows[0] || null
}

export async function findUsersByRole(role, fields = null) {
  const columns =
    fields === 'id-only'
      ? 'id'
      : 'id, full_name, email, role, department, student_staff_id, staff_id, is_verified, created_by_admin, phone, created_at, updated_at'
  const result = await query(
    `SELECT ${columns} FROM users WHERE role = $1 ORDER BY full_name ASC`,
    [role]
  )
  return fields === 'id-only'
    ? result.rows.map((row) => ({ _id: row.id, id: row.id }))
    : result.rows.map(toSafeUser)
}

export async function findUserByResetToken(hashedToken) {
  const result = await query(
    `SELECT * FROM users
      WHERE reset_password_token = $1 AND reset_password_expires > now()`,
    [hashedToken]
  )
  return result.rows[0] || null
}

export async function setResetToken(userId, hashedToken, expires) {
  await query(
    'UPDATE users SET reset_password_token = $1, reset_password_expires = $2 WHERE id = $3',
    [hashedToken, expires, userId]
  )
}

export async function clearResetToken(userId) {
  await query(
    'UPDATE users SET reset_password_token = NULL, reset_password_expires = NULL WHERE id = $1',
    [userId]
  )
}

export async function updateUserPassword(userId, plainPassword) {
  const passwordHash = await hashPassword(plainPassword)
  await query(
    `UPDATE users
        SET password_hash = $1, reset_password_token = NULL, reset_password_expires = NULL
      WHERE id = $2`,
    [passwordHash, userId]
  )
}

export default {
  USER_ROLES,
  validateUserData,
  toSafeUser,
  hashPassword,
  comparePassword,
  createPasswordResetToken,
  createUser,
  findUserByEmail,
  findUserById,
  findUserByStaffId,
  findUserByStudentStaffId,
  findUsersByRole,
  findUserByResetToken,
  setResetToken,
  clearResetToken,
  updateUserPassword,
}

import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import {
  ensureEmailServiceConfigured,
  getClientBaseUrl,
  sendPasswordResetEmail,
} from '../config/mailer.js'
import {
  clearResetToken,
  comparePassword,
  createPasswordResetToken,
  createUser,
  findUserByEmail,
  findUserByResetToken,
  findUserByStaffId,
  findUserByStudentStaffId,
  approveStaffAccount,
  deleteUserCascade,
  findUserById,
  findUsersByRole,
  generateStaffId,
  isOwnerAccount,
  ownerEmail,
  setResetToken,
  updateUserPassword,
  updateUserProfile,
  validateUserData,
} from '../models/User.js'
import { createHttpError } from '../middleware/errorHandler.js'
import { query } from '../config/db.js'
import { emailError, gmailEmailError, nameError, passwordError, phoneError } from '../utils/validation.js'


function validateEmailValue(rawEmail, { requireGmail = false } = {}) {
  if (rawEmail === undefined || rawEmail === null) {
    return { error: 'Email address is required.', normalized: '' }
  }
  if (typeof rawEmail !== 'string') {
    return { error: 'Email address must be a valid string.', normalized: '' }
  }

  const normalized = rawEmail.trim().toLowerCase()
  if (!normalized) {
    return { error: 'Email address is required.', normalized: '' }
  }
  if (normalized.length > 254) {
    return { error: 'Email address cannot exceed 254 characters.', normalized: '' }
  }
  const err = requireGmail ? gmailEmailError(normalized) : emailError(normalized)
  if (err) return { error: err, normalized: '' }

  return { error: null, normalized }
}

// Default first password for owner-created admins: first name + 1234
// (same convention as staff; padded to 8 chars). They change it in Settings.
function defaultAccountPassword(fullName = '') {
  const first =
    String(fullName).trim().toLowerCase().replace(/[^a-z]/g, ' ').split(/\s+/)[0] || ''
  if (!first) return ''
  let password = `${first}1234`
  while (password.length < 8) password += '5'
  return password
}

function validateNewPasswordValue(rawPassword) {
  if (rawPassword === undefined || rawPassword === null) {
    return 'Password is required.'
  }
  if (typeof rawPassword !== 'string') {
    return 'Password must be a valid string.'
  }
  if (rawPassword.length === 0 || rawPassword.trim().length === 0) {
    return 'Password is required.'
  }
  return passwordError(rawPassword) || null
}

function validateRegistrationInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  // fullName (required)
  if (payload.fullName === undefined || payload.fullName === null) {
    errors.fullName = 'Full name is required.'
  } else if (typeof payload.fullName !== 'string') {
    errors.fullName = 'Full name must be a valid string.'
  } else {
    const trimmedFullName = payload.fullName.trim()
    if (!trimmedFullName) {
      errors.fullName = 'Full name is required.'
    } else if (nameError(trimmedFullName)) {
      errors.fullName = nameError(trimmedFullName)
    }
  }

  // email (required)
  const emailCheck = validateEmailValue(payload.email, { requireGmail: true })
  if (emailCheck.error) {
    errors.email = emailCheck.error
  }

  // password (required)
  const passwordError = validateNewPasswordValue(payload.password)
  if (passwordError) {
    errors.password = passwordError
  }

  // Public registration is for students/users ONLY (see role check below).
  const requestedRole =
    typeof payload.role === 'string' && payload.role.trim()
      ? payload.role.trim().toLowerCase()
      : 'user'
  // Public registration ALWAYS creates a 'user'. Technician, manager and
  // admin accounts can never be self-registered — an admin creates
  // technician/manager accounts, and the admin is seeded separately.
  if (requestedRole !== 'user') {
    errors.role =
      'Public registration creates student/user accounts only. Technician and manager accounts are created by an admin.'
  }
  const isStaffRequest = false

  // studentStaffId (Student ID — students only, never for staff)
  let normalizedStudentStaffId
  if (isStaffRequest) {
    if (payload.studentStaffId) {
      errors.studentStaffId =
        requestedRole === 'technician'
          ? 'Technicians do not have a Student ID. Your Technician ID is allotted by the admin on approval.'
          : 'Managers do not have a Student ID. Your Manager ID is allotted by the admin on approval.'
    }
  } else if (payload.studentStaffId === undefined || payload.studentStaffId === null) {
    errors.studentStaffId = 'Student ID is required.'
  } else if (typeof payload.studentStaffId !== 'string') {
    errors.studentStaffId = 'Student ID must be a valid string.'
  } else {
    const trimmedId = payload.studentStaffId.trim()
    if (!trimmedId) {
      errors.studentStaffId = 'Student ID is required.'
    } else if (trimmedId.length < 3 || trimmedId.length > 50) {
      errors.studentStaffId = 'Student ID must be between 3 and 50 characters.'
    } else {
      normalizedStudentStaffId = trimmedId
    }
  }

  // department (optional, validated when provided)
  let normalizedDepartment = ''
  if (isStaffRequest && (!payload.department || !String(payload.department).trim())) {
    errors.department =
      requestedRole === 'technician'
        ? 'Please select the issue category you work on (e.g. Plumbing, HVAC).'
        : 'Please select the department you will manage.'
  }
  if (payload.department !== undefined && payload.department !== null) {
    if (typeof payload.department !== 'string') {
      errors.department = 'Department must be a valid string.'
    } else {
      const trimmedDepartment = payload.department.trim()
      if (trimmedDepartment.length > 120) {
        errors.department = 'Department name cannot exceed 120 characters.'
      } else {
        normalizedDepartment = trimmedDepartment
      }
    }
  }

  // phone (optional, validated when provided)
  let normalizedPhone
  if (payload.phone !== undefined && payload.phone !== null) {
    if (typeof payload.phone !== 'string') {
      errors.phone = 'Phone number must be a valid string.'
    } else {
      const trimmedPhone = payload.phone.trim()
      if (trimmedPhone.length > 0) {
        if (phoneError(trimmedPhone)) {
          errors.phone = phoneError(trimmedPhone)
        } else {
          normalizedPhone = trimmedPhone
        }
      }
    }
  }

  return {
    errors,
    sanitized: {
      fullName: typeof payload.fullName === 'string' ? payload.fullName.trim() : '',
      email: emailCheck.normalized,
      password: payload.password,
      role: requestedRole,
      studentStaffId: normalizedStudentStaffId,
      department: normalizedDepartment,
      phone: normalizedPhone,
    },
  }
}

// Manager ID check: mandatory for manager accounts. The entered ID must
// match the staff_id allotted to that same manager account (MGR-1001...).
function managerIdError(user, payload) {
  const entered = [payload?.managerId, payload?.staffId]
    .find((v) => typeof v === 'string' && v.trim())
  if (!entered) return 'Manager ID is required. Enter the Manager ID allotted to your account (for example MGR-1001).'
  const stored = String(user?.staffId || '').trim()
  if (!stored || stored.toUpperCase() !== entered.trim().toUpperCase()) {
    return 'Invalid Manager ID. The Manager ID you entered does not match this manager account.'
  }
  return null
}

function validateLoginInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const emailCheck = validateEmailValue(payload.email)
  if (emailCheck.error) {
    errors.email = emailCheck.error
  }

  if (payload.password === undefined || payload.password === null) {
    errors.password = 'Password is required.'
  } else if (typeof payload.password !== 'string') {
    errors.password = 'Password must be a valid string.'
  } else if (payload.password.length === 0 || payload.password.trim().length === 0) {
    errors.password = 'Password is required.'
  }

  return {
    errors,
    sanitized: {
      email: emailCheck.normalized,
      password: payload.password,
    },
  }
}

function validateForgotPasswordInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const emailCheck = validateEmailValue(payload.email)
  if (emailCheck.error) {
    errors.email = emailCheck.error
  }

  return {
    errors,
    sanitized: {
      email: emailCheck.normalized,
    },
  }
}

function validateResetPasswordInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  let normalizedToken = ''
  if (payload.token === undefined || payload.token === null) {
    errors.token = 'Reset token is required.'
  } else if (typeof payload.token !== 'string') {
    errors.token = 'Reset token must be a valid string.'
  } else {
    normalizedToken = payload.token.trim()
    if (!normalizedToken) {
      errors.token = 'Reset token is required.'
    }
  }

  const rawPassword = payload.password !== undefined ? payload.password : payload.newPassword
  const passwordError = validateNewPasswordValue(rawPassword)
  if (passwordError) {
    errors.password = passwordError
  }

  return {
    errors,
    sanitized: {
      token: normalizedToken,
      password: rawPassword,
    },
  }
}

function validateUpdateProfileInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const updates = {}

  // fullName (optional here, validated when provided)
  if (payload.fullName !== undefined && payload.fullName !== null) {
    if (typeof payload.fullName !== 'string') {
      errors.fullName = 'Full name must be a valid string.'
    } else {
      const trimmed = payload.fullName.trim()
      if (!trimmed) {
        errors.fullName = 'Full name is required.'
      } else if (nameError(trimmed)) {
        errors.fullName = nameError(trimmed)
      } else {
        updates.fullName = trimmed
      }
    }
  }

  // phone (optional, validated when provided and non-empty)
  if (payload.phone !== undefined && payload.phone !== null) {
    if (typeof payload.phone !== 'string') {
      errors.phone = 'Phone number must be a valid string.'
    } else {
      const trimmedPhone = payload.phone.trim()
      if (trimmedPhone.length > 0) {
        if (phoneError(trimmedPhone)) {
          errors.phone = phoneError(trimmedPhone)
        } else {
          updates.phone = trimmedPhone
        }
      } else {
        updates.phone = null
      }
    }
  }

  // department (optional, validated when provided)
  if (payload.department !== undefined && payload.department !== null) {
    if (typeof payload.department !== 'string') {
      errors.department = 'Department must be a valid string.'
    } else {
      const trimmedDepartment = payload.department.trim()
      if (trimmedDepartment.length > 120) {
        errors.department = 'Department name cannot exceed 120 characters.'
      } else {
        updates.department = trimmedDepartment
      }
    }
  }

  // avatar (optional profile photo as a compressed data URL, or null to reset)
  if (payload.avatar !== undefined) {
    if (payload.avatar === null) {
      updates.avatar = null
    } else if (
      typeof payload.avatar !== 'string' ||
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(payload.avatar) ||
      payload.avatar.length > 600_000
    ) {
      errors.avatar = 'Profile photo must be a JPG, PNG or WebP image under 450 KB.'
    } else {
      updates.avatar = payload.avatar
    }
  }

  // settings (account preferences object, whitelisted keys only)
  if (payload.settings !== undefined) {
    const allowedStrings = {
      language: 20,
      timeZone: 20,
      dateFormat: 20,
      defaultBuilding: 120,
      theme: 20,
      density: 20,
      profileVisibility: 20,
      availability: 20,
    }
    const allowedBooleans = [
      'autoRefreshComplaints',
      'emailNotifications',
      'statusUpdateAlerts',
      'technicianAssignmentAlerts',
      'feedbackReminders',
      'campusBroadcasts',
      'reducedAnimations',
      'sharePhoneOnDispatch',
      'allowCampusSurveys',
      'anonymousFeedbackByDefault',
    ]
    if (
      !payload.settings ||
      typeof payload.settings !== 'object' ||
      Array.isArray(payload.settings)
    ) {
      errors.settings = 'Settings must be an object.'
    } else {
      const clean = {}
      for (const [key, max] of Object.entries(allowedStrings)) {
        const value = payload.settings[key]
        if (value === undefined) continue
        if (typeof value !== 'string' || value.length > max) {
          errors.settings = `Invalid value for ${key}.`
          break
        }
        clean[key] = value
      }
      if (!errors.settings) {
        for (const key of allowedBooleans) {
          const value = payload.settings[key]
          if (value === undefined) continue
          if (typeof value !== 'boolean') {
            errors.settings = `Invalid value for ${key}.`
            break
          }
          clean[key] = value
        }
      }
      if (!errors.settings) updates.settings = clean
    }
  }

  // Role, email, password and IDs are never updatable through this
  // endpoint — any such fields in the payload are ignored.
  return { errors, updates }
}

function validateChangePasswordInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  if (payload.currentPassword === undefined || payload.currentPassword === null) {
    errors.currentPassword = 'Current password is required.'
  } else if (typeof payload.currentPassword !== 'string') {
    errors.currentPassword = 'Current password must be a valid string.'
  } else if (!payload.currentPassword) {
    errors.currentPassword = 'Current password is required.'
  }

  const newPasswordError = validateNewPasswordValue(payload.newPassword)
  if (newPasswordError) {
    errors.newPassword = newPasswordError
  } else if (payload.newPassword === payload.currentPassword) {
    errors.newPassword = 'New password must be different from the current password.'
  }

  return {
    errors,
    sanitized: {
      currentPassword: payload.currentPassword,
      newPassword: payload.newPassword,
    },
  }
}

function generateAuthToken(user) {
  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) {
    throw createHttpError(500, 'Authentication service is not configured.')
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || '7d'

  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    jwtSecret,
    { expiresIn }
  )
}

/**
 * POST /api/auth/register
 * Public registration. Always creates a 'user' (student/staff member)
 * account; technician/manager/admin roles are rejected here.
 */
export async function registerUser(req, res, next) {
  try {
    const { errors, sanitized } = validateRegistrationInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const existingEmailUser = await findUserByEmail(sanitized.email)
    if (existingEmailUser) {
      const message = 'An account with this email address already exists.'
      return next(createHttpError(409, message, { email: message }))
    }

    if (sanitized.studentStaffId) {
      const existingStudentStaffUser = await findUserByStudentStaffId(
        sanitized.studentStaffId
      )
      if (existingStudentStaffUser) {
        const message = 'An account with this Student / Staff ID already exists.'
        return next(createHttpError(409, message, { studentStaffId: message }))
      }
    }

    const createdUser = await createUser({
      fullName: sanitized.fullName,
      email: sanitized.email,
      password: sanitized.password,
      role: 'user',
      studentStaffId: sanitized.studentStaffId,
      isVerified: true,
      department: sanitized.department,
      phone: sanitized.phone,
    })

    return res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      user: createdUser,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/rbac/users  (admin only — see rbacRoutes.js)
 * An admin creates a technician or manager account; the OWNER admin
 * (Waleed Abdullah) can also create admin accounts. Public registration
 * can never create any of these, and this endpoint never creates users.
 *
 * Required: fullName, email, password, role ('technician' | 'manager'),
 * department. The Staff ID is NOT typed by anyone: the system allots it
 * (TECH-1001, TECH-1002, ... for technicians; MGR-1001, ... for managers)
 * and returns it in the response so the admin can tell the new staff
 * member their ID. A staffId may still be supplied (e.g. migrating an
 * existing roster) — it is validated and must be unique. The account is
 * verified by the creating admin at creation time (isVerified = true,
 * createdByAdmin = true) and has NO Student ID.
 */
export async function createStaffAccount(req, res, next) {
  try {
    const payload = req.body && typeof req.body === 'object' ? req.body : {}
    const role = typeof payload.role === 'string' ? payload.role.trim().toLowerCase() : ''

    if (role !== 'technician' && role !== 'manager' && role !== 'admin') {
      return next(
        createHttpError(
          400,
          'Only technician, manager and admin accounts can be created here. User accounts use public registration.',
          { role: 'Role must be technician, manager or admin.' }
        )
      )
    }

    // OWNER RULE: only the owner admin (Waleed Abdullah) can create
    // another admin account. A non-owner admin gets 403.
    if (role === 'admin' && !isOwnerAccount(req.user)) {
      return next(
        createHttpError(
          403,
          'Only the owner admin can create admin accounts.'
        )
      )
    }

    // Admin password: owner may set one, otherwise first name + 1234.
    const password =
      role === 'admin' &&
      (typeof payload.password !== 'string' || !payload.password.trim())
        ? defaultAccountPassword(payload.fullName)
        : payload.password
    const department =
      role === 'admin' &&
      (typeof payload.department !== 'string' || !payload.department.trim())
        ? 'Campus Administration'
        : payload.department

    const { errors } = validateUserData({
      fullName: payload.fullName,
      email: payload.email,
      password,
      role,
      staffId: payload.staffId,
      department,
      phone: payload.phone,
    })
    if (payload.studentStaffId) {
      errors.studentStaffId =
        role === 'technician'
          ? 'Technicians do not have a Student ID.'
          : role === 'manager'
            ? 'Managers do not have a Student ID.'
            : 'Admins do not have a Student ID.'
    }
    if (typeof department !== 'string' || !department.trim()) {
      errors.department = 'Department is required.'
    }

    // Technician team link: admin may assign the technician to a manager.
    let managerId = null
    if (role === 'technician' && payload.managerId) {
      const mgr = await findUserById(payload.managerId).catch(() => null)
      if (!mgr || mgr.role !== 'manager') errors.managerId = 'Selected manager was not found.'
      else managerId = mgr.id
    }
    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const email = String(payload.email).trim().toLowerCase()
    if (await findUserByEmail(email)) {
      const message = 'An account with this email address already exists.'
      return next(createHttpError(409, message, { email: message }))
    }

    const suppliedStaffId =
      typeof payload.staffId === 'string' && payload.staffId.trim()
        ? payload.staffId.trim()
        : null
    if (suppliedStaffId && (await findUserByStaffId(suppliedStaffId))) {
      const message = 'An account with this Staff ID already exists.'
      return next(createHttpError(409, message, { staffId: message }))
    }

    let createdUser = null
    let staffId = suppliedStaffId
    for (let attempt = 0; attempt < 5 && !createdUser; attempt += 1) {
      if (!staffId) staffId = await generateStaffId(role)
      try {
        createdUser = await createUser({
          fullName: String(payload.fullName).trim(),
          email,
          password,
          role,
          staffId,
          isVerified: true,
          createdByAdmin: true,
          department: department.trim(),
          phone: payload.phone,
          managerId,
        })
      } catch (error) {
        if (error?.code === '23505' && !suppliedStaffId) {
          staffId = null
          continue
        }
        throw error
      }
    }
    if (!createdUser) {
      return next(
        createHttpError(500, 'Could not allot a Staff ID. Please try again.')
      )
    }

    const idLabel =
      role === 'technician' ? 'Technician ID' : role === 'manager' ? 'Manager ID' : 'Admin ID'
    const roleLabel =
      role === 'technician' ? 'Technician' : role === 'manager' ? 'Manager' : 'Admin'
    return res.status(201).json({
      success: true,
      message: `${roleLabel} account created successfully. Allotted ${idLabel}: ${createdUser.staffId}.`,
      user: createdUser,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/rbac/users  (admin only — see rbacRoutes.js)
 * Lists all accounts (safe fields only) so the admin can see who exists
 * and which staff accounts they have created.
 */
export async function listAllUsers(req, res, next) {
  try {
    const { role } = req.query || {}
    let users
    if (typeof role === 'string' && role.trim()) {
      users = await findUsersByRole(role.trim().toLowerCase())
    } else {
      users = []
      for (const r of ['admin', 'manager', 'technician', 'user']) {
        users.push(...(await findUsersByRole(r)))
      }
    }
    return res.status(200).json({ success: true, count: users.length, users })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/rbac/users/:id/approve  (admin only)
 * Approves a pending technician/manager registration request and allots
 * their Staff ID (TECH-1001... / MGR-1001...) at approval time.
 */
export async function approveStaffRegistration(req, res, next) {
  try {
    const target = await findUserById(req.params.id)
    if (!target) {
      return next(createHttpError(404, 'Account not found.'))
    }
    if (target.role !== 'technician' && target.role !== 'manager') {
      return next(
        createHttpError(400, 'Only technician and manager requests need approval.')
      )
    }
    if (target.isVerified) {
      return next(createHttpError(400, 'This account is already approved.'))
    }

    let approved = null
    for (let attempt = 0; attempt < 5 && !approved; attempt += 1) {
      const staffId = await generateStaffId(target.role)
      try {
        approved = await approveStaffAccount(target.id, staffId)
      } catch (error) {
        if (error?.code !== '23505') throw error
      }
    }
    if (!approved) {
      return next(createHttpError(500, 'Could not allot a Staff ID. Please try again.'))
    }

    const idLabel = target.role === 'technician' ? 'Technician ID' : 'Manager ID'
    return res.status(200).json({
      success: true,
      message: `${target.fullName} approved. Allotted ${idLabel}: ${approved.staffId}.`,
      user: approved,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * DELETE /api/rbac/users/:id  (admin only)
 * Delete an account with cascade. The owner admin can never be deleted;
 * other admins only by the owner; nobody deletes their own account here.
 */
export async function deleteUserAccount(req, res, next) {
  try {
    const target = await findUserById(req.params.id)
    if (!target) return next(createHttpError(404, 'Account not found.'))
    if (isOwnerAccount(target)) {
      return next(createHttpError(403, 'The owner admin account cannot be deleted.'))
    }
    if (target.id === req.user.id) {
      return next(createHttpError(403, 'You cannot delete your own account here.'))
    }
    if (target.role === 'admin' && !isOwnerAccount(req.user)) {
      return next(createHttpError(403, 'Only the owner admin can delete admin accounts.'))
    }
    await deleteUserCascade(target.id)
    return res.status(200).json({
      success: true,
      message: `${target.fullName} (${target.role}) has been deleted.`,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/rbac/users/:id  (admin only)
 * Edit an account: name, email, phone, department,
 * student ID (students), and isActive (activate/deactivate).
 */
export async function updateStaffAccount(req, res, next) {
  try {
    const target = await findUserById(req.params.id)
    if (!target) return next(createHttpError(404, 'Account not found.'))
    if (isOwnerAccount(target)) {
      return next(createHttpError(403, 'The owner admin account cannot be edited or deactivated here.'))
    }
    if (target.id === req.user.id) {
      return next(createHttpError(403, 'You cannot edit or deactivate your own account here. Use your profile and settings instead.'))
    }
    if (target.role === 'admin' && !isOwnerAccount(req.user)) {
      return next(createHttpError(403, 'Only the owner admin can edit or deactivate admin accounts.'))
    }
    const payload = req.body && typeof req.body === 'object' ? req.body : {}
    const errors = {}
    const updates = {}
    if (payload.fullName !== undefined) {
      const err = nameError(payload.fullName)
      if (err) errors.fullName = err
      else updates.fullName = String(payload.fullName).trim()
    }
    if (payload.email !== undefined) {
      // Changing an account's email requires @gmail.com; keeping the
      // existing (possibly non-gmail) email unchanged stays allowed.
      const changing =
        typeof payload.email !== 'string' ||
        payload.email.trim().toLowerCase() !== String(target.email || '').toLowerCase()
      const { error, normalized } = validateEmailValue(payload.email, {
        requireGmail: changing,
      })
      if (error) errors.email = error
      else updates.email = normalized
    }
    if (payload.phone !== undefined) {
      if (payload.phone === null || payload.phone === '') updates.phone = null
      else {
        const err = phoneError(payload.phone)
        if (err) errors.phone = err
        else updates.phone = String(payload.phone).trim()
      }
    }
    if (payload.department !== undefined) {
      if (typeof payload.department !== 'string' || !payload.department.trim()) {
        errors.department = 'Department is required.'
      } else updates.department = payload.department.trim()
    }
    if (payload.studentStaffId !== undefined) {
      if (target.role !== 'user') {
        errors.studentStaffId = 'Only students have a Student ID.'
      } else if (!/^\d{4,10}$/.test(String(payload.studentStaffId).trim())) {
        errors.studentStaffId = 'Student ID must be 4-10 digits.'
      } else updates.studentStaffId = String(payload.studentStaffId).trim()
    }
    if (payload.isActive !== undefined) {
      if (typeof payload.isActive !== 'boolean') errors.isActive = 'isActive must be true or false.'
      else updates.isActive = payload.isActive
    }
    if (payload.managerId !== undefined) {
      if (target.role !== 'technician') {
        errors.managerId = 'Only technicians belong to a manager team.'
      } else if (!payload.managerId) {
        updates.managerId = null
      } else {
        const mgr = await findUserById(payload.managerId).catch(() => null)
        if (!mgr || mgr.role !== 'manager') errors.managerId = 'Selected manager was not found.'
        else updates.managerId = mgr.id
      }
    }
    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }
    if (updates.email && updates.email === ownerEmail() && !isOwnerAccount(target)) {
      return next(createHttpError(403, 'That email belongs to the owner admin account.'))
    }
    if (updates.email && updates.email !== target.email) {
      const existing = await findUserByEmail(updates.email)
      if (existing && existing.id !== target.id) {
        const message = 'An account with this email address already exists.'
        return next(createHttpError(409, message, { email: message }))
      }
    }
    if (updates.studentStaffId && updates.studentStaffId !== target.studentStaffId) {
      const existing = await findUserByStudentStaffId(updates.studentStaffId)
      if (existing && existing.id !== target.id) {
        const message = 'This Student ID is already in use.'
        return next(createHttpError(409, message, { studentStaffId: message }))
      }
    }
    const updated = await updateUserProfile(target.id, updates)
    return res.status(200).json({ success: true, message: 'Account updated.', user: updated })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/auth/login
 * Authenticates a user by normalized email and password and issues a JWT.
 */
export async function loginUser(req, res, next) {
  try {
    const { errors, sanitized } = validateLoginInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const user = await findUserByEmail(sanitized.email, { withPassword: true })
    const isPasswordValid = user
      ? await comparePassword(sanitized.password, user.passwordHash)
      : false

    if (!user || !isPasswordValid) {
      return next(createHttpError(401, 'Invalid email or password.'))
    }

    if (user.isActive === false) {
      return next(
        createHttpError(403, 'Your account has been deactivated by the admin. Please contact the campus administration.')
      )
    }
    if (
      (user.role === 'technician' || user.role === 'manager') &&
      !user.isVerified
    ) {
      return next(
        createHttpError(
          403,
          'Your account is waiting for admin approval. Once approved, your Staff ID will be allotted and you can sign in.'
        )
      )
    }

    // Portal enforcement (when the frontend sends one) + mandatory
    // Manager ID verification for manager accounts. Email + password
    // alone never opens a manager session.
    const portal =
      typeof req.body?.portal === 'string' && req.body.portal.trim()
        ? req.body.portal.trim().toLowerCase()
        : null
    if (portal && portal !== user.role) {
      return next(
        createHttpError(403, 'This account belongs to a different portal. Please select the correct portal and try again.')
      )
    }
    if (user.role === 'manager') {
      const idError = managerIdError(user, req.body)
      if (idError) {
        return next(createHttpError(401, idError, { managerId: idError }))
      }
    }

    const token = generateAuthToken(user)
    // Strip the password hash before sending the user back.
    const safeUser = { ...user }
    delete safeUser.passwordHash

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: safeUser,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/auth/google
 * Sign in with Google. The frontend sends the ID token ("credential")
 * from Google Identity Services; we verify it server-side with Google's
 * tokeninfo endpoint (no extra dependency) and check audience, issuer,
 * expiry and verified email before trusting any of it.
 *
 * Existing account (same email) -> signed in with its real role.
 * New email -> a student/user account is created (role 'user' only;
 * Google sign-in can NEVER create technician/manager/admin accounts).
 * Optional `portal`: when sent, the account's role must match it,
 * exactly like the password-login portal check on the frontend.
 */
export async function googleAuth(req, res, next) {
  try {
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}
    const credential =
      typeof payload.credential === 'string' ? payload.credential.trim() : ''
    if (!credential) {
      return next(
        createHttpError(400, 'Validation failed.', {
          credential: 'Google credential is required.',
        })
      )
    }

    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim()
    if (!clientId) {
      return next(
        createHttpError(
          503,
          'Google sign-in is not configured yet. Please sign in with email and password.'
        )
      )
    }

    const portal =
      typeof payload.portal === 'string' && payload.portal.trim()
        ? payload.portal.trim().toLowerCase()
        : null
    if (portal && !['user', 'admin', 'technician', 'manager'].includes(portal)) {
      return next(
        createHttpError(400, 'Validation failed.', {
          portal: 'Unknown portal.',
        })
      )
    }

    let info
    try {
      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      )
      if (!response.ok) throw new Error(`tokeninfo ${response.status}`)
      info = await response.json()
    } catch {
      return next(
        createHttpError(401, 'Google sign-in could not be verified. Please try again.')
      )
    }

    const emailVerified =
      info.email_verified === true || info.email_verified === 'true'
    const expiresAt = Number(info.exp) * 1000
    const emailCheck = validateEmailValue(info.email)
    if (
      info.aud !== clientId ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(info.iss) ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() ||
      !emailVerified ||
      emailCheck.error
    ) {
      return next(
        createHttpError(401, 'Google sign-in could not be verified. Please try again.')
      )
    }
    const email = emailCheck.normalized

    let user = await findUserByEmail(email)
    let isNewUser = false

    if (!user) {
      // A brand-new Google account is always a student/user. On a staff
      // or admin portal there is nothing to sign in to — say so plainly
      // instead of silently creating a student account there.
      if (portal && portal !== 'user') {
        return next(
          createHttpError(
            403,
            'No account exists for this Google email on this portal. Google sign-in creates student/user accounts only; technician, manager and admin accounts are created by an admin.'
          )
        )
      }
      const rawName =
        typeof info.name === 'string' && info.name.trim()
          ? info.name.trim()
          : email.split('@')[0]
      const fullName = (rawName.length >= 2 ? rawName : `${rawName} User`).slice(0, 100)
      const picture =
        typeof info.picture === 'string' &&
        /^https:\/\//.test(info.picture) &&
        info.picture.length <= 500
          ? info.picture
          : undefined
      try {
        user = await createUser({
          fullName,
          email,
          // Random unusable password: Google users sign in with Google.
          // (Forgot-password can still set a real one later if wanted.)
          password: crypto.randomBytes(32).toString('hex'),
          role: 'user',
          studentStaffId: undefined,
          isVerified: true,
          department: 'General',
          avatar: picture,
        })
        isNewUser = true
      } catch (error) {
        // Race: the account was created between the lookup and insert.
        if (error?.code === '23505') {
          user = await findUserByEmail(email)
        }
        if (!user) throw error
      }
    }

    if (portal && user.role !== portal) {
      return next(
        createHttpError(
          403,
          'This Google account belongs to a different portal. Please select the correct portal and try again.'
        )
      )
    }
    if (user.role === 'manager') {
      const idError = managerIdError(user, payload)
      if (idError) {
        return next(createHttpError(401, idError, { managerId: idError }))
      }
    }
    if (user.isActive === false) {
      return next(
        createHttpError(403, 'Your account has been deactivated by the admin. Please contact the campus administration.')
      )
    }
    if (
      (user.role === 'technician' || user.role === 'manager') &&
      !user.isVerified
    ) {
      return next(
        createHttpError(
          403,
          'Your account is waiting for admin approval. Once approved, your Staff ID will be allotted and you can sign in.'
        )
      )
    }

    const token = generateAuthToken(user)
    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user,
      isNewUser,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's safe profile from req.user.
 */
export function getCurrentUser(req, res, next) {
  if (!req.user) {
    return next(createHttpError(401, 'Authentication required.'))
  }

  return res.status(200).json({
    success: true,
    user: typeof req.user.toJSON === 'function' ? req.user.toJSON() : req.user,
  })
}

/**
 * PATCH /api/auth/me
 * Updates the logged-in user's own profile (fullName, phone, department
 * only). Role, email, password and IDs can never change through this
 * endpoint — such fields in the payload are ignored.
 */
export async function updateCurrentUser(req, res, next) {
  try {
    if (!req.user) {
      return next(createHttpError(401, 'Authentication required.'))
    }

    const { errors, updates } = validateUpdateProfileInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    if (Object.keys(updates).length === 0) {
      return next(
        createHttpError(400, 'Nothing to update. Provide fullName, phone, department, or avatar.', {
          fullName: 'Provide at least one updatable field: fullName, phone, or department.',
        })
      )
    }

    const updatedUser = await updateUserProfile(req.user._id, updates)
    if (!updatedUser) {
      return next(createHttpError(404, 'User account no longer exists.'))
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: updatedUser,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/auth/change-password
 * Verifies the current password with bcrypt, then hashes and saves the
 * new one. The new password must be 8–128 characters and different from
 * the current password.
 */
export async function changePassword(req, res, next) {
  try {
    if (!req.user) {
      return next(createHttpError(401, 'Authentication required.'))
    }

    const { errors, sanitized } = validateChangePasswordInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const user = await findUserByEmail(req.user.email, { withPassword: true })
    const isCurrentValid = user
      ? await comparePassword(sanitized.currentPassword, user.passwordHash)
      : false

    if (!user || !isCurrentValid) {
      return next(createHttpError(401, 'Current password is incorrect.'))
    }

    await updateUserPassword(user._id, sanitized.newPassword)

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully.',
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/auth/forgot-password
 * Generates and stores a hashed, time-limited reset token without revealing account existence.
 */
export async function forgotPassword(req, res, next) {
  try {
    const { errors, sanitized } = validateForgotPasswordInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    // Verify email transport configuration before querying user to prevent enumeration via 500 vs 200
    ensureEmailServiceConfigured()

    const user = await findUserByEmail(sanitized.email)

    if (user) {
      const { rawToken, hashedToken, expires } = createPasswordResetToken()
      await setResetToken(user._id, hashedToken, expires)

      const resetUrl = `${getClientBaseUrl()}/reset-password?token=${rawToken}`

      try {
        await sendPasswordResetEmail({
          to: user.email,
          fullName: user.fullName,
          resetUrl,
        })
      } catch (mailError) {
        await clearResetToken(user._id)

        console.error('[FixIt Mail] Failed to deliver password reset email.')
        return next(
          mailError?.statusCode
            ? mailError
            : createHttpError(500, 'Unable to send password reset email right now. Please try again later.')
        )
      }
    }

    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, password reset instructions have been processed.',
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/auth/reset-password
 * Verifies the reset token hash and expiry, updates the password, and clears reset fields.
 */
export async function resetPassword(req, res, next) {
  try {
    const { errors, sanitized } = validateResetPasswordInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(sanitized.token)
      .digest('hex')

    const user = await findUserByResetToken(hashedToken)

    if (!user) {
      return next(createHttpError(400, 'Password reset token is invalid or has expired.'))
    }

    await updateUserPassword(user.id, sanitized.password)

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You may now log in with your new password.',
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/rbac/departments  (admin only)
 * Departments are derived from user accounts; renaming updates every
 * account in that department in one go.
 */
export async function renameDepartment(req, res, next) {
  try {
    const from = String(req.body?.from || '').trim()
    const to = String(req.body?.to || '').trim()
    if (from.length < 2 || to.length < 3 || to.length > 120) {
      return next(createHttpError(400, 'Enter a complete new department name (at least 3 characters).'))
    }
    if (from.toLowerCase() === to.toLowerCase()) {
      return next(createHttpError(400, 'The new name is the same as the current department name.'))
    }
    const result = await query(
      'UPDATE users SET department = $1 WHERE department = $2',
      [to, from]
    )
    if (result.rowCount === 0) {
      return next(createHttpError(404, 'No accounts found in that department.'))
    }
    return res.status(200).json({
      success: true,
      message: `Department renamed to ${to} (${result.rowCount} account${result.rowCount === 1 ? '' : 's'} updated).`,
      from, to, updated: result.rowCount,
    })
  } catch (error) { return next(error) }
}

import { randomUUID } from 'node:crypto'
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  createComplaint as createComplaintRecord,
  deleteComplaintById,
  findComplaintById,
  findComplaints,
  findTechnicians,
  updateComplaintById,
  appendAdminRemark,
} from '../models/Complaint.js'
import { findUserById } from '../models/User.js'
import { isUuid } from '../models/helpers.js'
import { phoneError } from '../utils/validation.js'
import { createHttpError } from '../middleware/errorHandler.js'
import { query } from '../config/db.js'
import {
  createNotificationsSafe,
  notifyAdminsSafe,
} from './notificationController.js'

export const POPULATE_CREATOR_FIELDS = 'fullName email role department studentStaffId'
export const POPULATE_TECHNICIAN_FIELDS = 'fullName email role department'

function validateTextField(value, fieldLabel, minLength, maxLength, required = true) {
  if (value === undefined || value === null) {
    return required
      ? { error: `${fieldLabel} is required.`, value: undefined }
      : { error: null, value: undefined }
  }

  if (typeof value !== 'string') {
    return { error: `${fieldLabel} must be a valid string.`, value: undefined }
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return { error: `${fieldLabel} is required.`, value: undefined }
  }

  if (trimmed.length < minLength) {
    return {
      error: `${fieldLabel} must be at least ${minLength} characters long.`,
      value: undefined,
    }
  }

  if (trimmed.length > maxLength) {
    return {
      error: `${fieldLabel} cannot exceed ${maxLength} characters.`,
      value: undefined,
    }
  }

  return { error: null, value: trimmed }
}

function validateEnumField(value, fieldLabel, allowedValues, defaultValue) {
  if (value === undefined || value === null || value === '') {
    return { error: null, value: defaultValue }
  }

  if (typeof value !== 'string') {
    return {
      error: `${fieldLabel} must be one of: ${allowedValues.join(', ')}.`,
      value: undefined,
    }
  }

  const normalized = value.trim().toLowerCase()
  if (!allowedValues.includes(normalized)) {
    return {
      error: `${fieldLabel} must be one of: ${allowedValues.join(', ')}.`,
      value: undefined,
    }
  }

  return { error: null, value: normalized }
}

function validateCreateComplaintInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const titleCheck = validateTextField(payload.title, 'Complaint title', 3, 150, true)
  if (titleCheck.error) errors.title = titleCheck.error

  const descriptionCheck = validateTextField(
    payload.description,
    'Complaint description',
    10,
    2000,
    true
  )
  if (descriptionCheck.error) errors.description = descriptionCheck.error

  const categoryCheck = validateTextField(payload.category, 'Complaint category', 2, 100, true)
  if (categoryCheck.error) errors.category = categoryCheck.error

  const locationCheck = validateTextField(payload.location, 'Complaint location', 2, 200, true)
  if (locationCheck.error) errors.location = locationCheck.error

  const phone = typeof payload.phone === 'string' ? payload.phone.trim() : ''
  const phoneErr = phoneError(phone, { required: true })
  if (phoneErr) errors.phone = phoneErr

  const priorityCheck = validateEnumField(
    payload.priority,
    'Priority',
    COMPLAINT_PRIORITIES,
    'medium'
  )
  if (priorityCheck.error) errors.priority = priorityCheck.error

  // Optional complaint photos: the frontend sends compressed images as
  // data URLs. Validate strictly so only real images are stored.
  const attachments = []
  if (payload.attachments !== undefined) {
    if (!Array.isArray(payload.attachments) || payload.attachments.length > 3) {
      errors.attachments = 'You can attach up to 3 photos.'
    } else {
      for (const [index, att] of payload.attachments.entries()) {
        const url = att && typeof att.url === 'string' ? att.url : ''
        const isImage = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)
        if (!isImage || url.length > 1_500_000) {
          errors.attachments = 'Each photo must be a JPG, PNG or WebP image under 1 MB.'
          break
        }
        attachments.push({
          id: `photo-${index + 1}`,
          name:
            att && typeof att.name === 'string' && att.name.trim()
              ? att.name.trim().slice(0, 120)
              : `photo-${index + 1}.jpg`,
          size:
            att && typeof att.size === 'string' ? att.size.slice(0, 30) : '',
          url,
        })
      }
    }
  }

  return {
    errors,
    sanitized: {
      title: titleCheck.value,
      description: descriptionCheck.value,
      category: categoryCheck.value,
      location: locationCheck.value,
      priority: priorityCheck.value,
      phone,
      attachments,
    },
  }
}

function validateUpdateComplaintInput(body) {
  const errors = {}
  const updates = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
    const check = validateTextField(payload.title, 'Complaint title', 3, 150, true)
    if (check.error) errors.title = check.error
    else updates.title = check.value
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
    const check = validateTextField(
      payload.description,
      'Complaint description',
      10,
      2000,
      true
    )
    if (check.error) errors.description = check.error
    else updates.description = check.value
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'category')) {
    const check = validateTextField(payload.category, 'Complaint category', 2, 100, true)
    if (check.error) errors.category = check.error
    else updates.category = check.value
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'location')) {
    const check = validateTextField(payload.location, 'Complaint location', 2, 200, true)
    if (check.error) errors.location = check.error
    else updates.location = check.value
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
    if (
      payload.priority === null ||
      payload.priority === '' ||
      typeof payload.priority !== 'string'
    ) {
      errors.priority = `Priority must be one of: ${COMPLAINT_PRIORITIES.join(', ')}.`
    } else {
      const check = validateEnumField(
        payload.priority,
        'Priority',
        COMPLAINT_PRIORITIES,
        undefined
      )
      if (check.error) errors.priority = check.error
      else updates.priority = check.value
    }
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
    if (
      payload.status === null ||
      payload.status === '' ||
      typeof payload.status !== 'string'
    ) {
      errors.status = `Status must be one of: ${COMPLAINT_STATUSES.join(', ')}.`
    } else {
      const check = validateEnumField(payload.status, 'Status', COMPLAINT_STATUSES, undefined)
      if (check.error) errors.status = check.error
      else updates.status = check.value
    }
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'assignedTechnician')) {
    const rawTechnician = payload.assignedTechnician
    if (
      rawTechnician === null ||
      rawTechnician === '' ||
      (typeof rawTechnician === 'string' && rawTechnician.trim() === '')
    ) {
      updates.assignedTechnician = null
    } else if (typeof rawTechnician !== 'string' || !isUuid(rawTechnician.trim())) {
      errors.assignedTechnician = 'Assigned technician must be a valid user ID.'
    } else {
      updates.assignedTechnician = rawTechnician.trim()
    }
  }

  return { errors, updates }
}

export function buildComplaintFilterQuery(query) {
  const errors = {}
  const filter = {}

  if (query.status !== undefined && query.status !== '') {
    const check = validateEnumField(query.status, 'Status', COMPLAINT_STATUSES, undefined)
    if (check.error) errors.status = check.error
    else filter.status = check.value
  }

  if (query.priority !== undefined && query.priority !== '') {
    const check = validateEnumField(query.priority, 'Priority', COMPLAINT_PRIORITIES, undefined)
    if (check.error) errors.priority = check.error
    else filter.priority = check.value
  }

  if (typeof query.category === 'string' && query.category.trim()) {
    filter.category = query.category.trim()
  }

  if (typeof query.search === 'string' && query.search.trim()) {
    filter.search = query.search.trim()
  }

  return { errors, filter }
}

/**
 * Validates a technician ID and ensures the target User exists with role = "technician".
 */
export async function resolveValidTechnician(rawTechnicianId, fieldName = 'assignedTechnician') {
  if (typeof rawTechnicianId !== 'string' || !isUuid(rawTechnicianId.trim())) {
    throw createHttpError(400, 'Validation failed.', {
      [fieldName]: 'Assigned technician must be a valid user ID.',
    })
  }

  const trimmedId = rawTechnicianId.trim()
  const technician = await findUserById(trimmedId)

  if (!technician) {
    throw createHttpError(404, 'Technician account not found.')
  }

  if (technician.role !== 'technician') {
    throw createHttpError(400, 'Validation failed.', {
      [fieldName]: 'Selected account does not have the technician role.',
    })
  }

  return technician
}

function getOwnerId(complaint) {
  return complaint.createdBy?._id || complaint.createdBy || null
}

async function recordAssignmentHistory(complaintId, technicianId, assignedBy, action) {
  await query(
    'INSERT INTO assignment_history (complaint_id, technician_id, assigned_by, action) VALUES ($1,$2,$3,$4)',
    [complaintId, technicianId || null, assignedBy || null, action]
  ).catch(() => {})
}

// Manager assign scope: complaint must be from the manager's department
// and the technician must belong to the manager's own team
// (users.manager_id). Admin is unrestricted. Returns an error or null.
async function managerAssignScopeError(req, complaint, technician) {
  if (req.user.role !== 'manager') return null
  const creatorDept = (complaint.createdBy?.department || '').trim().toLowerCase()
  const managerDept = (req.user.department || '').trim().toLowerCase()
  if (!managerDept || creatorDept !== managerDept) {
    return createHttpError(403, 'You can only assign duties for complaints in your own department.')
  }
  if (technician && technician.managerId !== req.user._id) {
    return createHttpError(403, 'You can only assign duties to technicians in your own team.')
  }
  return null
}

function getTechnicianId(complaint) {
  return (
    complaint.assignedTechnician?._id || complaint.assignedTechnician || null
  )
}

async function notifyTechnicianAssigned(complaint, technicianId) {
  const ownerId = getOwnerId(complaint)
  await createNotificationsSafe([
    {
      recipient: technicianId,
      type: 'complaint_assigned',
      title: 'New Task Assigned',
      message: `You have been assigned to complaint "${complaint.title}".`,
      relatedComplaint: complaint._id,
    },
    {
      recipient: ownerId,
      type: 'complaint_assigned',
      title: 'Technician Assigned',
      message: `A technician has been assigned to your complaint "${complaint.title}".`,
      relatedComplaint: complaint._id,
    },
  ])
}

async function notifyTechnicianRemoved(complaint, previousTechnicianId) {
  const ownerId = getOwnerId(complaint)
  const notifications = [
    {
      recipient: ownerId,
      type: 'status_updated',
      title: 'Technician Unassigned',
      message: `The technician assignment for your complaint "${complaint.title}" has been removed.`,
      relatedComplaint: complaint._id,
    },
  ]

  if (previousTechnicianId) {
    notifications.push({
      recipient: previousTechnicianId,
      type: 'complaint_assigned',
      title: 'Task Assignment Removed',
      message: `You have been unassigned from complaint "${complaint.title}".`,
      relatedComplaint: complaint._id,
    })
  }

  await createNotificationsSafe(notifications)
}

/**
 * POST /api/complaints
 * Creates a new complaint owned by the authenticated user (role: user).
 */
export async function createComplaint(req, res, next) {
  try {
    const { errors, sanitized } = validateCreateComplaintInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(
        createHttpError(
          400,
          `Please fix the following: ${Object.values(errors).join(' ')}`,
          errors
        )
      )
    }

    // Always bind createdBy to req.user._id and enforce initial status = "pending"
    const complaint = await createComplaintRecord({
      title: sanitized.title,
      description: sanitized.description,
      category: sanitized.category,
      location: sanitized.location,
      priority: sanitized.priority,
      createdBy: req.user._id,
      attachments: sanitized.attachments,
      reporterPhone: sanitized.phone,
    })

    await notifyAdminsSafe({
      type: 'complaint_submitted',
      title: 'New Complaint Submitted',
      message: `A new complaint "${complaint.title}" has been submitted.`,
      relatedComplaint: complaint._id,
    })

    return res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/complaints/my
 * Returns complaints belonging strictly to the authenticated user.
 */
export async function getMyComplaints(req, res, next) {
  try {
    const { errors, filter } = buildComplaintFilterQuery(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid filter parameters.', errors))
    }

    const complaints = await findComplaints({
      ...filter,
      createdBy: req.user._id,
    })

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/complaints
 * Returns all complaints for admin and manager oversight.
 */
export async function getAllComplaints(req, res, next) {
  try {
    const { errors, filter } = buildComplaintFilterQuery(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid filter parameters.', errors))
    }

    // Managers only ever see complaints from their own department
    // (the submitting user's department), enforced here in the backend
    // query — never by frontend filtering.
    const scopedFilter =
      req.user.role === 'manager'
        ? { ...filter, creatorDepartment: (req.user.department || '').trim() }
        : filter
    const complaints = await findComplaints(scopedFilter)

    return res.status(200).json({
      success: true,
      count: complaints.length,
      department: req.user.role === 'manager' ? req.user.department || '' : null,
      complaints,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/complaints/:id
 * Returns a single complaint only to authorized viewers:
 * - admin / manager: any complaint
 * - user: only complaints they created
 * - technician: only complaints assigned to them
 */
export async function getComplaintById(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const complaint = await findComplaintById(id)

    if (!complaint) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const userRole = typeof req.user.role === 'string' ? req.user.role.toLowerCase() : ''
    const currentUserId = req.user._id
    const creatorId = getOwnerId(complaint)
    const technicianId = getTechnicianId(complaint)

    const creatorDepartment =
      complaint.createdBy && typeof complaint.createdBy === 'object'
        ? (complaint.createdBy.department || '').trim().toLowerCase()
        : ''
    const managerDepartment = (req.user.department || '').trim().toLowerCase()
    const isAdminOrManager =
      userRole === 'admin' ||
      (userRole === 'manager' &&
        managerDepartment !== '' &&
        creatorDepartment === managerDepartment)
    const isOwnerUser = userRole === 'user' && creatorId === currentUserId
    const isAssignedTechnician =
      userRole === 'technician' && Boolean(technicianId) && technicianId === currentUserId

    if (!isAdminOrManager && !isOwnerUser && !isAssignedTechnician) {
      return next(
        createHttpError(403, 'Access denied. You are not authorized to view this complaint.')
      )
    }

    return res.status(200).json({
      success: true,
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/complaints/:id
 * Updates validated complaint fields (admin only). Never allows changing createdBy.
 */
export async function updateComplaint(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const { errors, updates } = validateUpdateComplaintInput(req.body)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    if (Object.keys(updates).length === 0) {
      return next(createHttpError(400, 'Please provide at least one valid field to update.'))
    }

    if (updates.assignedTechnician) {
      await resolveValidTechnician(updates.assignedTechnician, 'assignedTechnician')
    }

    const existing = await findComplaintById(id)
    if (!existing) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const previousStatus = existing.status
    const previousTechnicianId = getTechnicianId(existing)

    // Auto status transitions when (un)assigning without an explicit status.
    const finalUpdates = { ...updates }
    if (
      updates.assignedTechnician &&
      !updates.status &&
      (existing.status === 'pending' || existing.status === 'approved')
    ) {
      finalUpdates.status = 'assigned'
    } else if (
      updates.assignedTechnician === null &&
      !updates.status &&
      (existing.status === 'assigned' || existing.status === 'in-progress')
    ) {
      finalUpdates.status = 'approved'
    }

    const complaint = await updateComplaintById(id, finalUpdates)

    if (
      updates.assignedTechnician &&
      updates.assignedTechnician !== previousTechnicianId
    ) {
      await notifyTechnicianAssigned(complaint, updates.assignedTechnician)
    } else if (updates.assignedTechnician === null && previousTechnicianId) {
      await notifyTechnicianRemoved(complaint, previousTechnicianId)
    } else if (
      updates.status &&
      updates.status !== previousStatus &&
      (updates.status === 'resolved' || updates.status === 'rejected')
    ) {
      const ownerId = getOwnerId(complaint)
      await createNotificationsSafe([
        {
          recipient: ownerId,
          type: 'status_updated',
          title: updates.status === 'resolved' ? 'Complaint Resolved' : 'Complaint Rejected',
          message: `Your complaint "${complaint.title}" has been marked as ${updates.status}.`,
          relatedComplaint: complaint._id,
        },
      ])
    }

    return res.status(200).json({
      success: true,
      message: 'Complaint updated successfully.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * DELETE /api/complaints/:id
 * Deletes a complaint by ID (admin only).
 */
export async function deleteComplaint(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const deletedComplaint = await deleteComplaintById(id)
    if (!deletedComplaint) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    return res.status(200).json({
      success: true,
      message: 'Complaint deleted successfully.',
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/complaints/:id/reopen
 * Reopens a resolved or rejected complaint (owner only). The complaint
 * goes back to `pending` with no technician assigned so an admin can
 * dispatch it again. Admins are notified.
 */
export async function reopenComplaint(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const reason = typeof payload.reason === 'string' ? payload.reason.trim() : ''

    const existing = await findComplaintById(id)
    if (!existing) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const ownerId = getOwnerId(existing)
    if (!ownerId || ownerId.toString() !== req.user._id.toString()) {
      return next(createHttpError(403, 'You can only reopen your own complaints.'))
    }

    if (existing.status !== 'resolved' && existing.status !== 'rejected') {
      return next(
        createHttpError(
          400,
          `Only resolved or rejected complaints can be reopened (current status: ${existing.status}).`
        )
      )
    }

    const complaint = await updateComplaintById(id, {
      status: 'pending',
      assignedTechnician: null,
    })

    await notifyAdminsSafe({
      type: 'status_updated',
      title: 'Complaint Reopened',
      message: `${req.user.fullName || 'A student'} reopened complaint "${complaint.title}"${reason ? `: ${reason}` : '.'}`.slice(0, 500),
      relatedComplaint: complaint._id,
    })

    return res.status(200).json({
      success: true,
      message: 'Complaint reopened successfully. It is pending review again.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/complaints/technicians
 * Lists available technician accounts for admin assignment.
 */
export async function getAvailableTechnicians(req, res, next) {
  try {
    const all = await findTechnicians()
    const technicians =
      req.user.role === 'manager'
        ? all.filter((t) => t.managerId === req.user._id)
        : all

    return res.status(200).json({
      success: true,
      count: technicians.length,
      technicians,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/complaints/:id/assign
 * Assigns, changes, or removes (when null/empty) a technician on a complaint (admin only).
 */
export async function assignTechnicianToComplaint(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const hasTechnicianId = Object.prototype.hasOwnProperty.call(payload, 'technicianId')
    const hasAssignedTechnician = Object.prototype.hasOwnProperty.call(
      payload,
      'assignedTechnician'
    )

    if (!hasTechnicianId && !hasAssignedTechnician) {
      return next(
        createHttpError(400, 'Validation failed.', {
          technicianId: 'Technician ID is required (or provide null to unassign).',
        })
      )
    }

    const fieldName = hasTechnicianId ? 'technicianId' : 'assignedTechnician'
    const rawTechnicianId = hasTechnicianId ? payload.technicianId : payload.assignedTechnician

    const isUnassignRequest =
      rawTechnicianId === null ||
      rawTechnicianId === '' ||
      (typeof rawTechnicianId === 'string' && rawTechnicianId.trim() === '')

    let technician = null
    if (!isUnassignRequest) {
      technician = await resolveValidTechnician(rawTechnicianId, fieldName)
    }

    const existing = await findComplaintById(id)
    if (!existing) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const previousTechnicianId = getTechnicianId(existing)
    const scopeError = await managerAssignScopeError(
      req,
      existing,
      technician ||
        (previousTechnicianId ? await findUserById(previousTechnicianId) : null)
    )
    if (scopeError) return next(scopeError)

    let finalUpdates
    if (isUnassignRequest) {
      finalUpdates = { assignedTechnician: null }
      if (existing.status === 'assigned' || existing.status === 'in-progress') {
        finalUpdates.status = 'approved'
      }
    } else {
      if (existing.status === 'resolved' || existing.status === 'rejected') {
        return next(
          createHttpError(
            400,
            `Cannot assign a technician to a ${existing.status} complaint.`
          )
        )
      }
      finalUpdates = { assignedTechnician: technician._id, status: 'assigned' }
    }

    const complaint = await updateComplaintById(id, finalUpdates)

    await recordAssignmentHistory(
      complaint._id,
      isUnassignRequest ? previousTechnicianId : technician._id,
      req.user._id,
      isUnassignRequest
        ? 'unassigned'
        : previousTechnicianId && previousTechnicianId !== technician._id
          ? 'reassigned'
          : 'assigned'
    )
    if (isUnassignRequest) {
      await notifyTechnicianRemoved(complaint, previousTechnicianId)
    } else {
      await notifyTechnicianAssigned(complaint, technician._id)
    }

    return res.status(200).json({
      success: true,
      message: isUnassignRequest
        ? 'Technician assignment removed successfully.'
        : 'Technician assigned successfully.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * DELETE /api/complaints/:id/assign
 * Removes an assigned technician from a complaint (admin only).
 */
export async function removeTechnicianAssignment(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }

    const existing = await findComplaintById(id)
    if (!existing) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const previousTechnicianId = getTechnicianId(existing)
    const scopeError = await managerAssignScopeError(
      req,
      existing,
      previousTechnicianId ? await findUserById(previousTechnicianId) : null
    )
    if (scopeError) return next(scopeError)

    const finalUpdates = { assignedTechnician: null }
    if (existing.status === 'assigned' || existing.status === 'in-progress') {
      finalUpdates.status = 'approved'
    }

    const complaint = await updateComplaintById(id, finalUpdates)
    await recordAssignmentHistory(complaint._id, previousTechnicianId, req.user._id, 'unassigned')
    await notifyTechnicianRemoved(complaint, previousTechnicianId)

    return res.status(200).json({
      success: true,
      message: 'Technician assignment removed successfully.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * POST /api/complaints/:id/remarks
 * Appends an admin remark to a complaint (admin only). The remark is
 * stored on the complaint and shown to the student on Complaint Details.
 */
export async function addAdminRemark(req, res, next) {
  try {
    const { id } = req.params
    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid complaint ID.'))
    }
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (text.length < 3 || text.length > 1000) {
      return next(
        createHttpError(400, 'Validation failed.', {
          text: 'Remark must be between 3 and 1000 characters.',
        })
      )
    }
    const remark = {
      id: randomUUID(),
      author: req.user.fullName || 'Admin',
      authorId: req.user._id,
      text,
      createdAt: new Date().toISOString(),
    }
    const complaint = await appendAdminRemark(id, remark)
    if (!complaint) {
      return next(createHttpError(404, 'Complaint not found.'))
    }
    return res.status(201).json({
      success: true,
      message: 'Admin remark saved successfully.',
      remark,
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

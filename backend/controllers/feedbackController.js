import { findComplaintById } from '../models/Complaint.js'
import {
  createFeedback as createFeedbackRecord,
  findFeedback,
  findFeedbackByComplaintAndUser,
  findFeedbackById,
  updateFeedbackReview,
} from '../models/Feedback.js'
import { isUuid } from '../models/helpers.js'
import { createHttpError } from '../middleware/errorHandler.js'

const POPULATE_COMPLAINT_FIELDS = 'title category location priority status createdAt'
const ALLOWED_FEEDBACK_CREATE_FIELDS = new Set([
  'complaint',
  'complaintId',
  'rating',
  'comments',
  // 'suggestion' was sent by the frontend but rejected by the old controller —
  // it is now a real column (see feedback.suggestion) so feedback no longer 400s.
  'suggestion',
])

function validateCreateFeedbackInput(body) {
  const errors = {}
  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const disallowedFields = Object.keys(payload).filter(
    (key) => !ALLOWED_FEEDBACK_CREATE_FIELDS.has(key)
  )
  if (disallowedFields.length > 0) {
    return {
      disallowedError: `Protected or unsupported field(s) in request body: ${disallowedFields.join(', ')}.`,
    }
  }

  const rawComplaintId =
    payload.complaint !== undefined ? payload.complaint : payload.complaintId
  let normalizedComplaintId = ''

  if (rawComplaintId === undefined || rawComplaintId === null) {
    errors.complaint = 'Complaint ID is required.'
  } else if (typeof rawComplaintId !== 'string' || !rawComplaintId.trim()) {
    errors.complaint = 'Complaint ID must be a valid string.'
  } else if (!isUuid(rawComplaintId.trim())) {
    errors.complaint = 'Invalid complaint ID.'
  } else {
    normalizedComplaintId = rawComplaintId.trim()
  }

  let validatedRating
  if (payload.rating === undefined || payload.rating === null) {
    errors.rating = 'Rating is required.'
  } else if (
    typeof payload.rating !== 'number' ||
    !Number.isInteger(payload.rating) ||
    payload.rating < 1 ||
    payload.rating > 5
  ) {
    errors.rating = 'Rating must be an integer from 1 to 5.'
  } else {
    validatedRating = payload.rating
  }

  let normalizedComments = ''
  if (payload.comments !== undefined && payload.comments !== null) {
    if (typeof payload.comments !== 'string') {
      errors.comments = 'Comments must be a valid string.'
    } else {
      const trimmedComments = payload.comments.trim()
      if (trimmedComments.length > 1000) {
        errors.comments = 'Comments cannot exceed 1000 characters.'
      } else {
        normalizedComments = trimmedComments
      }
    }
  }

  let normalizedSuggestion = ''
  if (payload.suggestion !== undefined && payload.suggestion !== null) {
    if (typeof payload.suggestion !== 'string') {
      errors.suggestion = 'Suggestion must be a valid string.'
    } else {
      const trimmedSuggestion = payload.suggestion.trim()
      if (trimmedSuggestion.length > 1000) {
        errors.suggestion = 'Suggestion cannot exceed 1000 characters.'
      } else {
        normalizedSuggestion = trimmedSuggestion
      }
    }
  }

  return {
    errors,
    sanitized: {
      complaintId: normalizedComplaintId,
      rating: validatedRating,
      comments: normalizedComments,
      suggestion: normalizedSuggestion,
    },
  }
}

function parseFeedbackQueryOptions(query, { allowComplaintFilter = false } = {}) {
  const errors = {}
  const filter = {}

  if (query.rating !== undefined && query.rating !== '') {
    if (typeof query.rating !== 'string' || !/^[1-5]$/.test(query.rating.trim())) {
      errors.rating = 'Rating filter must be an integer from 1 to 5.'
    } else {
      filter.rating = Number(query.rating.trim())
    }
  }

  if (allowComplaintFilter && query.complaint !== undefined && query.complaint !== '') {
    if (
      typeof query.complaint !== 'string' ||
      !isUuid(query.complaint.trim())
    ) {
      errors.complaint = 'Invalid complaint ID filter.'
    } else {
      filter.complaintId = query.complaint.trim()
    }
  }

  let page = 1
  if (query.page !== undefined && query.page !== '') {
    const parsedPage = Number(query.page)
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      errors.page = 'Page must be a positive integer.'
    } else {
      page = parsedPage
    }
  }

  let limit = 20
  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit)
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      errors.limit = 'Limit must be an integer between 1 and 100.'
    } else {
      limit = parsedLimit
    }
  }

  return { errors, filter, page, limit }
}

/**
 * POST /api/feedback
 * Submits rating & optional comments for a user's own resolved complaint.
 */
export async function createFeedback(req, res, next) {
  try {
    const { disallowedError, errors, sanitized } = validateCreateFeedbackInput(req.body)

    if (disallowedError) {
      return next(createHttpError(400, disallowedError))
    }

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }

    const complaint = await findComplaintById(sanitized.complaintId)
    if (!complaint) {
      return next(createHttpError(404, 'Complaint not found.'))
    }

    const creatorId =
      complaint.createdBy?._id || complaint.createdBy || null

    if (!creatorId || creatorId !== req.user._id) {
      return next(
        createHttpError(
          403,
          'Access denied. You can only submit feedback for your own complaints.'
        )
      )
    }

    if (complaint.status !== 'resolved') {
      return next(
        createHttpError(400, 'Feedback can only be submitted for resolved complaints.')
      )
    }

    const existingFeedback = await findFeedbackByComplaintAndUser(
      complaint._id,
      req.user._id
    )

    if (existingFeedback) {
      const message = 'Feedback has already been submitted for this complaint.'
      return next(createHttpError(409, message, { complaint: message }))
    }

    const feedback = await createFeedbackRecord({
      complaintId: complaint._id,
      userId: req.user._id,
      rating: sanitized.rating,
      comments: sanitized.comments,
      suggestion: sanitized.suggestion,
    })

    return res.status(201).json({
      success: true,
      message: 'Feedback submitted successfully.',
      feedback,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/feedback/my
 * Lists feedback submitted strictly by the authenticated user.
 */
export async function getMyFeedback(req, res, next) {
  try {
    const { errors, filter, page, limit } = parseFeedbackQueryOptions(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid query parameters.', errors))
    }

    const { feedback: feedbackList, total } = await findFeedback(
      { ...filter, userId: req.user._id },
      page,
      limit
    )

    return res.status(200).json({
      success: true,
      count: feedbackList.length,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      feedback: feedbackList,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/feedback
 * Lists all feedback with pagination and safe populated metadata (admin & manager).
 */
export async function getAllFeedback(req, res, next) {
  try {
    const { errors, filter, page, limit } = parseFeedbackQueryOptions(req.query, {
      allowComplaintFilter: true,
    })

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid query parameters.', errors))
    }

    const { feedback: feedbackList, total } = await findFeedback(filter, page, limit)

    return res.status(200).json({
      success: true,
      count: feedbackList.length,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      feedback: feedbackList,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/feedback/:id
 * Returns single feedback details to admin/manager or the feedback owner (prevents IDOR).
 */
export async function getFeedbackById(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid feedback ID.'))
    }

    const feedback = await findFeedbackById(id)

    if (!feedback) {
      return next(createHttpError(404, 'Feedback not found.'))
    }

    const userRole = typeof req.user.role === 'string' ? req.user.role.toLowerCase() : ''
    const ownerId = feedback.user?._id || feedback.user || null

    const isAdminOrManager = userRole === 'admin' || userRole === 'manager'
    const isOwnerUser = userRole === 'user' && ownerId === req.user._id

    if (!isAdminOrManager && !isOwnerUser) {
      return next(
        createHttpError(403, 'Access denied. You are not authorized to view this feedback.')
      )
    }

    return res.status(200).json({
      success: true,
      feedback,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/feedback/:id/review
 * Saves the admin's internal note and/or reviewed flag (admin only).
 */
export async function reviewFeedback(req, res, next) {
  try {
    const { id } = req.params
    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid feedback ID.'))
    }
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const errors = {}
    const updates = {}

    for (const key of Object.keys(payload)) {
      if (key !== 'adminNote' && key !== 'reviewed') {
        errors[key] = `Protected or unsupported field: ${key}.`
      }
    }
    if (payload.adminNote !== undefined) {
      if (typeof payload.adminNote !== 'string') {
        errors.adminNote = 'Admin note must be a valid string.'
      } else if (payload.adminNote.trim().length > 1000) {
        errors.adminNote = 'Admin note cannot exceed 1000 characters.'
      } else {
        updates.adminNote = payload.adminNote.trim()
      }
    }
    if (payload.reviewed !== undefined) {
      if (typeof payload.reviewed !== 'boolean') {
        errors.reviewed = 'Reviewed must be true or false.'
      } else {
        updates.reviewed = payload.reviewed
      }
    }
    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Validation failed.', errors))
    }
    if (Object.keys(updates).length === 0) {
      return next(
        createHttpError(400, 'Validation failed.', {
          adminNote: 'Provide an admin note and/or the reviewed flag.',
        })
      )
    }

    const feedback = await updateFeedbackReview(id, updates)
    if (!feedback) {
      return next(createHttpError(404, 'Feedback not found.'))
    }
    return res.status(200).json({
      success: true,
      message: 'Feedback review saved successfully.',
      feedback,
    })
  } catch (error) {
    return next(error)
  }
}

// Kept for reference: the old code populated these fields via Mongoose.
// The Postgres mappers in models/Feedback.js now return the same shape.
export { POPULATE_COMPLAINT_FIELDS }

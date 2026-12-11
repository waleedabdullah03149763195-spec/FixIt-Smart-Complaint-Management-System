import {
  deleteNotificationById,
  findNotificationById,
  findNotificationRawById,
  findNotificationsByRecipient,
  insertNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../models/Notification.js'
import { findUsersByRole } from '../models/User.js'
import { isUuid } from '../models/helpers.js'
import { createHttpError } from '../middleware/errorHandler.js'

const POPULATE_RELATED_COMPLAINT_FIELDS = 'title category location priority status'
const DISALLOWED_NOTIFICATION_BODY_FIELDS = new Set([
  'recipient',
  'user',
  'createdBy',
  'role',
  '_id',
  'type',
  'title',
  'message',
  'relatedComplaint',
])

function parseNotificationQuery(query) {
  const errors = {}
  const filter = {}

  if (query.isRead !== undefined && query.isRead !== '') {
    if (query.isRead === 'true') {
      filter.isRead = true
    } else if (query.isRead === 'false') {
      filter.isRead = false
    } else {
      errors.isRead = 'isRead filter must be "true" or "false".'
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

function rejectDisallowedBodyFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null
  }
  const disallowed = Object.keys(body).filter((key) =>
    DISALLOWED_NOTIFICATION_BODY_FIELDS.has(key)
  )
  return disallowed.length > 0
    ? `Protected field(s) cannot be modified: ${disallowed.join(', ')}.`
    : null
}

/**
 * Failure-safe helper to create one notification per unique recipient.
 * Never throws back to workflow callers so main operations remain unaffected.
 */
export async function createNotificationsSafe(entries) {
  try {
    const seenKeys = new Set()
    const docs = []

    for (const entry of entries || []) {
      const recipientId =
        entry?.recipient?._id?.toString() || entry?.recipient?.toString() || null
      if (!recipientId || !isUuid(recipientId)) {
        continue
      }

      const relatedId =
        entry?.relatedComplaint?._id?.toString() ||
        entry?.relatedComplaint?.toString() ||
        null
      const dedupeKey = `${recipientId}:${entry.type}:${relatedId || ''}:${entry.title}`

      if (seenKeys.has(dedupeKey)) {
        continue
      }
      seenKeys.add(dedupeKey)

      docs.push({
        recipient: recipientId,
        type: entry.type,
        title: entry.title,
        message: entry.message,
        relatedComplaint:
          relatedId && isUuid(relatedId) ? relatedId : null,
        isRead: false,
      })
    }

    if (docs.length === 0) {
      return []
    }

    return await insertNotifications(docs)
  } catch (error) {
    console.error(
      `[FixIt Notification] Failed to create notification(s): ${error?.message || 'Unknown error'}`
    )
    return []
  }
}

/**
 * Failure-safe helper to notify all admin accounts.
 */
export async function notifyAdminsSafe({ type, title, message, relatedComplaint }) {
  try {
    const admins = await findUsersByRole('admin', 'id-only')
    if (!Array.isArray(admins) || admins.length === 0) {
      return []
    }

    return await createNotificationsSafe(
      admins.map((admin) => ({
        recipient: admin._id,
        type,
        title,
        message,
        relatedComplaint,
      }))
    )
  } catch (error) {
    console.error(
      `[FixIt Notification] Failed to notify admins: ${error?.message || 'Unknown error'}`
    )
    return []
  }
}

/**
 * GET /api/notifications/my
 * Returns paginated notifications belonging strictly to req.user._id, newest first.
 */
export async function getMyNotifications(req, res, next) {
  try {
    const { errors, filter, page, limit } = parseNotificationQuery(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid query parameters.', errors))
    }

    const { notifications, total, unreadCount } =
      await findNotificationsByRecipient(req.user._id, filter, page, limit)

    return res.status(200).json({
      success: true,
      count: notifications.length,
      total,
      unreadCount,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      notifications,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/notifications/:id/read
 * Marks a single notification as read (recipient only).
 */
export async function markNotificationAsRead(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid notification ID.'))
    }

    const disallowedError = rejectDisallowedBodyFields(req.body)
    if (disallowedError) {
      return next(createHttpError(400, disallowedError))
    }

    const notification = await findNotificationRawById(id)
    if (!notification) {
      return next(createHttpError(404, 'Notification not found.'))
    }

    const recipientId = notification.recipient_id || null
    if (!recipientId || recipientId !== req.user._id) {
      return next(
        createHttpError(403, 'Access denied. You can only manage your own notifications.')
      )
    }

    if (!notification.is_read) {
      await markNotificationRead(id)
    }

    const updated = await findNotificationById(id)

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read.',
      notification: updated,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/notifications/read-all
 * Marks all unread notifications for req.user._id as read.
 */
export async function markAllNotificationsAsRead(req, res, next) {
  try {
    const disallowedError = rejectDisallowedBodyFields(req.body)
    if (disallowedError) {
      return next(createHttpError(400, disallowedError))
    }

    const modifiedCount = await markAllNotificationsRead(req.user._id)

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read.',
      modifiedCount,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * DELETE /api/notifications/:id
 * Deletes a single notification belonging strictly to req.user._id.
 */
export async function deleteNotification(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid notification ID.'))
    }

    const notification = await findNotificationRawById(id)
    if (!notification) {
      return next(createHttpError(404, 'Notification not found.'))
    }

    const recipientId = notification.recipient_id || null
    if (!recipientId || recipientId !== req.user._id) {
      return next(
        createHttpError(403, 'Access denied. You can only delete your own notifications.')
      )
    }

    await deleteNotificationById(id, req.user._id)

    return res.status(200).json({
      success: true,
      message: 'Notification deleted successfully.',
    })
  } catch (error) {
    return next(error)
  }
}

export { POPULATE_RELATED_COMPLAINT_FIELDS }

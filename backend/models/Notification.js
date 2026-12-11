import { query } from '../config/db.js'
import { toIso } from './helpers.js'

export const NOTIFICATION_TYPES = [
  'complaint_submitted',
  'complaint_assigned',
  'status_updated',
  'feedback_received',
]

const RELATED_COLUMNS = `
  rc.id AS rc_id, rc.title AS rc_title, rc.category AS rc_category,
  rc.location AS rc_location, rc.priority AS rc_priority, rc.status AS rc_status`

/** Convert a joined notification row to the JSON shape the frontend expects. */
export function toNotificationJSON(row) {
  if (!row) return null
  return {
    _id: row.id,
    id: row.id,
    recipient: row.recipient_id,
    type: row.type,
    title: row.title,
    message: row.message,
    relatedComplaint: row.rc_id
      ? {
          _id: row.rc_id,
          id: row.rc_id,
          title: row.rc_title,
          category: row.rc_category,
          location: row.rc_location,
          priority: row.rc_priority,
          status: row.rc_status,
        }
      : row.related_complaint_id,
    isRead: row.is_read,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const NOTIFICATION_SELECT = `
  SELECT n.*, ${RELATED_COLUMNS}
    FROM notifications n
    LEFT JOIN complaints rc ON rc.id = n.related_complaint_id`

/** Insert many notifications at once. Returns the inserted rows. */
export async function insertNotifications(entries) {
  if (!entries || entries.length === 0) return []
  const values = []
  const params = []
  entries.forEach((entry, index) => {
    const base = index * 6
    values.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6})`
    )
    params.push(
      entry.recipient,
      entry.type,
      entry.title,
      entry.message,
      entry.relatedComplaint || null,
      false
    )
  })
  const result = await query(
    `INSERT INTO notifications
       (recipient_id, type, title, message, related_complaint_id, is_read)
     VALUES ${values.join(', ')}
     RETURNING id`,
    params
  )
  return result.rows
}

export async function findNotificationById(id) {
  const result = await query(`${NOTIFICATION_SELECT} WHERE n.id = $1`, [id])
  return toNotificationJSON(result.rows[0])
}

/** Raw row (with recipient_id) — used by controllers for ownership checks. */
export async function findNotificationRawById(id) {
  const result = await query('SELECT * FROM notifications WHERE id = $1', [id])
  return result.rows[0] || null
}

/** Paginated list for one recipient. `filter` may contain isRead. */
export async function findNotificationsByRecipient(recipientId, filter = {}, page = 1, limit = 20) {
  const conditions = ['n.recipient_id = $1']
  const params = [recipientId]
  let i = 2
  if (filter.isRead !== undefined) {
    conditions.push(`n.is_read = $${i}`)
    params.push(filter.isRead)
    i += 1
  }
  const where = `WHERE ${conditions.join(' AND ')}`
  const offset = (page - 1) * limit

  const [listResult, countResult, unreadResult] = await Promise.all([
    query(
      `${NOTIFICATION_SELECT} ${where} ORDER BY n.created_at DESC LIMIT $${i} OFFSET $${i + 1}`,
      [...params, limit, offset]
    ),
    query(
      `SELECT COUNT(*)::int AS total FROM notifications n ${where}`,
      params
    ),
    query(
      'SELECT COUNT(*)::int AS total FROM notifications WHERE recipient_id = $1 AND is_read = FALSE',
      [recipientId]
    ),
  ])
  return {
    notifications: listResult.rows.map(toNotificationJSON),
    total: countResult.rows[0]?.total || 0,
    unreadCount: unreadResult.rows[0]?.total || 0,
  }
}

export async function markNotificationRead(id) {
  const result = await query(
    'UPDATE notifications SET is_read = TRUE WHERE id = $1 RETURNING id',
    [id]
  )
  return result.rows[0] || null
}

export async function markAllNotificationsRead(recipientId) {
  const result = await query(
    'UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1 AND is_read = FALSE',
    [recipientId]
  )
  return result.rowCount || 0
}

export async function deleteNotificationById(id, recipientId) {
  const result = await query(
    'DELETE FROM notifications WHERE id = $1 AND recipient_id = $2 RETURNING id',
    [id, recipientId]
  )
  return result.rows[0] || null
}

export default {
  NOTIFICATION_TYPES,
  toNotificationJSON,
  insertNotifications,
  findNotificationById,
  findNotificationRawById,
  findNotificationsByRecipient,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotificationById,
}

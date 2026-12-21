import { query } from '../config/db.js'
import { toIso } from './helpers.js'

const COMPLAINT_COLUMNS = `
  fc.id AS fc_id, fc.title AS fc_title, fc.category AS fc_category,
  fc.location AS fc_location, fc.priority AS fc_priority, fc.status AS fc_status,
  fc.created_at AS fc_created_at`
const USER_COLUMNS = `
  fu.id AS fu_id, fu.full_name AS fu_full_name, fu.email AS fu_email,
  fu.role AS fu_role, fu.department AS fu_department,
  fu.student_staff_id AS fu_student_staff_id`

/** Convert a joined feedback row to the JSON shape the frontend expects. */
export function toFeedbackJSON(row) {
  if (!row) return null
  return {
    _id: row.id,
    id: row.id,
    complaint: row.fc_id
      ? {
          _id: row.fc_id,
          id: row.fc_id,
          title: row.fc_title,
          category: row.fc_category,
          location: row.fc_location,
          priority: row.fc_priority,
          status: row.fc_status,
          createdAt: toIso(row.fc_created_at),
        }
      : row.complaint_id,
    user: row.fu_id
      ? {
          _id: row.fu_id,
          id: row.fu_id,
          fullName: row.fu_full_name,
          email: row.fu_email,
          role: row.fu_role,
          department: row.fu_department ?? '',
          studentStaffId: row.fu_student_staff_id ?? null,
        }
      : row.user_id,
    rating: row.rating,
    comments: row.comments ?? '',
    suggestion: row.suggestion ?? '',
    adminNote: row.admin_note ?? '',
    reviewed: Boolean(row.reviewed),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const FEEDBACK_SELECT = `
  SELECT f.*, ${COMPLAINT_COLUMNS}, ${USER_COLUMNS}
    FROM feedback f
    LEFT JOIN complaints fc ON fc.id = f.complaint_id
    LEFT JOIN users fu ON fu.id = f.user_id`

export async function createFeedback({ complaintId, userId, rating, comments = '', suggestion = '' }) {
  const result = await query(
    `INSERT INTO feedback (complaint_id, user_id, rating, comments, suggestion)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [complaintId, userId, rating, comments, suggestion]
  )
  return findFeedbackById(result.rows[0].id)
}

export async function findFeedbackById(id) {
  const result = await query(`${FEEDBACK_SELECT} WHERE f.id = $1`, [id])
  return toFeedbackJSON(result.rows[0])
}

export async function findFeedbackByComplaintAndUser(complaintId, userId) {
  const result = await query(
    'SELECT id FROM feedback WHERE complaint_id = $1 AND user_id = $2',
    [complaintId, userId]
  )
  return result.rows[0] || null
}

/** Paginated list. `filter` may contain rating and/or complaintId. */
export async function findFeedback(filter = {}, page = 1, limit = 20) {
  const conditions = []
  const params = []
  let i = 1
  if (filter.rating !== undefined) {
    conditions.push(`f.rating = $${i}`)
    params.push(filter.rating)
    i += 1
  }
  if (filter.complaintId) {
    conditions.push(`f.complaint_id = $${i}`)
    params.push(filter.complaintId)
    i += 1
  }
  if (filter.userId) {
    conditions.push(`f.user_id = $${i}`)
    params.push(filter.userId)
    i += 1
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const offset = (page - 1) * limit

  const [listResult, countResult] = await Promise.all([
    query(
      `${FEEDBACK_SELECT} ${where} ORDER BY f.created_at DESC LIMIT $${i} OFFSET $${i + 1}`,
      [...params, limit, offset]
    ),
    query(
      `SELECT COUNT(*)::int AS total FROM feedback f ${where}`,
      params
    ),
  ])
  return {
    feedback: listResult.rows.map(toFeedbackJSON),
    total: countResult.rows[0]?.total || 0,
  }
}

/** Save the admin review (note and/or reviewed flag); null if not found. */
export async function updateFeedbackReview(id, { adminNote, reviewed } = {}) {
  const sets = []
  const params = []
  let i = 1
  if (adminNote !== undefined) {
    sets.push(`admin_note = $${i}`)
    params.push(adminNote)
    i += 1
  }
  if (reviewed !== undefined) {
    sets.push(`reviewed = $${i}`)
    params.push(reviewed)
    i += 1
  }
  if (sets.length === 0) return findFeedbackById(id)
  params.push(id)
  const result = await query(
    `UPDATE feedback SET ${sets.join(', ')} WHERE id = $${i} RETURNING id`,
    params
  )
  if (!result.rows[0]) return null
  return findFeedbackById(id)
}

export default {
  toFeedbackJSON,
  createFeedback,
  findFeedbackById,
  findFeedbackByComplaintAndUser,
  findFeedback,
  updateFeedbackReview,
}

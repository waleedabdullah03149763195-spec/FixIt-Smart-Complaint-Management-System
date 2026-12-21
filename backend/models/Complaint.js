import { query } from '../config/db.js'
import { toIso } from './helpers.js'
import { toSafeUser } from './User.js'

export const COMPLAINT_PRIORITIES = ['low', 'medium', 'high', 'urgent']
export const COMPLAINT_STATUSES = [
  'pending',
  'approved',
  'assigned',
  'in-progress',
  'resolved',
  'rejected',
]

// Columns of the joined creator / technician, prefixed in SQL (c_ / t_).
const CREATOR_COLUMNS = `
  cu.id AS c_id, cu.full_name AS c_full_name, cu.email AS c_email,
  cu.role AS c_role, cu.department AS c_department,
  cu.student_staff_id AS c_student_staff_id, cu.phone AS c_phone`
const TECHNICIAN_COLUMNS = `
  tu.id AS t_id, tu.full_name AS t_full_name, tu.email AS t_email,
  tu.role AS t_role, tu.department AS t_department`

function userFromPrefixed(row, prefix) {
  const id = row[`${prefix}_id`]
  if (!id) return null
  return {
    _id: id,
    id,
    fullName: row[`${prefix}_full_name`],
    email: row[`${prefix}_email`],
    role: row[`${prefix}_role`],
    department: row[`${prefix}_department`] ?? '',
    ...(prefix === 'c'
      ? { studentStaffId: row.c_student_staff_id ?? null, phone: row.c_phone ?? '' }
      : {}),
  }
}

/** Convert a joined complaints row to the JSON shape the frontend expects. */
export function toComplaintJSON(row) {
  if (!row) return null
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    location: row.location,
    priority: row.priority,
    status: row.status,
    createdBy: row.c_id ? userFromPrefixed(row, 'c') : row.created_by,
    assignedTechnician: row.t_id ? userFromPrefixed(row, 't') : null,
    reporterPhone: row.reporter_phone ?? '',
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    adminRemarks: Array.isArray(row.admin_remarks) ? row.admin_remarks : [],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const COMPLAINT_SELECT = `
  SELECT c.*, ${CREATOR_COLUMNS}, ${TECHNICIAN_COLUMNS}
    FROM complaints c
    LEFT JOIN users cu ON cu.id = c.created_by
    LEFT JOIN users tu ON tu.id = c.assigned_technician`

export async function createComplaint({
  title,
  description,
  category,
  location,
  priority = 'medium',
  createdBy,
  attachments = [],
  reporterPhone = null,
}) {
  const result = await query(
    `INSERT INTO complaints (title, description, category, location, priority, status, created_by, attachments, reporter_phone)
     VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7::jsonb, $8)
     RETURNING id`,
    [
      title,
      description,
      category,
      location,
      priority,
      createdBy,
      JSON.stringify(Array.isArray(attachments) ? attachments : []),
      reporterPhone,
    ]
  )
  return findComplaintById(result.rows[0].id)
}

/**
 * Find one complaint with creator + technician populated.
 * `filter` is a WHERE fragment built by the list helpers below.
 */
export async function findComplaintById(id) {
  const result = await query(`${COMPLAINT_SELECT} WHERE c.id = $1`, [id])
  return toComplaintJSON(result.rows[0])
}

/** Build WHERE clause + params from the shared filter object. */
function buildWhere(filter = {}, startIndex = 1) {
  const conditions = []
  const params = []
  let i = startIndex

  if (filter.status) {
    conditions.push(`c.status = $${i}`)
    params.push(filter.status)
    i += 1
  }
  if (filter.priority) {
    conditions.push(`c.priority = $${i}`)
    params.push(filter.priority)
    i += 1
  }
  if (filter.category) {
    conditions.push('LOWER(c.category) = LOWER($' + i + ')')
    params.push(filter.category)
    i += 1
  }
  if (filter.search) {
    conditions.push(
      `(c.title ILIKE $${i} OR c.location ILIKE $${i} OR c.category ILIKE $${i})`
    )
    params.push(`%${filter.search}%`)
    i += 1
  }
  if (filter.createdBy) {
    conditions.push(`c.created_by = $${i}`)
    params.push(filter.createdBy)
    i += 1
  }
  if (filter.creatorDepartment !== undefined) {
    // Manager department scope: a complaint belongs to the department of
    // the user who submitted it. Empty department matches nothing.
    conditions.push('LOWER(cu.department) = LOWER($' + i + ')')
    params.push(filter.creatorDepartment || '\u0000none')
    i += 1
  }
  if (filter.assignedTechnician) {
    conditions.push(`c.assigned_technician = $${i}`)
    params.push(filter.assignedTechnician)
    i += 1
  }
  return { conditions, params, nextIndex: i }
}

export async function findComplaints(filter = {}) {
  const { conditions, params } = buildWhere(filter)
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const result = await query(
    `${COMPLAINT_SELECT} ${where} ORDER BY c.created_at DESC`,
    params
  )
  return result.rows.map(toComplaintJSON)
}

export async function updateComplaintById(id, updates) {
  const allowed = [
    'title',
    'description',
    'category',
    'location',
    'priority',
    'status',
    'assignedTechnician',
  ]
  const sets = []
  const params = []
  let i = 1
  for (const key of allowed) {
    if (!(key in updates)) continue
    const column = key === 'assignedTechnician' ? 'assigned_technician' : key
    sets.push(`${column} = $${i}`)
    params.push(updates[key])
    i += 1
  }
  if (sets.length === 0) return findComplaintById(id)
  params.push(id)
  await query(`UPDATE complaints SET ${sets.join(', ')} WHERE id = $${i}`, params)
  return findComplaintById(id)
}

/** Append one admin remark atomically; returns the complaint or null. */
export async function appendAdminRemark(id, remark) {
  const result = await query(
    `UPDATE complaints
        SET admin_remarks = COALESCE(admin_remarks, '[]'::jsonb) || $2::jsonb
      WHERE id = $1
      RETURNING id`,
    [id, JSON.stringify([remark])]
  )
  if (!result.rows[0]) return null
  return findComplaintById(id)
}

export async function deleteComplaintById(id) {
  const result = await query(
    'DELETE FROM complaints WHERE id = $1 RETURNING id',
    [id]
  )
  return result.rows[0] || null
}

export async function findTechnicians() {
  const result = await query(
    `SELECT id, full_name, email, role, department, phone, staff_id, student_staff_id, manager_id, settings, created_at, updated_at
       FROM users WHERE role = 'technician' ORDER BY full_name ASC`
  )
  return result.rows.map(toSafeUser)
}

export default {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  toComplaintJSON,
  createComplaint,
  findComplaintById,
  findComplaints,
  updateComplaintById,
  appendAdminRemark,
  deleteComplaintById,
  findTechnicians,
}

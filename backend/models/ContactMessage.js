import { query } from '../config/db.js'
import { toIso } from './helpers.js'

export function toContactMessageJSON(row) {
  if (!row) return null
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    subject: row.subject,
    message: row.message,
    createdAt: toIso(row.created_at),
  }
}

export async function createContactMessage({ fullName, email, subject, message }) {
  const result = await query(
    `INSERT INTO contact_messages (full_name, email, subject, message)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [fullName, email, subject, message]
  )
  return toContactMessageJSON(result.rows[0])
}

/** Latest contact messages first (admin inbox). */
export async function findContactMessages(limit = 100) {
  const result = await query(
    'SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT $1',
    [limit]
  )
  return result.rows.map(toContactMessageJSON)
}

export default { toContactMessageJSON, createContactMessage, findContactMessages }

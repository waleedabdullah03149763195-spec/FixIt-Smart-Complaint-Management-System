import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { pool, query } from '../config/db.js'

// These tests need a real Postgres database. Point them at a throwaway
// database — never at production data:
//   TEST_DATABASE_URL=postgresql://fixit_user:secret@localhost:5432/fixit_test npm test
const hasDb = Boolean(
  process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
)

async function resetSchema() {
  await query(
    'DROP TABLE IF EXISTS notifications, feedback, complaints, contact_messages, system_settings, users CASCADE'
  )
  const schemaPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'db',
    'schema.sql'
  )
  await query(readFileSync(schemaPath, 'utf8'))
}

describe('Postgres schema', { skip: !hasDb }, () => {
  before(async () => {
    await resetSchema()
  })

  after(async () => {
    await pool.end()
  })

  it('creates all core tables', async () => {
    const result = await query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name`
    )
    const tables = result.rows.map((row) => row.table_name)
    assert.ok(tables.includes('users'))
    assert.ok(tables.includes('complaints'))
    assert.ok(tables.includes('feedback'))
    assert.ok(tables.includes('notifications'))
    assert.ok(tables.includes('system_settings'))
    assert.ok(tables.includes('contact_messages'))
  })

  it('enforces unique email and unique student/staff id', async () => {
    await query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ('One', 'dup@campus.edu', 'hashed-password-123')`
    )
    await assert.rejects(
      query(
        `INSERT INTO users (full_name, email, password_hash)
         VALUES ('Two', 'dup@campus.edu', 'hashed-password-123')`
      ),
      (error) => error.code === '23505'
    )
    await query(
      `UPDATE users SET student_staff_id = 'STU-100' WHERE email = 'dup@campus.edu'`
    )
    await assert.rejects(
      query(
        `INSERT INTO users (full_name, email, password_hash, student_staff_id)
         VALUES ('Three', 'other@campus.edu', 'hashed-password-123', 'STU-100')`
      ),
      (error) => error.code === '23505'
    )
  })

  it('enforces the rating check (1-5) and one feedback per user per complaint', async () => {
    const user = await query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ('Rater', 'rater@campus.edu', 'hashed-password-123') RETURNING id`
    )
    const complaint = await query(
      `INSERT INTO complaints (title, description, category, location, created_by)
       VALUES ('Leak', 'Water is leaking badly.', 'Plumbing', 'Lab 1', $1) RETURNING id`,
      [user.rows[0].id]
    )
    await assert.rejects(
      query(
        `INSERT INTO feedback (complaint_id, user_id, rating)
         VALUES ($1, $2, 6)`,
        [complaint.rows[0].id, user.rows[0].id]
      ),
      (error) => error.code === '23514'
    )
    await query(
      `INSERT INTO feedback (complaint_id, user_id, rating)
       VALUES ($1, $2, 5)`,
      [complaint.rows[0].id, user.rows[0].id]
    )
    await assert.rejects(
      query(
        `INSERT INTO feedback (complaint_id, user_id, rating)
         VALUES ($1, $2, 4)`,
        [complaint.rows[0].id, user.rows[0].id]
      ),
      (error) => error.code === '23505'
    )
  })

  it('enforces unique staff ids for technicians and managers', async () => {
    await query(
      `INSERT INTO users (full_name, email, password_hash, role, staff_id, is_verified, created_by_admin)
       VALUES ('Tech One', 'tech-one@campus.edu', 'hashed-password-123', 'technician', 'TECH-500', true, true)`
    )
    await assert.rejects(
      query(
        `INSERT INTO users (full_name, email, password_hash, role, staff_id)
         VALUES ('Tech Two', 'tech-two@campus.edu', 'hashed-password-123', 'technician', 'TECH-500')`
      ),
      (error) => error.code === '23505'
    )
    // A student with only a Student ID has a NULL staff_id, and NULLs do
    // not clash — two students may both have no Staff ID.
    await query(
      `INSERT INTO users (full_name, email, password_hash, role, student_staff_id)
       VALUES ('Student A', 'stud-a@campus.edu', 'hashed-password-123', 'user', 'STU-500')`
    )
    await query(
      `INSERT INTO users (full_name, email, password_hash, role, student_staff_id)
       VALUES ('Student B', 'stud-b@campus.edu', 'hashed-password-123', 'user', 'STU-501')`
    )
  })

  it('rejects a complaint whose creator does not exist (foreign key)', async () => {
    await assert.rejects(
      query(
        `INSERT INTO complaints (title, description, category, location, created_by)
         VALUES ('No owner', 'Description is long enough.', 'Other', 'Lab 9',
                 '11111111-1111-4111-8111-111111111111')`
      ),
      (error) => error.code === '23503'
    )
  })

  it('rejects an invalid complaint status enum value', async () => {
    const user = await query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ('Enum', 'enum@campus.edu', 'hashed-password-123') RETURNING id`
    )
    await assert.rejects(
      query(
        `INSERT INTO complaints (title, description, category, location, status, created_by)
         VALUES ('Bad status', 'Description is long enough.', 'Other', 'Lab 9', 'done', $1)`,
        [user.rows[0].id]
      ),
      (error) => error.code === '22P02'
    )
  })
})

import 'dotenv/config'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { pool, query, ensureMigrations } from '../config/db.js'

/**
 * FixIt DEMO seed — development/testing ONLY. PostgreSQL (not MongoDB).
 *
 * Safety guards (all must pass, otherwise the script refuses and exits 1):
 *   1. NODE_ENV must be exactly "development".
 *   2. Explicit confirmation: FIXIT_DEMO_SEED=confirm or the --confirm flag.
 *   3. The database host must look local — Supabase/Vercel/Neon/Render/
 *      Railway/AWS/production-looking hosts are refused outright.
 *
 * Demo accounts use plain name emails "<firstname>.<lastname>@gmail.com"
 * and password "<firstname>1234" (padded to 8 chars), the same convention
 * as admin-created staff. Because there is no demo marker in the email,
 * cleanup (--clean) targets the EXPLICIT demo email list below (plus the
 * legacy demo markers) and never touches real accounts. The script is idempotent: running it twice creates no
 * duplicates (users upsert by email, complaints/feedback/notifications
 * are matched before insert).
 *
 * Usage:
 *   NODE_ENV=development FIXIT_DEMO_SEED=confirm npm run seed:demo
 *   NODE_ENV=development npm run seed:demo -- --confirm
 *   NODE_ENV=development npm run seed:demo:clean -- --confirm
 *
 * Password per demo account: firstname + 1234 (padded to 8 chars).
 * Credentials are written to backend/demo-credentials.local.md (gitignored).
 */

const DEMO_EMAIL_DOMAIN = 'gmail.com'
// Legacy markers from earlier demo loads; cleanup removes those too.
const LEGACY_DEMO_PREFIX = 'fixit.demo.'
const LEGACY_DEMO_DOMAIN = 'demo.fixit.local'
const CLEAN = process.argv.includes('--clean')

function refuse(message) {
  console.error(`[FixIt Demo Seed] REFUSED: ${message}`)
  process.exit(1)
}

function assertDevEnvironment() {
  if (process.env.NODE_ENV !== 'development') {
    refuse(
      `NODE_ENV must be "development" (got "${process.env.NODE_ENV || '(unset)'}"). ` +
        'Demo data must never be seeded outside local development.'
    )
  }
  const confirmed =
    process.env.FIXIT_DEMO_SEED === 'confirm' || process.argv.includes('--confirm')
  if (!confirmed) {
    refuse(
      'explicit confirmation required: set FIXIT_DEMO_SEED=confirm or pass --confirm.'
    )
  }
  const url = process.env.DATABASE_URL || process.env.TEST_DATABASE_URL || ''
  const host = (() => {
    if (url) {
      try {
        return new URL(url).hostname
      } catch {
        return url
      }
    }
    return process.env.PGHOST || 'localhost'
  })()
  const productionLike =
    /(supabase|vercel|neon\.tech|render\.com|railway|amazonaws|azure|googleapis|prod)/i
  if (productionLike.test(host)) {
    refuse(
      `database host "${host}" looks like a production/cloud host. ` +
        'Point DATABASE_URL at a LOCAL PostgreSQL database instead.'
    )
  }
  const localLike = /^(localhost|127\.0\.0\.1|::1|host\.docker\.internal)$/i
  if (!localLike.test(host)) {
    refuse(
      `database host "${host}" is not a recognised local host ` +
        '(localhost / 127.0.0.1). Refusing to seed a remote database.'
    )
  }
}

// Departments are NOT a table in FixIt — they are derived from the
// users.department text column (managers/technicians/students carry a
// department value; admin renames propagate across accounts). These are
// the 4 demo department values used below.
const DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Civil Engineering',
  'Administration',
]

// [fullName, department, studentId]
const USERS = [
  ['Areeba Siddiqui', DEPARTMENTS[0], '240201'],
  ['Danish Iqbal', DEPARTMENTS[0], '240202'],
  ['Noor Fatima', DEPARTMENTS[0], '240203'],
  ['Shayan Ahmed', DEPARTMENTS[0], '240204'],
  ['Mahnoor Tariq', DEPARTMENTS[0], '240205'],
  ['Hamza Raza', DEPARTMENTS[1], '240206'],
  ['Iqra Aslam', DEPARTMENTS[1], '240207'],
  ['Usman Ghani', DEPARTMENTS[1], '240208'],
  ['Zainab Khalid', DEPARTMENTS[1], '240209'],
  ['Ali Nawaz', DEPARTMENTS[2], '240210'],
  ['Hira Munir', DEPARTMENTS[2], '240211'],
  ['Bilal Asif', DEPARTMENTS[2], '240212'],
  ['Fatima Zahra', DEPARTMENTS[2], '240213'],
  ['Omar Sheikh', DEPARTMENTS[3], '240214'],
  ['Sana Yousaf', DEPARTMENTS[3], '240215'],
]

// [fullName, department/specialization]
const TECHNICIANS = [
  ['Imran Shah', DEPARTMENTS[0]],
  ['Faisal Mehmood', DEPARTMENTS[0]],
  ['Kashif Anwar', DEPARTMENTS[1]],
  ['Adnan Rafiq', DEPARTMENTS[1]],
  ['Waqas Javed', DEPARTMENTS[2]],
  ['Rizwan Haider', DEPARTMENTS[2]],
  ['Tariq Mehmood', DEPARTMENTS[3]],
  ['Shahid Iqbal', DEPARTMENTS[3]],
]

const MANAGERS = [
  ['Kamran Yousaf', DEPARTMENTS[0]],
  ['Nadia Aslam', DEPARTMENTS[1]],
  ['Farhan Akhtar', DEPARTMENTS[3]],
]

// No demo admin: the real admin account is used as-is. Legacy demo-admin
// emails are only listed for cleanup of older demo loads.
const LEGACY_DEMO_ADMIN_EMAILS = [
  'demo.administrator@gmail.com',
  'fixit.demo.demo.administrator@gmail.com',
  'admin.demo.administrator@demo.fixit.local',
]

const emailFor = (fullName) =>
  `${fullName.toLowerCase().replace(/[^a-z]+/g, '.')}@${DEMO_EMAIL_DOMAIN}`

// Same convention as admin-created staff (src/utils/defaultPassword.js):
// firstname + 1234, padded with '5' to at least 8 characters.
const passwordFor = (fullName) => {
  const first = fullName.trim().toLowerCase().replace(/[^a-z]/g, ' ').split(/\s+/)[0] || ''
  let password = `${first}1234`
  while (password.length < 8) password += '5'
  return password
}

// Explicit demo email list — cleanup identification (emails carry no marker).
const DEMO_EMAILS = [...MANAGERS, ...TECHNICIANS, ...USERS].map(
  ([fullName]) => emailFor(fullName)
)

// Categories are free text in the schema (VARCHAR); these match the
// complaint categories the UI offers. Priority/status are enums:
// priority low|medium|high|urgent, status
// pending|approved|assigned|in-progress|resolved|rejected.
// [title, category, priority, status, location, daysAgo, technicianIndex|null, userIndex]
const COMPLAINTS = [
  ['Projector not turning on in lecture hall', 'Internet/Network', 'high', 'pending', 'Block A, Room 205', 1, null, 0],
  ['Wi-Fi dropping in computer lab', 'Internet/Network', 'medium', 'pending', 'Computer Lab 2', 2, null, 1],
  ['Broken chair in classroom', 'Furniture', 'low', 'pending', 'Block B, Room 110', 3, null, 2],
  ['Water leakage from washroom pipe', 'Plumbing', 'urgent', 'approved', 'Block A, Washroom 2', 2, null, 3],
  ['AC not cooling in library', 'Air Conditioning', 'high', 'approved', 'Library, Reading Hall', 4, null, 4],
  ['Flickering lights in corridor', 'Electrical', 'medium', 'approved', 'Engineering Building, Floor 1', 5, null, 5],
  ['Dustbins overflowing near cafeteria', 'Cleaning', 'low', 'pending', 'Cafeteria Entrance', 1, null, 6],
  ['Door lock jammed in lab', 'Maintenance', 'medium', 'approved', 'Computer Lab 1', 6, null, 7],
  ['Network switch port dead', 'Internet/Network', 'high', 'assigned', 'Computer Lab 3', 3, 0, 0],
  ['Keyboard and mouse not working', 'Internet/Network', 'low', 'assigned', 'Computer Lab 2', 2, 1, 1],
  ['Power socket sparking', 'Electrical', 'urgent', 'assigned', 'Block B, Room 305', 1, 2, 8],
  ['Ceiling fan making loud noise', 'Electrical', 'medium', 'assigned', 'Block A, Room 102', 4, 3, 9],
  ['Cracked floor tile near stairs', 'Maintenance', 'medium', 'assigned', 'Engineering Building, Stairs', 5, 4, 10],
  ['Window glass broken', 'Maintenance', 'high', 'assigned', 'Block B, Room 210', 3, 5, 11],
  ['AC water dripping on desks', 'Air Conditioning', 'high', 'in-progress', 'Library, Study Room', 6, 6, 12],
  ['Blocked drain in washroom', 'Plumbing', 'high', 'in-progress', 'Hostel Block A, Washroom 1', 7, 7, 13],
  ['Server room temperature rising', 'Air Conditioning', 'urgent', 'in-progress', 'Computer Lab, Server Room', 2, 0, 14],
  ['Loose whiteboard in classroom', 'Furniture', 'low', 'in-progress', 'Block A, Room 205', 8, 1, 2],
  ['Tube light not working', 'Electrical', 'low', 'in-progress', 'Block B, Room 115', 9, 2, 5],
  ['Leaking tap in kitchen area', 'Plumbing', 'medium', 'in-progress', 'Administration Block, Kitchen', 6, 3, 6],
  ['Broken desk in seminar room', 'Furniture', 'medium', 'resolved', 'Engineering Building, Seminar Room', 20, 4, 10],
  ['Internet cable damaged', 'Internet/Network', 'high', 'resolved', 'Computer Lab 1', 18, 0, 3],
  ['AC filter cleaned and cooling restored', 'Air Conditioning', 'medium', 'resolved', 'Block A, Room 302', 16, 6, 4],
  ['Washroom flush repaired', 'Plumbing', 'medium', 'resolved', 'Block B, Washroom 3', 15, 7, 7],
  ['Faulty circuit breaker replaced', 'Electrical', 'urgent', 'resolved', 'Engineering Building, Panel Room', 14, 2, 8],
  ['Chairs repaired in auditorium', 'Furniture', 'low', 'resolved', 'Auditorium', 12, 5, 11],
  ['Deep cleaning of computer lab done', 'Cleaning', 'low', 'resolved', 'Computer Lab 2', 11, 1, 1],
  ['Door hinges oiled and aligned', 'Maintenance', 'low', 'resolved', 'Library, Entrance', 10, 4, 12],
  ['Wi-Fi access point replaced', 'Internet/Network', 'high', 'resolved', 'Block A, Floor 2', 9, 0, 0],
  ['Water cooler not chilling', 'Plumbing', 'medium', 'resolved', 'Administration Block, Lobby', 8, 7, 13],
  ['Generator test alarm beeping', 'Electrical', 'high', 'pending', 'Engineering Building, Basement', 1, null, 9],
  ['Paint peeling in classroom', 'Maintenance', 'low', 'approved', 'Block B, Room 220', 7, null, 14],
]

const FEEDBACK_COMMENTS = [
  [5, 'Fixed quickly and the technician was very professional.'],
  [4, 'Issue resolved, took a little longer than expected.'],
  [5, 'Excellent service, everything is working now.'],
  [4, 'Good work, area was left clean afterwards.'],
  [3, 'Resolved but had to follow up twice.'],
  [5, 'Very satisfied with the response time.'],
  [4, 'Problem solved, thank you for the update.'],
  [5, 'Great experience from start to finish.'],
]

async function upsertUser({ fullName, email, role, department, studentStaffId, staffId, managerId }) {
  const existing = await query('SELECT id FROM users WHERE email = $1', [email])
  if (existing.rows[0]) return { id: existing.rows[0].id, created: false }
  const passwordHash = await bcrypt.hash(passwordFor(fullName), 12)
  const result = await query(
    `INSERT INTO users (full_name, email, password_hash, role, student_staff_id,
                        staff_id, is_verified, created_by_admin, department, is_active, manager_id)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8, TRUE, $9)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [
      fullName,
      email,
      passwordHash,
      role,
      studentStaffId || null,
      staffId || null,
      role !== 'user',
      department,
      managerId || null,
    ]
  )
  if (result.rows[0]) return { id: result.rows[0].id, created: true }
  const again = await query('SELECT id FROM users WHERE email = $1', [email])
  return { id: again.rows[0].id, created: false }
}

async function nextStaffNumber(prefix) {
  const result = await query('SELECT staff_id FROM users WHERE staff_id LIKE $1', [
    `${prefix}%`,
  ])
  let max = 1000
  for (const row of result.rows) {
    const match = String(row.staff_id || '').match(/(\d+)$/)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max + 1
}

async function seed() {
  await ensureMigrations()
  const counts = { created: {}, total: {} }
  const bump = (key, created) => {
    counts.total[key] = (counts.total[key] || 0) + 1
    if (created) counts.created[key] = (counts.created[key] || 0) + 1
  }

  const managers = []
  let mgrNumber = await nextStaffNumber('MGR-')
  for (const [fullName, department] of MANAGERS) {
    const email = emailFor(fullName)
    const exists = await query('SELECT staff_id FROM users WHERE email = $1', [email])
    const staffId = exists.rows[0]?.staff_id || `MGR-${mgrNumber++}`
    const manager = await upsertUser({
      fullName, email, role: 'manager', department, staffId,
    })
    managers.push({ ...manager, fullName, email, department, staffId })
    bump('managers', manager.created)
  }

  const technicians = []
  let techNumber = await nextStaffNumber('TECH-')
  for (const [fullName, department] of TECHNICIANS) {
    const email = emailFor(fullName)
    const exists = await query('SELECT staff_id FROM users WHERE email = $1', [email])
    const staffId = exists.rows[0]?.staff_id || `TECH-${techNumber++}`
    // Team link: manager of the same department (demo Civil Eng. has no
    // manager, so those two stay unlinked until admin assigns one).
    const teamManager = managers.find((m) => m.department === department)
    const technician = await upsertUser({
      fullName, email, role: 'technician', department, staffId,
      managerId: teamManager?.id || null,
    })
    if (teamManager) {
      await query(
        'UPDATE users SET manager_id = $1 WHERE id = $2 AND manager_id IS NULL',
        [teamManager.id, technician.id]
      )
    }
    technicians.push({ ...technician, fullName, email, department, staffId })
    bump('technicians', technician.created)
  }

  const users = []
  for (const [fullName, department, studentStaffId] of USERS) {
    const email = emailFor(fullName)
    const user = await upsertUser({
      fullName, email, role: 'user', department, studentStaffId,
    })
    users.push({ ...user, fullName, email, department, studentStaffId })
    bump('users', user.created)
  }

  const complaints = []
  for (const [title, category, priority, status, location, daysAgo, techIndex, userIndex] of COMPLAINTS) {
    const createdBy = users[userIndex].id
    const assignedTechnician = techIndex === null ? null : technicians[techIndex].id
    const existing = await query(
      'SELECT id FROM complaints WHERE title = $1 AND created_by = $2',
      [title, createdBy]
    )
    let id = existing.rows[0]?.id
    let created = false
    if (!id) {
      const description =
        `${title} reported at ${location}. The issue is affecting regular ` +
        'use of the area and needs inspection and repair by the maintenance team.'
      const result = await query(
        `INSERT INTO complaints (title, description, category, location, priority,
                                 status, created_by, assigned_technician, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
                 now() - ($9 || ' days')::interval, now() - ($9 || ' days')::interval)
         RETURNING id`,
        [title, description, category, location, priority, status, createdBy,
         assignedTechnician, String(daysAgo)]
      )
      id = result.rows[0].id
      created = true
    }
    complaints.push({ id, title, status, createdBy, assignedTechnician, userIndex, techIndex })
    bump('complaints', created)
    if (assignedTechnician) bump('assignments', created)
  }

  // Feedback on the first 8 resolved complaints (unique per complaint+user).
  const resolved = complaints.filter((c) => c.status === 'resolved')
  for (let i = 0; i < Math.min(8, resolved.length); i += 1) {
    const complaint = resolved[i]
    const [rating, comments] = FEEDBACK_COMMENTS[i]
    const result = await query(
      `INSERT INTO feedback (complaint_id, user_id, rating, comments)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (complaint_id, user_id) DO NOTHING
       RETURNING id`,
      [complaint.id, complaint.createdBy, rating, comments]
    )
    bump('feedback', result.rows.length > 0)
  }

  // Notifications: valid enum types only
  // (complaint_submitted | complaint_assigned | status_updated | feedback_received).
  const notify = async (recipientId, type, title, message, complaintId) => {
    const existing = await query(
      `SELECT id FROM notifications
        WHERE recipient_id = $1 AND title = $2 AND related_complaint_id = $3`,
      [recipientId, title, complaintId]
    )
    if (existing.rows[0]) {
      bump('notifications', false)
      return
    }
    await query(
      `INSERT INTO notifications (recipient_id, type, title, message, related_complaint_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [recipientId, type, title, message, complaintId]
    )
    bump('notifications', true)
  }

  for (const complaint of complaints) {
    await notify(
      complaint.createdBy,
      'complaint_submitted',
      'Complaint submitted',
      `Your complaint "${complaint.title}" has been submitted successfully.`,
      complaint.id
    )
    if (complaint.assignedTechnician) {
      await notify(
        complaint.assignedTechnician,
        'complaint_assigned',
        'New task assigned',
        `You have been assigned: "${complaint.title}".`,
        complaint.id
      )
      await notify(
        complaint.createdBy,
        'status_updated',
        'Technician assigned',
        `A technician has been assigned to "${complaint.title}".`,
        complaint.id
      )
    }
    if (complaint.status === 'resolved') {
      await notify(
        complaint.createdBy,
        'status_updated',
        'Complaint resolved',
        `Your complaint "${complaint.title}" has been resolved. Please share feedback.`,
        complaint.id
      )
    }
  }

  writeCredentials({ managers, technicians, users })
  console.log('[FixIt Demo Seed] Done (idempotent — safe to re-run).')
  console.log('[FixIt Demo Seed] Totals:', JSON.stringify(counts.total))
  console.log('[FixIt Demo Seed] Newly created:', JSON.stringify(counts.created))
  console.log(
    '[FixIt Demo Seed] Credentials written to backend/demo-credentials.local.md (gitignored).'
  )
}

function writeCredentials({ managers, technicians, users }) {
  const lines = [
    '# FixIt demo credentials — LOCAL ONLY, never commit or share',
    '',
    'Password per account: firstname + 1234 (padded to 8 chars),',
    'e.g. Areeba Siddiqui -> areeba1234, Ali Nawaz -> ali12345.',
    '',
    '| Role | Name | Email | Password | Department | ID |',
    '|---|---|---|---|---|---|',
    ...managers.map(
      (m) => `| manager | ${m.fullName} | ${m.email} | ${passwordFor(m.fullName)} | ${m.department} | ${m.staffId} |`
    ),
    ...technicians.map(
      (t) => `| technician | ${t.fullName} | ${t.email} | ${passwordFor(t.fullName)} | ${t.department} | ${t.staffId} |`
    ),
    ...users.map(
      (u) => `| user | ${u.fullName} | ${u.email} | ${passwordFor(u.fullName)} | ${u.department} | ${u.studentStaffId} |`
    ),
    '',
  ]
  const target = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'demo-credentials.local.md'
  )
  writeFileSync(target, lines.join('\n'))
}

async function clean() {
  const legacyLike = `${LEGACY_DEMO_PREFIX}%@${DEMO_EMAIL_DOMAIN}`
  const legacyDomainLike = `%@${LEGACY_DEMO_DOMAIN}`
  const demoUsers = await query(
    `SELECT id FROM users
      WHERE email = ANY($1::text[]) OR email LIKE $2 OR email LIKE $3`,
    [[...DEMO_EMAILS, ...LEGACY_DEMO_ADMIN_EMAILS], legacyLike, legacyDomainLike]
  )
  const ids = demoUsers.rows.map((row) => row.id)
  if (ids.length === 0) {
    console.log('[FixIt Demo Seed] No demo records found. Nothing to clean.')
    return
  }
  // Unassign demo technicians from any non-demo complaints first so real
  // records are preserved, then delete only demo-listed data.
  await query(
    `UPDATE complaints SET assigned_technician = NULL,
       status = CASE WHEN status IN ('assigned', 'in-progress')
                     THEN 'approved'::complaint_status ELSE status END
      WHERE assigned_technician = ANY($1::uuid[])
        AND created_by <> ALL($1::uuid[])`,
    [ids]
  )
  const feedback = await query(
    `DELETE FROM feedback WHERE user_id = ANY($1::uuid[])
        OR complaint_id IN (SELECT id FROM complaints WHERE created_by = ANY($1::uuid[]))`,
    [ids]
  )
  const notifications = await query(
    'DELETE FROM notifications WHERE recipient_id = ANY($1::uuid[])',
    [ids]
  )
  const complaints = await query(
    'DELETE FROM complaints WHERE created_by = ANY($1::uuid[])',
    [ids]
  )
  const users = await query(
    `DELETE FROM users
      WHERE email = ANY($1::text[]) OR email LIKE $2 OR email LIKE $3`,
    [[...DEMO_EMAILS, ...LEGACY_DEMO_ADMIN_EMAILS], legacyLike, legacyDomainLike]
  )
  console.log(
    `[FixIt Demo Seed] Cleaned demo data only: ${users.rowCount} users, ` +
      `${complaints.rowCount} complaints, ${feedback.rowCount} feedback, ` +
      `${notifications.rowCount} notifications. Real records untouched.`
  )
}

assertDevEnvironment()
try {
  if (CLEAN) {
    await clean()
  } else {
    await seed()
  }
} catch (error) {
  console.error(`[FixIt Demo Seed] Failed: ${error.message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}

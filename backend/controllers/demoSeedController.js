import bcrypt from 'bcryptjs'
import { query } from '../config/db.js'
import { generateStaffId } from '../models/User.js'

// Demo/testing data, created only by the admin from the dashboard.
// Every demo account email ends with ".demo@campus.edu" so removal can
// delete exactly this data and never touch real accounts or the admin.
// Password for every demo account: first name (lowercase) + 1234,
// e.g. Ahmed Raza -> ahmed1234. Staff change it in Settings.

const DEMO_EMAIL_LIKE = '%.demo@campus.edu'

const STUDENTS = [
  ['Ahmed Raza', 'Computer Science & Engineering'],
  ['Fatima Noor', 'Computer Science & Engineering'],
  ['Ali Hamza', 'Electrical Engineering'],
  ['Ayesha Khan', 'Computer Science & Engineering'],
  ['Bilal Hussain', 'Mechanical Engineering'],
  ['Hira Shahid', 'Computer Science & Engineering'],
  ['Usman Tariq', 'Civil Engineering'],
  ['Mahnoor Aslam', 'Computer Science & Engineering'],
  ['Hassan Javed', 'Electrical Engineering'],
  ['Zainab Tariq', 'Computer Science & Engineering'],
  ['Omar Farooq', 'Mechanical Engineering'],
  ['Iqra Bibi', 'Computer Science & Engineering'],
  ['Hamza Sheikh', 'Civil Engineering'],
  ['Maryam Nawaz', 'Computer Science & Engineering'],
  ['Shahzaib Ali', 'Electrical Engineering'],
]

const TECHNICIANS = [
  ['Imran Plumber', 'Plumbing'],
  ['Rashid Ahmed', 'Plumbing'],
  ['Naveed Akhtar', 'HVAC / Air Conditioning'],
  ['Sajid Mehmood', 'HVAC / Air Conditioning'],
  ['Kashif Raza', 'Electrical'],
  ['Adnan Siddiqui', 'Electrical'],
  ['Waqas Ahmad', 'Carpentry & Furniture'],
  ['Faisal Iqbal', 'IT & Networking'],
  ['Arslan Haider', 'IT & Networking'],
  ['Junaid Akram', 'Civil & Building Maintenance'],
  ['Tariq Aziz', 'General Maintenance'],
  ['Shahid Latif', 'General Maintenance'],
]

const MANAGERS = [
  ['Kamran Aslam', 'Computer Science & IT'],
  ['Nadia Hussain', 'Science Laboratories'],
  ['Rizwan Malik', 'Civil Facilities'],
  ['Sana Iqbal', 'Central Library'],
  ['Farhan Qureshi', 'Hostel & Residential'],
  ['Amina Siddiqui', 'Campus Administration'],
]

// [title, category, priority, status, building/room, daysAgo, techIndex|null]
const COMPLAINTS = [
  ['AC not cooling in lecture hall', 'HVAC & Air Conditioning (Cooling, filters, thermostats)', 'high', 'pending', 'Academic Complex, Room 302', 2, null],
  ['Water leakage from washroom pipe', 'Plumbing & Water (Leaks, drainage, faucets)', 'urgent', 'in-progress', 'Hostel Block A, Washroom 2', 5, 0],
  ['Projector not turning on', 'IT & Audio-Visual (Projectors, Wi-Fi, audio systems)', 'medium', 'assigned', 'Academic Complex, Room 210', 3, 7],
  ['Broken chair in classroom', 'Furniture & Carpentry (Chairs, desks, doors, locks)', 'low', 'resolved', 'Academic Complex, Room 105', 20, 6],
  ['Tube light flickering', 'Electrical & Power (Lighting, sockets, breakers)', 'medium', 'resolved', 'Central Library, Reading Hall', 25, 4],
  ['Wi-Fi very slow in hostel', 'IT & Audio-Visual (Projectors, Wi-Fi, audio systems)', 'high', 'in-progress', 'Hostel Block B, Floor 3', 7, 8],
  ['Tap dripping continuously', 'Plumbing & Water (Leaks, drainage, faucets)', 'low', 'resolved', 'Science Laboratories, Lab 1', 40, 1],
  ['Ceiling fan making noise', 'Electrical & Power (Lighting, sockets, breakers)', 'medium', 'pending', 'Hostel Block A, Room 214', 1, null],
  ['Door lock jammed', 'Furniture & Carpentry (Chairs, desks, doors, locks)', 'high', 'resolved', 'Academic Complex, Room 118', 55, 6],
  ['AC remote not working', 'HVAC & Air Conditioning (Cooling, filters, thermostats)', 'low', 'rejected', 'Academic Complex, Room 204', 60, null],
  ['Power socket sparking', 'Electrical & Power (Lighting, sockets, breakers)', 'urgent', 'resolved', 'Science Laboratories, Lab 3', 70, 5],
  ['Blocked drainage in corridor', 'Plumbing & Water (Leaks, drainage, faucets)', 'high', 'assigned', 'Hostel Block B, Ground Floor', 4, 0],
  ['Cracked floor tile near stairs', 'Civil & Structural (Walls, floor tiles, windows)', 'medium', 'in-progress', 'Academic Complex, Staircase B', 10, 9],
  ['Whiteboard marker tray broken', 'Furniture & Carpentry (Chairs, desks, doors, locks)', 'low', 'pending', 'Academic Complex, Room 301', 6, null],
  ['Heater not working in winter', 'HVAC & Air Conditioning (Cooling, filters, thermostats)', 'high', 'resolved', 'Hostel Block A, Room 310', 90, 3],
  ['Computer lab PC not booting', 'IT & Audio-Visual (Projectors, Wi-Fi, audio systems)', 'medium', 'resolved', 'Computer Lab 2, PC 14', 100, 7],
  ['Window glass cracked', 'Civil & Structural (Walls, floor tiles, windows)', 'medium', 'pending', 'Central Library, Floor 2', 8, null],
  ['Water cooler not chilling', 'Plumbing & Water (Leaks, drainage, faucets)', 'medium', 'resolved', 'Campus Student Center', 120, 1],
  ['Lift stuck between floors', 'Elevators & Campus Mobility', 'urgent', 'resolved', 'Academic Complex, Lift 1', 140, 10],
  ['Dustbins overflowing', 'Sanitation & Waste Management', 'low', 'in-progress', 'Sports Arena & Gymnasium', 12, 11],
]

const demoEmail = (name) =>
  `${name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.')}.demo@campus.edu`
const demoPassword = (name) => `${name.split(' ')[0].toLowerCase()}1234`
const demoPhone = (i) => `03${String(100000000 + i * 137913).slice(0, 9)}`

async function upsertDemoUser({ name, role, department, index, studentId }) {
  const email = demoEmail(name)
  const existing = await query('SELECT id FROM users WHERE email = $1', [email])
  if (existing.rows[0]) return { id: existing.rows[0].id, created: false }
  const staffId = role === 'user' ? null : await generateStaffId(role)
  const hash = await bcrypt.hash(demoPassword(name), 10)
  const result = await query(
    `INSERT INTO users (full_name, email, password_hash, role, student_staff_id,
       staff_id, is_verified, created_by_admin, department, phone)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,TRUE,$7,$8) RETURNING id`,
    [name, email, hash, role, studentId || null, staffId, department, demoPhone(index)],
  )
  return { id: result.rows[0].id, created: true }
}

export async function seedDemoData(req, res) {
  try {
    let createdUsers = 0
    const students = []
    for (let i = 0; i < STUDENTS.length; i += 1) {
      const [name, department] = STUDENTS[i]
      const u = await upsertDemoUser({
        name, role: 'user', department, index: i + 1, studentId: String(240101 + i),
      })
      if (u.created) createdUsers += 1
      students.push(u.id)
    }
    const technicians = []
    for (let i = 0; i < TECHNICIANS.length; i += 1) {
      const [name, department] = TECHNICIANS[i]
      const u = await upsertDemoUser({ name, role: 'technician', department, index: 101 + i })
      if (u.created) createdUsers += 1
      technicians.push(u.id)
    }
    for (let i = 0; i < MANAGERS.length; i += 1) {
      const [name, department] = MANAGERS[i]
      const u = await upsertDemoUser({ name, role: 'manager', department, index: 201 + i })
      if (u.created) createdUsers += 1
    }

    const existingComplaints = await query(
      `SELECT COUNT(*)::int AS n FROM complaints c
       JOIN users u ON u.id = c.created_by WHERE u.email LIKE $1`,
      [DEMO_EMAIL_LIKE],
    )
    let createdComplaints = 0
    if (existingComplaints.rows[0].n === 0) {
      for (let i = 0; i < COMPLAINTS.length; i += 1) {
        const [title, category, priority, status, location, daysAgo, techIndex] = COMPLAINTS[i]
        const studentId = students[i % students.length]
        const techId = techIndex === null ? null : technicians[techIndex]
        const inserted = await query(
          `INSERT INTO complaints (title, description, category, location, priority, status,
             created_by, assigned_technician, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now() - ($9 || ' days')::interval,
             now() - ($9 || ' days')::interval)
           RETURNING id`,
          [
            title,
            `${title} at ${location}. Please send a technician to inspect and fix this issue as soon as possible.`,
            category, location, priority, status, studentId, techId, String(daysAgo),
          ],
        )
        createdComplaints += 1
        const complaintId = inserted.rows[0].id
        if (status === 'resolved') {
          await query(
            `INSERT INTO feedback (complaint_id, user_id, rating, comments, suggestion)
             VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
            [complaintId, studentId, 4 + (i % 2), 'Issue fixed properly, thank you for the quick response.', 'Keep the same response time.'],
          )
        }
        await query(
          `INSERT INTO notifications (recipient_id, type, title, message, related_complaint_id)
           VALUES ($1,'complaint_submitted','Complaint submitted',$2,$3)`,
          [studentId, `Your complaint "${title}" has been submitted.`, complaintId],
        )
        if (techId) {
          await query(
            `INSERT INTO notifications (recipient_id, type, title, message, related_complaint_id)
             VALUES ($1,'complaint_assigned','New task assigned',$2,$3)`,
            [techId, `You have been assigned: ${title} (${location}).`, complaintId],
          )
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: createdUsers || createdComplaints
        ? 'Demo data loaded.'
        : 'Demo data already present — nothing duplicated.',
      created: { users: createdUsers, complaints: createdComplaints },
      totals: { students: STUDENTS.length, technicians: TECHNICIANS.length, managers: MANAGERS.length, complaints: COMPLAINTS.length },
    })
  } catch (error) {
    console.error('seedDemoData error:', error)
    return res.status(500).json({ success: false, message: 'Could not load demo data.' })
  }
}

export async function removeDemoData(req, res) {
  try {
    const demoUsers = await query('SELECT id FROM users WHERE email LIKE $1', [DEMO_EMAIL_LIKE])
    const ids = demoUsers.rows.map((r) => r.id)
    if (ids.length === 0) {
      return res.status(200).json({ success: true, message: 'No demo data found.', removed: { users: 0, complaints: 0 } })
    }
    const complaints = await query(
      'SELECT id FROM complaints WHERE created_by = ANY($1::uuid[]) OR assigned_technician = ANY($1::uuid[])',
      [ids],
    )
    const complaintIds = complaints.rows.map((r) => r.id)
    if (complaintIds.length) {
      await query('DELETE FROM feedback WHERE complaint_id = ANY($1::uuid[])', [complaintIds])
      await query('DELETE FROM notifications WHERE related_complaint_id = ANY($1::uuid[])', [complaintIds])
      await query('DELETE FROM complaints WHERE id = ANY($1::uuid[])', [complaintIds])
    }
    await query('DELETE FROM feedback WHERE user_id = ANY($1::uuid[])', [ids])
    await query('DELETE FROM notifications WHERE recipient_id = ANY($1::uuid[])', [ids])
    await query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids])
    return res.status(200).json({
      success: true,
      message: 'Demo data removed. Real accounts untouched.',
      removed: { users: ids.length, complaints: complaintIds.length },
    })
  } catch (error) {
    console.error('removeDemoData error:', error)
    return res.status(500).json({ success: false, message: 'Could not remove demo data.' })
  }
}

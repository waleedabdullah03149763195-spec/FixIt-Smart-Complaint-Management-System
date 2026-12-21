import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { pool, query } from '../config/db.js'
import { createApp } from '../server.js'

// HTTP integration tests against a real Postgres database.
// Run with a throwaway test database — never production data:
//   TEST_DATABASE_URL=postgresql://fixit_user:secret@localhost:5432/fixit_test npm test
// Without TEST_DATABASE_URL / DATABASE_URL the suite is skipped.
const hasDb = Boolean(
  process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
)

let server
let baseUrl

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => null)
  return { status: response.status, data }
}

async function registerAndLogin({ fullName, email, password, role }) {
  registerAndLogin.counter = registerAndLogin.counter || 0
  // Public registration always creates a student/user with a Student ID.
  // Staff roles are never created through this endpoint in the tests
  // either: the account is registered as a user, then promoted by an
  // admin-style SQL update that also swaps the Student ID for a Staff ID.
  const studentId = String(310000 + (++registerAndLogin.counter))
  const registered = await api('/api/auth/register', {
    method: 'POST',
    body: { fullName, email, password, studentStaffId: studentId },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.data))
  if (role && role !== 'user') {
    const staffId =
      role === 'technician'
        ? `TECH-${email.split('@')[0].replace(/[^a-z0-9]/gi, '').toUpperCase()}`
        : role === 'manager'
          ? `EMP-${email.split('@')[0].replace(/[^a-z0-9]/gi, '').toUpperCase()}`
          : null
    await query(
      'UPDATE users SET role = $1, student_staff_id = NULL, staff_id = $2 WHERE email = $3',
      [role, staffId, email]
    )
  }
  const loggedIn = await api('/api/auth/login', {
    method: 'POST',
    body: {
      email, password,
      ...(role === 'manager'
        ? { portal: 'manager', managerId: `EMP-${email.split('@')[0].replace(/[^a-z0-9]/gi, '').toUpperCase()}` }
        : {}),
    },
  })
  assert.equal(loggedIn.status, 200, JSON.stringify(loggedIn.data))
  return { token: loggedIn.data.token, user: loggedIn.data.user }
}

describe('FixIt API (Postgres)', { skip: !hasDb }, () => {
  before(async () => {
    // Fallback secret only for tests; real deployments use .env.
    process.env.JWT_SECRET ||= 'test-only-jwt-secret-do-not-use-in-production'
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

    const app = createApp()
    await new Promise((resolve) => {
      server = app.listen(0, resolve)
    })
    baseUrl = `http://127.0.0.1:${server.address().port}`
  })

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve))
    await pool.end()
  })

  it('health reports Postgres as connected', async () => {
    const { status, data } = await api('/api/health')
    assert.equal(status, 200)
    assert.equal(data.success, true)
    assert.equal(data.database.state, 'connected')
    assert.equal(data.database.name, 'fixit_test')
  })

  it('registers, rejects duplicates and bad input, and logs in', async () => {
    const bad = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'A', email: 'not-an-email', password: 'short' },
    })
    assert.equal(bad.status, 400)
    assert.ok(bad.data.errors.email)

    const created = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Student One',
        email: 'student1@gmail.com',
        password: 'password123',
        studentStaffId: '240001',
        department: 'Computer Science',
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.data.user.role, 'user')
    assert.ok(!('password' in created.data.user))
    assert.ok(created.data.user._id)

    const duplicate = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Student One',
        email: 'student1@gmail.com',
        password: 'password123',
        studentStaffId: '240001',
      },
    })
    assert.equal(duplicate.status, 409)

    // Public registration requires a Student ID, and a role sent in the
    // payload is ignored: it still creates a plain user, never an admin.
    const noStudentId = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'No Id Student',
        email: 'noid@gmail.com',
        password: 'password123',
      },
    })
    assert.equal(noStudentId.status, 400)
    assert.ok(noStudentId.data.errors.studentStaffId)

    for (const badId of ['12345', '1234567']) {
      const badIdRes = await api('/api/auth/register', {
        method: 'POST',
        body: { fullName: 'Bad Id Student', email: `badid${badId}@gmail.com`, password: 'password123', studentStaffId: badId },
      })
      assert.equal(badIdRes.status, 400)
      assert.equal(badIdRes.data.errors.studentStaffId, 'Student ID must be exactly 6 digits.')
    }

    const roleSmuggled = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Sneaky Admin',
        email: 'sneaky@gmail.com',
        password: 'password123',
        studentStaffId: '240999',
        role: 'admin',
        staffId: 'TECH-999',
      },
    })
    // Admin can never be self-registered.
    assert.equal(roleSmuggled.status, 400, JSON.stringify(roleSmuggled.data))
    assert.ok(roleSmuggled.data.errors.role)

    const wrongPassword = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@gmail.com', password: 'wrong-password' },
    })
    assert.equal(wrongPassword.status, 401)

    const loggedIn = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'student1@gmail.com', password: 'password123' },
    })
    assert.equal(loggedIn.status, 200)
    assert.ok(loggedIn.data.token)
    assert.equal(loggedIn.data.user.email, 'student1@gmail.com')
  })

  it('requires @gmail.com for new accounts but existing non-gmail accounts still log in', async () => {
    const nonGmail = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Campus Student',
        email: 'campus.student@campus.edu',
        password: 'password123',
        studentStaffId: '240900',
      },
    })
    assert.equal(nonGmail.status, 400)
    assert.equal(
      nonGmail.data.errors.email,
      'Only @gmail.com email addresses are allowed.'
    )

    // Existing account whose email predates the rule: register with gmail,
    // then simulate the legacy address directly in the DB — login must work.
    const legacy = await registerAndLogin({
      fullName: 'Legacy Student',
      email: 'legacy.student@gmail.com',
      password: 'password123',
    })
    await query('UPDATE users SET email = $1 WHERE id = $2', [
      'legacy.student@campus.edu',
      legacy.user.id,
    ])
    const legacyLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'legacy.student@campus.edu', password: 'password123' },
    })
    assert.equal(legacyLogin.status, 200, JSON.stringify(legacyLogin.data))

    // Admin adding staff: non-gmail rejected, gmail accepted.
    const admin = await registerAndLogin({
      fullName: 'Gmail Rule Admin',
      email: 'gmail.rule.admin@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    const staffNonGmail = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Campus Tech',
        email: 'campus.tech@campus.edu',
        password: 'campus1234',
        role: 'technician',
        department: 'Plumbing',
      },
    })
    assert.equal(staffNonGmail.status, 400)
    assert.equal(
      staffNonGmail.data.errors.email,
      'Only @gmail.com email addresses are allowed.'
    )
    const staffGmail = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Gmail Tech',
        email: 'gmail.tech@gmail.com',
        password: 'gmail1234',
        role: 'technician',
        department: 'Plumbing',
      },
    })
    assert.equal(staffGmail.status, 201, JSON.stringify(staffGmail.data))

    // Admin editing an email to non-gmail is rejected; keeping the
    // existing non-gmail email unchanged is allowed.
    const badEdit = await api(`/api/rbac/users/${legacy.user.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { email: 'other@campus.edu' },
    })
    assert.equal(badEdit.status, 400)
    assert.equal(
      badEdit.data.errors.email,
      'Only @gmail.com email addresses are allowed.'
    )
    const keepEdit = await api(`/api/rbac/users/${legacy.user.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { email: 'legacy.student@campus.edu', fullName: 'Legacy Student' },
    })
    assert.equal(keepEdit.status, 200, JSON.stringify(keepEdit.data))
  })

  it('requires auth for /me and returns the current user', async () => {
    const noToken = await api('/api/auth/me')
    assert.equal(noToken.status, 401)

    const { token } = await registerAndLogin({
      fullName: 'Me User',
      email: 'me@gmail.com',
      password: 'password123',
    })
    const me = await api('/api/auth/me', { token })
    assert.equal(me.status, 200)
    assert.equal(me.data.user.email, 'me@gmail.com')
  })

  it('lets a user update their own profile via PATCH /api/auth/me', async () => {
    const noToken = await api('/api/auth/me', {
      method: 'PATCH',
      body: { fullName: 'Nobody' },
    })
    assert.equal(noToken.status, 401)

    const { token } = await registerAndLogin({
      fullName: 'Profile Owner',
      email: 'profile-owner@gmail.com',
      password: 'password123',
    })

    // Validation: fullName too short, phone too few digits
    const badName = await api('/api/auth/me', {
      method: 'PATCH',
      token,
      body: { fullName: 'A' },
    })
    assert.equal(badName.status, 400)
    assert.ok(badName.data.errors.fullName)

    const badPhone = await api('/api/auth/me', {
      method: 'PATCH',
      token,
      body: { phone: '123' },
    })
    assert.equal(badPhone.status, 400)
    assert.ok(badPhone.data.errors.phone)

    // Empty update is rejected
    const empty = await api('/api/auth/me', { method: 'PATCH', token, body: {} })
    assert.equal(empty.status, 400)

    // Success: fullName, phone and department update and persist
    const updated = await api('/api/auth/me', {
      method: 'PATCH',
      token,
      body: {
        fullName: 'Profile Owner Renamed',
        phone: '+1 555 123 4567',
        department: 'Electrical Engineering',
        // Privilege escalation attempts are ignored, never applied
        role: 'admin',
        email: 'hacked@gmail.com',
      },
    })
    assert.equal(updated.status, 200, JSON.stringify(updated.data))
    assert.equal(updated.data.user.fullName, 'Profile Owner Renamed')
    assert.equal(updated.data.user.phone, '+1 555 123 4567')
    assert.equal(updated.data.user.department, 'Electrical Engineering')
    assert.equal(updated.data.user.role, 'user')
    assert.equal(updated.data.user.email, 'profile-owner@gmail.com')
    assert.ok(!('passwordHash' in updated.data.user))

    const me = await api('/api/auth/me', { token })
    assert.equal(me.data.user.fullName, 'Profile Owner Renamed')
    assert.equal(me.data.user.department, 'Electrical Engineering')
  })

  it('changes a password only with the correct current password', async () => {
    const noToken = await api('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: 'password123', newPassword: 'newpassword456' },
    })
    assert.equal(noToken.status, 401)

    const { token } = await registerAndLogin({
      fullName: 'Password Owner',
      email: 'password-owner@gmail.com',
      password: 'password123',
    })

    // Wrong current password
    const wrongCurrent = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: 'not-my-password', newPassword: 'newpassword456' },
    })
    assert.equal(wrongCurrent.status, 401)

    // Validation: new password too short, and same as current
    const tooShort = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: 'password123', newPassword: 'short' },
    })
    assert.equal(tooShort.status, 400)
    assert.ok(tooShort.data.errors.newPassword)

    const sameAsCurrent = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: 'password123', newPassword: 'password123' },
    })
    assert.equal(sameAsCurrent.status, 400)
    assert.ok(sameAsCurrent.data.errors.newPassword)

    // Success: old password stops working, new one works
    const changed = await api('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword: 'password123', newPassword: 'newpassword456' },
    })
    assert.equal(changed.status, 200, JSON.stringify(changed.data))
    assert.equal(changed.data.success, true)

    const oldLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'password-owner@gmail.com', password: 'password123' },
    })
    assert.equal(oldLogin.status, 401)

    const newLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'password-owner@gmail.com', password: 'newpassword456' },
    })
    assert.equal(newLogin.status, 200)
    assert.ok(newLogin.data.token)
  })

  it('runs the full complaint lifecycle: submit -> assign -> resolve -> feedback', async () => {
    const user = await registerAndLogin({
      fullName: 'Complaint Owner',
      email: 'owner@gmail.com',
      password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Admin User',
      email: 'admin@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    const tech = await registerAndLogin({
      fullName: 'Tech One',
      email: 'tech1@gmail.com',
      password: 'password123',
      role: 'technician',
    })

    // User submits a complaint
    const created = await api('/api/complaints', {
      method: 'POST',
      token: user.token,
      body: {
        title: 'Broken AC unit in Lab 204',
        description: 'The main AC unit is leaking onto the projector table.',
        category: 'HVAC & Air Conditioning',
        location: 'Block B, Room 204',
        priority: 'high', phone: '03001234567',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.complaint.reporterPhone, '03001234567')
    const noPhone = await api('/api/complaints', { method: 'POST', token: user.token, body: { title: 'No phone complaint', description: 'This complaint has no phone number.', category: 'Electrical', location: 'Block A, Room 1', priority: 'low' } })
    assert.equal(noPhone.status, 400)
    assert.match(noPhone.data.errors?.phone || '', /Phone number is required/)
    assert.match(noPhone.data.message || '', /Please fix the following:.*Phone number is required/)
    const complaintId = created.data.complaint._id
    assert.equal(created.data.complaint.status, 'pending')
    assert.equal(created.data.complaint.createdBy.fullName, 'Complaint Owner')

    // Admin was notified
    const adminNotes = await api('/api/notifications/my', { token: admin.token })
    assert.equal(adminNotes.status, 200)
    assert.ok(adminNotes.data.total >= 1)
    assert.ok(
      adminNotes.data.notifications.some((n) => n.type === 'complaint_submitted')
    )

    // User cannot assign; admin can
    const forbidden = await api(`/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      token: user.token,
      body: { technicianId: tech.user._id },
    })
    assert.equal(forbidden.status, 403)

    const assigned = await api(`/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      token: admin.token,
      body: { technicianId: tech.user._id },
    })
    assert.equal(assigned.status, 200)
    assert.equal(assigned.data.complaint.status, 'assigned')
    assert.equal(assigned.data.complaint.assignedTechnician.fullName, 'Tech One')

    // Technician sees it in their tasks
    const myTasks = await api('/api/tasks/my', { token: tech.token })
    assert.equal(myTasks.status, 200)
    assert.equal(myTasks.data.count, 1)

    // Invalid transition: assigned -> resolved is not allowed
    const badTransition = await api(`/api/tasks/${complaintId}/status`, {
      method: 'PATCH',
      token: tech.token,
      body: { status: 'resolved' },
    })
    assert.equal(badTransition.status, 400)

    const inProgress = await api(`/api/tasks/${complaintId}/status`, {
      method: 'PATCH',
      token: tech.token,
      body: { status: 'in-progress' },
    })
    assert.equal(inProgress.status, 200)
    assert.equal(inProgress.data.task.status, 'in-progress')

    const resolved = await api(`/api/tasks/${complaintId}/status`, {
      method: 'PATCH',
      token: tech.token,
      body: { status: 'resolved' },
    })
    assert.equal(resolved.status, 200)

    // Owner can now leave feedback (with a suggestion — this used to 400)
    const feedback = await api('/api/feedback', {
      method: 'POST',
      token: user.token,
      body: {
        complaint: complaintId,
        rating: 5,
        comments: 'Fixed quickly, thank you.',
        suggestion: 'Please respond faster next time.',
      },
    })
    assert.equal(feedback.status, 201, JSON.stringify(feedback.data))
    assert.equal(feedback.data.feedback.suggestion, 'Please respond faster next time.')

    const duplicateFeedback = await api('/api/feedback', {
      method: 'POST',
      token: user.token,
      body: { complaint: complaintId, rating: 4, comments: 'Again' },
    })
    assert.equal(duplicateFeedback.status, 409)

    // Owner was notified about the resolution
    const userNotes = await api('/api/notifications/my', { token: user.token })
    assert.ok(
      userNotes.data.notifications.some((n) => n.type === 'status_updated')
    )
    const readAll = await api('/api/notifications/read-all', {
      method: 'PATCH',
      token: user.token,
    })
    assert.equal(readAll.status, 200)
    assert.ok(readAll.data.modifiedCount >= 1)
  })

  it('saves and clears the profile photo through PATCH /api/auth/me', async () => {
    const user = await registerAndLogin({
      fullName: 'Avatar User',
      email: 'avatar@gmail.com',
      password: 'Student123',
    })
    const photo =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q=='
    const saved = await api('/api/auth/me', {
      method: 'PATCH',
      token: user.token,
      body: { avatar: photo },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.data))
    assert.equal(saved.data.user.avatar, photo)

    const me = await api('/api/auth/me', { token: user.token })
    assert.equal(me.data.user.avatar, photo)

    const cleared = await api('/api/auth/me', {
      method: 'PATCH',
      token: user.token,
      body: { avatar: null },
    })
    assert.equal(cleared.status, 200)
    assert.equal(cleared.data.user.avatar, null)
  })

  it('saves account settings (language, timezone, building) to the server', async () => {
    const user = await registerAndLogin({
      fullName: 'Settings User',
      email: 'settings@gmail.com',
      password: 'Student123',
    })
    const saved = await api('/api/auth/me', {
      method: 'PATCH',
      token: user.token,
      body: {
        settings: {
          language: 'ur-PK',
          timeZone: 'UTC+05:00',
          dateFormat: 'DD/MM/YYYY',
          defaultBuilding: 'Hostel Block B',
          emailNotifications: false,
          theme: 'dark',
          evilKey: 'should be dropped',
        },
      },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.data))
    assert.equal(saved.data.user.settings.language, 'ur-PK')
    assert.equal(saved.data.user.settings.timeZone, 'UTC+05:00')
    assert.equal(saved.data.user.settings.defaultBuilding, 'Hostel Block B')
    assert.equal(saved.data.user.settings.emailNotifications, false)
    assert.equal(saved.data.user.settings.evilKey, undefined)

    const me = await api('/api/auth/me', { token: user.token })
    assert.equal(me.data.user.settings.language, 'ur-PK')
  })

  it('public registration cannot create technician, manager or admin', async () => {
    for (const role of ['technician', 'manager', 'admin']) {
      const res = await api('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: `Sneaky ${role}`,
          email: `sneaky-${role}@gmail.com`,
          password: 'Sneaky12345',
          role,
          studentStaffId: role === 'user' ? '240777' : `STU-${role.toUpperCase()}`,
          department: 'Electrical & Electronics Engineering',
          phone: '03001234567',
        },
      })
      assert.equal(res.status, 400, `${role}: ${JSON.stringify(res.data)}`)
      assert.ok(res.data.errors.role)
      // And no account exists to log in with
      const login = await api('/api/auth/login', {
        method: 'POST',
        body: { email: `sneaky-${role}@gmail.com`, password: 'Sneaky12345' },
      })
      assert.equal(login.status, 401)
    }
  })

  it('stores complaint photos and returns them on the complaint', async () => {
    const user = await registerAndLogin({
      fullName: 'Photo User',
      email: 'photo@gmail.com',
      password: 'Student123',
    })
    // 1x1 JPEG
    const photo =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q=='
    const created = await api('/api/complaints', {
      method: 'POST',
      token: user.token,
      body: {
        title: 'AC not cooling',
        description: 'The AC in the lab is not cooling at all',
        category: 'HVAC & Air Conditioning (Cooling, filters, thermostats)',
        location: 'Block B, Lab 204',
        priority: 'high', phone: '03001234567',
        attachments: [{ name: 'ac.jpg', size: '12 KB', url: photo }],
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.complaint.attachments.length, 1)
    assert.equal(created.data.complaint.attachments[0].name, 'ac.jpg')

    const fetched = await api(`/api/complaints/${created.data.complaint.id}`, {
      token: user.token,
    })
    assert.equal(fetched.status, 200)
    assert.equal(fetched.data.complaint.attachments.length, 1)
    assert.ok(fetched.data.complaint.attachments[0].url.startsWith('data:image/jpeg'))

    const bad = await api('/api/complaints', {
      method: 'POST',
      token: user.token,
      body: {
        title: 'Bad photo complaint',
        description: 'This attachment is not an image at all',
        category: 'Other Campus Facilities',
        location: 'Block B, Lab 205',
        priority: 'low', phone: '03001234567',
        attachments: [{ name: 'x.txt', size: '1 KB', url: 'data:text/plain;base64,aGk=' }],
      },
    })
    assert.equal(bad.status, 400)
    assert.ok(bad.data.errors.attachments)
  })

  it('lets only the owner reopen a resolved complaint', async () => {
    const owner = await registerAndLogin({
      fullName: 'Reopen Owner',
      email: 'reopen-owner@gmail.com',
      password: 'password123',
    })
    const other = await registerAndLogin({
      fullName: 'Other Student',
      email: 'reopen-other@gmail.com',
      password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Reopen Admin',
      email: 'reopen-admin@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    const tech = await registerAndLogin({
      fullName: 'Reopen Tech',
      email: 'reopen-tech@gmail.com',
      password: 'password123',
      role: 'technician',
    })

    const created = await api('/api/complaints', {
      method: 'POST',
      token: owner.token,
      body: {
        title: 'Door lock jammed in Lab 101',
        description: 'The door lock is jammed and the lab cannot be locked.',
        category: 'Carpentry & Locksmith',
        location: 'Block A, Room 101',
        priority: 'medium', phone: '03001234567',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    const complaintId = created.data.complaint._id

    // A pending complaint cannot be reopened
    const tooEarly = await api(`/api/complaints/${complaintId}/reopen`, {
      method: 'PATCH',
      token: owner.token,
      body: { reason: 'Not fixed yet' },
    })
    assert.equal(tooEarly.status, 400)

    // Admin assigns, technician resolves
    const assigned = await api(`/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      token: admin.token,
      body: { technicianId: tech.user._id },
    })
    assert.equal(assigned.status, 200)
    await api(`/api/tasks/${complaintId}/status`, {
      method: 'PATCH',
      token: tech.token,
      body: { status: 'in-progress' },
    })
    const resolved = await api(`/api/tasks/${complaintId}/status`, {
      method: 'PATCH',
      token: tech.token,
      body: { status: 'resolved' },
    })
    assert.equal(resolved.status, 200)

    // Unauthenticated and non-owner reopen attempts fail
    const noAuth = await api(`/api/complaints/${complaintId}/reopen`, {
      method: 'PATCH',
      body: { reason: 'Still broken' },
    })
    assert.equal(noAuth.status, 401)
    const notOwner = await api(`/api/complaints/${complaintId}/reopen`, {
      method: 'PATCH',
      token: other.token,
      body: { reason: 'Still broken' },
    })
    assert.equal(notOwner.status, 403)

    // Owner reopens: back to pending, technician unassigned
    const reopened = await api(`/api/complaints/${complaintId}/reopen`, {
      method: 'PATCH',
      token: owner.token,
      body: { reason: 'The lock jammed again the same day.' },
    })
    assert.equal(reopened.status, 200, JSON.stringify(reopened.data))
    assert.equal(reopened.data.complaint.status, 'pending')
    assert.equal(reopened.data.complaint.assignedTechnician, null)

    // Admin was notified about the reopen
    const adminNotes = await api('/api/notifications/my', { token: admin.token })
    assert.ok(
      adminNotes.data.notifications.some(
        (n) => n.type === 'status_updated' && n.title === 'Complaint Reopened'
      )
    )
  })

  it('returns reports and enforces RBAC', async () => {
    const admin = await registerAndLogin({
      fullName: 'Report Admin',
      email: 'reports-admin@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    const plain = await registerAndLogin({
      fullName: 'Plain User',
      email: 'plain@gmail.com',
      password: 'password123',
    })

    const forbidden = await api('/api/reports/overview', { token: plain.token })
    assert.equal(forbidden.status, 403)

    const overview = await api('/api/reports/overview', { token: admin.token })
    assert.equal(overview.status, 200)
    assert.equal(typeof overview.data.overview.totalComplaints, 'number')
    assert.equal(typeof overview.data.overview.totalUsers, 'number')

    const complaintsReport = await api(
      '/api/reports/complaints?startDate=2026-01-01&endDate=2026-12-31',
      { token: admin.token }
    )
    assert.equal(complaintsReport.status, 200)
    assert.ok(complaintsReport.data.report.byStatus)

    const badDates = await api(
      '/api/reports/complaints?startDate=2026-12-10&endDate=2026-12-01',
      { token: admin.token }
    )
    assert.equal(badDates.status, 400)

    const rbacOk = await api('/api/rbac/admin', { token: admin.token })
    assert.equal(rbacOk.status, 200)
    const rbacNo = await api('/api/rbac/admin', { token: plain.token })
    assert.equal(rbacNo.status, 403)
  })

  it('lets only an admin create technician/manager accounts, with Staff IDs', async () => {
    const admin = await registerAndLogin({
      fullName: 'Provision Admin',
      email: 'provision-admin@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    const plain = await registerAndLogin({
      fullName: 'Plain User Two',
      email: 'plain2@gmail.com',
      password: 'password123',
    })

    // A plain user cannot create staff accounts
    const forbidden = await api('/api/rbac/users', {
      method: 'POST',
      token: plain.token,
      body: {
        fullName: 'Sneaky Tech',
        email: 'sneaky-tech@gmail.com',
        password: 'password123',
        role: 'technician',
        staffId: 'TECH-777',
      },
    })
    assert.equal(forbidden.status, 403)

    // A NON-OWNER admin cannot create another admin (owner-only)
    const noSecondAdmin = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Second Admin',
        email: 'second-admin@gmail.com',
        password: 'password123',
        role: 'admin',
      },
    })
    assert.equal(noSecondAdmin.status, 403)

    // A technician needs NO typed ID: the system allots TECH-1001,
    // then TECH-1002 for the next one — and no Student ID either.
    const autoTech1 = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Auto Tech One',
        email: 'auto-tech1@gmail.com',
        password: 'password123',
        role: 'technician',
        department: 'Electrical',
      },
    })
    assert.equal(autoTech1.status, 201, JSON.stringify(autoTech1.data))
    assert.equal(autoTech1.data.user.role, 'technician')
    assert.match(autoTech1.data.user.staffId, /^TECH-\d+$/)
    assert.equal(autoTech1.data.user.studentStaffId, null)
    assert.equal(autoTech1.data.user.isVerified, true)

    const autoTech2 = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Auto Tech Two',
        email: 'auto-tech2@gmail.com',
        password: 'password123',
        role: 'technician',
        department: 'Electrical',
      },
    })
    assert.equal(autoTech2.status, 201, JSON.stringify(autoTech2.data))
    assert.match(autoTech2.data.user.staffId, /^TECH-\d+$/)
    assert.notEqual(autoTech2.data.user.staffId, autoTech1.data.user.staffId)

    // A supplied Staff ID still works (e.g. migrating an existing roster)
    const tech = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Real Technician',
        email: 'real-tech@gmail.com',
        password: 'password123',
        role: 'technician',
        staffId: 'TECH-100',
        department: 'Electrical',
      },
    })
    assert.equal(tech.status, 201, JSON.stringify(tech.data))
    assert.equal(tech.data.user.role, 'technician')
    assert.equal(tech.data.user.staffId, 'TECH-100')
    assert.equal(tech.data.user.studentStaffId, null)
    assert.equal(tech.data.user.isVerified, true)

    // The new technician can log in and reach the technician portal
    const techLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-tech@gmail.com', password: 'password123' },
    })
    assert.equal(techLogin.status, 200)
    assert.equal(techLogin.data.user.role, 'technician')
    const rbacTech = await api('/api/rbac/technician', { token: techLogin.data.token })
    assert.equal(rbacTech.status, 200)

    // A manager is created the same way — the system allots MGR-1001
    const manager = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Auto Manager',
        email: 'auto-manager@gmail.com',
        password: 'password123',
        role: 'manager',
        department: 'Campus Administration',
      },
    })
    assert.equal(manager.status, 201, JSON.stringify(manager.data))
    assert.equal(manager.data.user.role, 'manager')
    assert.equal(manager.data.user.staffId, 'MGR-1001')
    assert.equal(manager.data.user.studentStaffId, null)

    // A supplied Employee ID still works too
    const legacyManager = await api('/api/rbac/users', {
      method: 'POST',
      token: admin.token,
      body: {
        fullName: 'Real Manager',
        email: 'real-manager@gmail.com',
        password: 'password123',
        role: 'manager',
        staffId: 'EMP-200',
        department: 'Campus Administration',
      },
    })
    assert.equal(legacyManager.status, 201, JSON.stringify(legacyManager.data))
    assert.equal(legacyManager.data.user.staffId, 'EMP-200')

    const managerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-manager@gmail.com', password: 'password123', portal: 'manager', managerId: 'EMP-200' },
    })
    assert.equal(managerLogin.status, 200)
    assert.equal(managerLogin.data.user.role, 'manager')
    const rbacManager = await api('/api/rbac/manager', { token: managerLogin.data.token })
    assert.equal(rbacManager.status, 200)
  })

  it('login returns the role and Staff/Student ID the portal check needs', async () => {
    // The login page enforces the picked portal against the account's
    // real role, and optionally checks an entered Staff ID — both need
    // to be in the login response. The staff accounts were created by
    // the previous test (TECH-1001/1002, TECH-100, MGR-1001, EMP-200).
    const techLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-tech@gmail.com', password: 'password123' },
    })
    assert.equal(techLogin.status, 200)
    assert.equal(techLogin.data.user.role, 'technician')
    assert.equal(techLogin.data.user.staffId, 'TECH-100')
    assert.equal(techLogin.data.user.studentStaffId, null)

    const managerLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-manager@gmail.com', password: 'password123', portal: 'manager', managerId: 'EMP-200' },
    })
    assert.equal(managerLogin.status, 200)
    assert.equal(managerLogin.data.user.role, 'manager')
    assert.equal(managerLogin.data.user.staffId, 'EMP-200')
    assert.equal(managerLogin.data.user.studentStaffId, null)

    // A student login carries a Student ID and no Staff ID — so a
    // Technician-portal check against it must fail in the browser.
    const student = await registerAndLogin({
      fullName: 'Portal Student',
      email: 'portal-student@gmail.com',
      password: 'password123',
    })
    assert.equal(student.user.role, 'user')
    assert.ok(student.user.studentStaffId)
    assert.equal(student.user.staffId, null)
  })

  it('technician/manager tokens only open their own role routes', async () => {
    const tech = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-tech@gmail.com', password: 'password123' },
    })
    assert.equal(tech.status, 200)
    assert.equal((await api('/api/rbac/technician', { token: tech.data.token })).status, 200)
    assert.equal((await api('/api/rbac/manager', { token: tech.data.token })).status, 403)
    assert.equal((await api('/api/rbac/admin', { token: tech.data.token })).status, 403)
    // Technician cannot create privileged accounts
    const techCreates = await api('/api/rbac/users', {
      method: 'POST',
      token: tech.data.token,
      body: {
        fullName: 'Tech Made',
        email: 'tech-made@gmail.com',
        password: 'password123',
        role: 'technician',
        department: 'Electrical',
      },
    })
    assert.equal(techCreates.status, 403)

    const mgr = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'real-manager@gmail.com', password: 'password123', portal: 'manager', managerId: 'EMP-200' },
    })
    assert.equal(mgr.status, 200)
    assert.equal((await api('/api/rbac/manager', { token: mgr.data.token })).status, 200)
    assert.equal((await api('/api/rbac/technician', { token: mgr.data.token })).status, 403)
    assert.equal((await api('/api/rbac/admin', { token: mgr.data.token })).status, 403)
  })

  it('does not log in a manager/technician who does not exist', async () => {
    const ghost = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'no-such-manager@gmail.com', password: 'password123' },
    })
    assert.equal(ghost.status, 401)
    assert.ok(!ghost.data?.token)
  })

  it('rejects invalid UUIDs and unknown routes', async () => {
    const { token } = await registerAndLogin({
      fullName: 'UUID User',
      email: 'uuid@gmail.com',
      password: 'password123',
    })
    const badId = await api('/api/complaints/not-a-uuid', { token })
    assert.equal(badId.status, 400)

    const unknown = await api('/api/does-not-exist', { token })
    assert.equal(unknown.status, 404)
    assert.equal(unknown.data.success, false)
  })

  it('admin can edit, deactivate, reactivate and delete non-admin users', async () => {
    const admin = await registerAndLogin({
      fullName: 'Manage Admin', email: 'manage-admin@gmail.com', password: 'password123', role: 'admin',
    })
    const student = await registerAndLogin({
      fullName: 'Manage Student', email: 'manage-student@gmail.com', password: 'password123',
    })
    const edited = await api(`/api/rbac/users/${student.user.id}`, {
      method: 'PATCH', token: admin.token,
      body: { fullName: 'Managed Student', phone: '03001234567', department: 'Science Laboratories', studentStaffId: '240999' },
    })
    assert.equal(edited.status, 200, JSON.stringify(edited.data))
    assert.equal(edited.data.user.fullName, 'Managed Student')
    assert.equal(edited.data.user.studentStaffId, '240999')

    const off = await api(`/api/rbac/users/${student.user.id}`, {
      method: 'PATCH', token: admin.token, body: { isActive: false },
    })
    assert.equal(off.status, 200)
    assert.equal(off.data.user.isActive, false)
    const blocked = await api('/api/auth/login', {
      method: 'POST', body: { email: 'manage-student@gmail.com', password: 'password123' },
    })
    assert.equal(blocked.status, 403)

    const on = await api(`/api/rbac/users/${student.user.id}`, {
      method: 'PATCH', token: admin.token, body: { isActive: true },
    })
    assert.equal(on.status, 200)

    const protectedAdmin = await api(`/api/rbac/users/${admin.user.id}`, {
      method: 'DELETE', token: admin.token,
    })
    assert.equal(protectedAdmin.status, 403)

    const deleted = await api(`/api/rbac/users/${student.user.id}`, {
      method: 'DELETE', token: admin.token,
    })
    assert.equal(deleted.status, 200, JSON.stringify(deleted.data))
    const gone = await api('/api/auth/login', {
      method: 'POST', body: { email: 'manage-student@gmail.com', password: 'password123' },
    })
    assert.equal(gone.status, 401)
  })

  it('google sign-in: 400 without credential, 503 unconfigured, creates then reuses a user account', async () => {
    const missing = await api('/api/auth/google', { method: 'POST', body: {} })
    assert.equal(missing.status, 400)

    const savedClientId = process.env.GOOGLE_CLIENT_ID
    delete process.env.GOOGLE_CLIENT_ID
    const unconfigured = await api('/api/auth/google', {
      method: 'POST', body: { credential: 'fake-id-token', portal: 'user' },
    })
    assert.equal(unconfigured.status, 503)

    // Mock Google's tokeninfo endpoint (the server runs in this same
    // process); all other fetches go to the real implementation.
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id'
    const realFetch = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith('https://oauth2.googleapis.com/tokeninfo')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            aud: 'test-google-client-id',
            iss: 'https://accounts.google.com',
            exp: String(Math.floor(Date.now() / 1000) + 3600),
            email: 'google.student@gmail.com',
            email_verified: 'true',
            name: 'Google Student',
            picture: 'https://example.com/avatar.png',
          }),
        }
      }
      return realFetch(url, options)
    }
    try {
      // New Google email on a staff portal: refused, nothing created.
      const wrongPortal = await api('/api/auth/google', {
        method: 'POST', body: { credential: 'fake-id-token', portal: 'admin' },
      })
      assert.equal(wrongPortal.status, 403)

      const first = await api('/api/auth/google', {
        method: 'POST', body: { credential: 'fake-id-token', portal: 'user' },
      })
      assert.equal(first.status, 200, JSON.stringify(first.data))
      assert.equal(first.data.isNewUser, true)
      assert.equal(first.data.user.role, 'user')
      assert.equal(first.data.user.email, 'google.student@gmail.com')
      assert.equal(first.data.user.studentStaffId, null)
      assert.ok(first.data.token)

      const second = await api('/api/auth/google', {
        method: 'POST', body: { credential: 'fake-id-token', portal: 'user' },
      })
      assert.equal(second.status, 200)
      assert.equal(second.data.isNewUser, false)
      assert.equal(second.data.user.id, first.data.user.id)
    } finally {
      globalThis.fetch = realFetch
      if (savedClientId === undefined) delete process.env.GOOGLE_CLIENT_ID
      else process.env.GOOGLE_CLIENT_ID = savedClientId
    }
  })
  it('admin remarks: only admin appends, validation, student can read them', async () => {
    const student = await registerAndLogin({
      fullName: 'Remark Student', email: 'remark-student@gmail.com', password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Remark Admin', email: 'remark-admin@gmail.com', password: 'password123', role: 'admin',
    })
    const created = await api('/api/complaints', {
      method: 'POST', token: student.token,
      body: {
        title: 'Projector not working',
        description: 'The projector in the lecture hall shows no display.',
        category: 'IT Support', location: 'Block A, Hall 2', priority: 'medium', phone: '03001234567',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    const complaintId = created.data.complaint._id
    assert.deepEqual(created.data.complaint.adminRemarks, [])

    const forbidden = await api(`/api/complaints/${complaintId}/remarks`, {
      method: 'POST', token: student.token, body: { text: 'Student remark attempt' },
    })
    assert.equal(forbidden.status, 403)

    const tooShort = await api(`/api/complaints/${complaintId}/remarks`, {
      method: 'POST', token: admin.token, body: { text: 'ok' },
    })
    assert.equal(tooShort.status, 400)
    assert.ok(tooShort.data.errors.text)

    const first = await api(`/api/complaints/${complaintId}/remarks`, {
      method: 'POST', token: admin.token,
      body: { text: 'Technician will visit tomorrow morning.' },
    })
    assert.equal(first.status, 201, JSON.stringify(first.data))
    assert.equal(first.data.complaint.adminRemarks.length, 1)
    assert.equal(first.data.complaint.adminRemarks[0].author, 'Remark Admin')
    assert.equal(first.data.complaint.adminRemarks[0].authorId, admin.user._id)
    assert.ok(first.data.complaint.adminRemarks[0].id)
    assert.ok(first.data.complaint.adminRemarks[0].createdAt)

    const second = await api(`/api/complaints/${complaintId}/remarks`, {
      method: 'POST', token: admin.token, body: { text: 'Spare projector arranged meanwhile.' },
    })
    assert.equal(second.status, 201)
    assert.equal(second.data.complaint.adminRemarks.length, 2)

    // The student reads the remarks on their own complaint.
    const seen = await api(`/api/complaints/${complaintId}`, { token: student.token })
    assert.equal(seen.status, 200)
    assert.equal(seen.data.complaint.adminRemarks.length, 2)
    assert.equal(seen.data.complaint.adminRemarks[1].text, 'Spare projector arranged meanwhile.')

    const missing = await api('/api/complaints/11111111-1111-4111-8111-111111111111/remarks', {
      method: 'POST', token: admin.token, body: { text: 'Valid remark text' },
    })
    assert.equal(missing.status, 404)
    const badId = await api('/api/complaints/not-a-uuid/remarks', {
      method: 'POST', token: admin.token, body: { text: 'Valid remark text' },
    })
    assert.equal(badId.status, 400)
  })

  it('feedback review: admin note and reviewed flag persist', async () => {
    const student = await registerAndLogin({
      fullName: 'Review Student', email: 'review-student@gmail.com', password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Review Admin', email: 'review-admin@gmail.com', password: 'password123', role: 'admin',
    })
    const created = await api('/api/complaints', {
      method: 'POST', token: student.token,
      body: {
        title: 'Water cooler leaking',
        description: 'Water is pooling under the cooler near the stairs.',
        category: 'Plumbing', location: 'Block C, Ground Floor', priority: 'low', phone: '03001234567',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    const complaintId = created.data.complaint._id
    await query("UPDATE complaints SET status = 'resolved' WHERE id = $1", [complaintId])

    const feedback = await api('/api/feedback', {
      method: 'POST', token: student.token,
      body: { complaint: complaintId, rating: 4, comments: 'Fixed the same day.' },
    })
    assert.equal(feedback.status, 201, JSON.stringify(feedback.data))
    const feedbackId = feedback.data.feedback._id
    assert.equal(feedback.data.feedback.adminNote, '')
    assert.equal(feedback.data.feedback.reviewed, false)

    const forbidden = await api(`/api/feedback/${feedbackId}/review`, {
      method: 'PATCH', token: student.token, body: { adminNote: 'Nope', reviewed: true },
    })
    assert.equal(forbidden.status, 403)

    const badType = await api(`/api/feedback/${feedbackId}/review`, {
      method: 'PATCH', token: admin.token, body: { reviewed: 'yes' },
    })
    assert.equal(badType.status, 400)

    const reviewed = await api(`/api/feedback/${feedbackId}/review`, {
      method: 'PATCH', token: admin.token,
      body: { adminNote: 'Verified with plumbing team.', reviewed: true },
    })
    assert.equal(reviewed.status, 200, JSON.stringify(reviewed.data))
    assert.equal(reviewed.data.feedback.adminNote, 'Verified with plumbing team.')
    assert.equal(reviewed.data.feedback.reviewed, true)

    const list = await api('/api/feedback?limit=100', { token: admin.token })
    assert.equal(list.status, 200)
    const stored = list.data.feedback.find((item) => item._id === feedbackId)
    assert.ok(stored)
    assert.equal(stored.adminNote, 'Verified with plumbing team.')
    assert.equal(stored.reviewed, true)

    const missing = await api('/api/feedback/11111111-1111-4111-8111-111111111111/review', {
      method: 'PATCH', token: admin.token, body: { reviewed: true },
    })
    assert.equal(missing.status, 404)
  })

  it('system settings: admin saves and loads, others are rejected', async () => {
    const student = await registerAndLogin({
      fullName: 'Settings Student', email: 'settings-student@gmail.com', password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Settings Admin', email: 'settings-admin@gmail.com', password: 'password123', role: 'admin',
    })

    assert.equal((await api('/api/settings', { token: student.token })).status, 403)
    assert.equal(
      (await api('/api/settings', { method: 'PUT', token: student.token, body: { settings: {} } })).status,
      403
    )

    const initial = await api('/api/settings', { token: admin.token })
    assert.equal(initial.status, 200, JSON.stringify(initial.data))
    assert.equal(typeof initial.data.settings, 'object')

    const saved = await api('/api/settings', {
      method: 'PUT', token: admin.token,
      body: {
        settings: {
          appName: 'FixIt Test Portal',
          supportEmail: 'help@gmail.com',
          compactTableView: true,
          complaintCategories: ['Electrical', 'Plumbing'],
        },
      },
    })
    assert.equal(saved.status, 200, JSON.stringify(saved.data))
    assert.equal(saved.data.settings.appName, 'FixIt Test Portal')

    const loaded = await api('/api/settings', { token: admin.token })
    assert.equal(loaded.status, 200)
    assert.equal(loaded.data.settings.appName, 'FixIt Test Portal')
    assert.equal(loaded.data.settings.compactTableView, true)
    assert.deepEqual(loaded.data.settings.complaintCategories, ['Electrical', 'Plumbing'])
    assert.ok(loaded.data.updatedAt)

    const notObject = await api('/api/settings', {
      method: 'PUT', token: admin.token, body: { settings: 'not-an-object' },
    })
    // A bare non-object body is rejected; {settings: <string>} is not a
    // settings object either, so it must not be stored.
    assert.equal(notObject.status, 400)

    const tooBig = await api('/api/settings', {
      method: 'PUT', token: admin.token,
      body: { settings: { systemDescription: 'x'.repeat(21000) } },
    })
    assert.equal(tooBig.status, 400)
  })

  it('contact messages: public submit stores, admin lists, validation enforced', async () => {
    const student = await registerAndLogin({
      fullName: 'Contact Student', email: 'contact-student@gmail.com', password: 'password123',
    })
    const admin = await registerAndLogin({
      fullName: 'Contact Admin', email: 'contact-admin@gmail.com', password: 'password123', role: 'admin',
    })

    const invalid = await api('/api/contact', {
      method: 'POST',
      body: { fullName: 'A', email: 'not-an-email', subject: 'Hi', message: 'short' },
    })
    assert.equal(invalid.status, 400)
    assert.ok(invalid.data.errors.email)
    assert.ok(invalid.data.errors.message)

    const subject = `Library wifi question ${Date.now()}`
    const submitted = await api('/api/contact', {
      method: 'POST',
      body: {
        fullName: 'Visitor One',
        email: 'visitor.one@gmail.com',
        subject,
        message: 'The library wifi keeps disconnecting on the second floor.',
      },
    })
    assert.equal(submitted.status, 201, JSON.stringify(submitted.data))
    assert.equal(submitted.data.contactMessage.subject, subject)

    assert.equal((await api('/api/contact')).status, 401)
    assert.equal((await api('/api/contact', { token: student.token })).status, 403)

    const list = await api('/api/contact', { token: admin.token })
    assert.equal(list.status, 200, JSON.stringify(list.data))
    assert.ok(list.data.count >= 1)
    assert.equal(list.data.messages[0].subject, subject)
    assert.equal(list.data.messages[0].fullName, 'Visitor One')
    assert.equal(list.data.messages[0].email, 'visitor.one@gmail.com')
  })

  it('owner admin: only owner creates/manages admins, owner untouchable', async () => {
    // Owner = Waleed Abdullah default OWNER_EMAIL. Registered as user,
    // promoted by SQL like the live seed (public register stays user-only).
    const owner = await registerAndLogin({
      fullName: 'Waleed Abdullah',
      email: 'waleed03149763195@gmail.com',
      password: 'password123',
      role: 'admin',
    })
    assert.equal(owner.user.isOwner, true)
    const me = await api('/api/auth/me', { token: owner.token })
    assert.equal(me.status, 200)
    assert.equal(me.data.user.isOwner, true)

    // Owner creates a new admin: gmail compulsory, ADM- ID allotted,
    // password defaults to first name + 1234 when not supplied.
    const nonGmail = await api('/api/rbac/users', {
      method: 'POST', token: owner.token,
      body: { fullName: 'Helper Admin', email: 'helper@campus.edu', role: 'admin' },
    })
    assert.equal(nonGmail.status, 400)
    const created = await api('/api/rbac/users', {
      method: 'POST', token: owner.token,
      body: { fullName: 'Helper Admin', email: 'helper.admin@gmail.com', role: 'admin' },
    })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.user.role, 'admin')
    assert.match(created.data.user.staffId, /^ADM-\d+$/)
    assert.equal(created.data.user.isOwner, false)
    const helperId = created.data.user.id

    // New admin logs in (default password helper1234) to admin portal.
    const helperLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'helper.admin@gmail.com', password: 'helper1234' },
    })
    assert.equal(helperLogin.status, 200, JSON.stringify(helperLogin.data))
    assert.equal(helperLogin.data.user.role, 'admin')
    assert.equal(helperLogin.data.user.isOwner, false)
    const helperToken = helperLogin.data.token
    assert.equal((await api('/api/rbac/admin', { token: helperToken })).status, 200)

    // List shows owner flag on Waleed only.
    const list = await api('/api/rbac/users?role=admin', { token: helperToken })
    assert.equal(list.status, 200)
    const ownerRow = list.data.users.find((u) => u.email === 'waleed03149763195@gmail.com')
    assert.equal(ownerRow.isOwner, true)

    // New admin CANNOT create admins, nor edit/deactivate/delete owner,
    // nor manage other admins (incl. self).
    assert.equal((await api('/api/rbac/users', {
      method: 'POST', token: helperToken,
      body: { fullName: 'Third Admin', email: 'third.admin@gmail.com', role: 'admin' },
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${owner.user.id}`, {
      method: 'PATCH', token: helperToken, body: { fullName: 'Hacked Name' },
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${owner.user.id}`, {
      method: 'PATCH', token: helperToken, body: { isActive: false },
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${owner.user.id}`, {
      method: 'DELETE', token: helperToken,
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${helperId}`, {
      method: 'DELETE', token: helperToken,
    })).status, 403)

    // Owner cannot edit/deactivate/delete self via Manage Users either,
    // but own profile still works.
    assert.equal((await api(`/api/rbac/users/${owner.user.id}`, {
      method: 'PATCH', token: owner.token, body: { isActive: false },
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${owner.user.id}`, {
      method: 'DELETE', token: owner.token,
    })).status, 403)
    assert.equal((await api('/api/auth/me', {
      method: 'PATCH', token: owner.token, body: { phone: '03149763195' },
    })).status, 200)

    // Owner edits, deactivates (login blocked), reactivates, deletes helper.
    const edited = await api(`/api/rbac/users/${helperId}`, {
      method: 'PATCH', token: owner.token,
      body: { fullName: 'Helper Admin Updated', department: 'Campus Administration' },
    })
    assert.equal(edited.status, 200, JSON.stringify(edited.data))
    assert.equal(edited.data.user.fullName, 'Helper Admin Updated')
    assert.equal((await api(`/api/rbac/users/${helperId}`, {
      method: 'PATCH', token: owner.token, body: { isActive: false },
    })).status, 200)
    assert.equal((await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'helper.admin@gmail.com', password: 'helper1234' },
    })).status, 403)
    assert.equal((await api(`/api/rbac/users/${helperId}`, {
      method: 'PATCH', token: owner.token, body: { isActive: true },
    })).status, 200)
    assert.equal((await api(`/api/rbac/users/${helperId}`, {
      method: 'DELETE', token: owner.token,
    })).status, 200)
    assert.equal((await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'helper.admin@gmail.com', password: 'helper1234' },
    })).status, 401)

    // Public registration still user-only.
    const pub = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Sneaky Owner', email: 'sneaky.owner@gmail.com',
        password: 'password123', role: 'admin', studentStaffId: '240999',
      },
    })
    assert.equal(pub.status, 400)
  })


  it('manager complaints overview is scoped to own department only', async () => {
    // Two students in different departments, one complaint each.
    const csStudent = await registerAndLogin({
      fullName: 'CS Student', email: 'cs.student.scope@gmail.com',
      password: 'password123', role: 'user',
    })
    await query("UPDATE users SET department = 'Computer Science' WHERE email = $1",
      ['cs.student.scope@gmail.com'])
    const eeStudent = await registerAndLogin({
      fullName: 'EE Student', email: 'ee.student.scope@gmail.com',
      password: 'password123', role: 'user',
    })
    await query("UPDATE users SET department = 'Electrical Engineering' WHERE email = $1",
      ['ee.student.scope@gmail.com'])

    const mk = (token, title) => api('/api/complaints', {
      method: 'POST', token,
      body: {
        title, description: 'Scoped overview test complaint description.',
        category: 'Electrical', location: 'Block A', priority: 'high',
        phone: '03001234567',
      },
    })
    const csComplaint = await mk(csStudent.token, 'CS scoped complaint')
    const eeComplaint = await mk(eeStudent.token, 'EE scoped complaint')
    assert.equal(csComplaint.status, 201, JSON.stringify(csComplaint.data))
    assert.equal(eeComplaint.status, 201, JSON.stringify(eeComplaint.data))

    const manager = await registerAndLogin({
      fullName: 'CS Manager', email: 'cs.manager.scope@gmail.com',
      password: 'password123', role: 'manager',
    })
    await query("UPDATE users SET department = 'Computer Science' WHERE email = $1",
      ['cs.manager.scope@gmail.com'])

    const list = await api('/api/complaints', { token: manager.token })
    assert.equal(list.status, 200)
    assert.equal(list.data.department, 'Computer Science')
    const titles = list.data.complaints.map((c) => c.title)
    assert.ok(titles.includes('CS scoped complaint'))
    assert.ok(!titles.includes('EE scoped complaint'))
    assert.ok(list.data.complaints.every(
      (c) => (c.createdBy?.department || '') === 'Computer Science'))

    const ownDetail = await api(
      `/api/complaints/${csComplaint.data.complaint.id}`, { token: manager.token })
    assert.equal(ownDetail.status, 200)
    const otherDetail = await api(
      `/api/complaints/${eeComplaint.data.complaint.id}`, { token: manager.token })
    assert.equal(otherDetail.status, 403)

    // Manager assign scope is covered by the team test below; admin-only
    // edit/delete stay forbidden for managers.
    assert.equal((await api(
      `/api/complaints/${csComplaint.data.complaint.id}`,
      { method: 'PATCH', token: manager.token, body: { status: 'approved' } }
    )).status, 403)
    assert.equal((await api(
      `/api/complaints/${csComplaint.data.complaint.id}`,
      { method: 'DELETE', token: manager.token }
    )).status, 403)

    // Reports are department-scoped for managers too.
    const report = await api('/api/reports/complaints', { token: manager.token })
    assert.equal(report.status, 200)
    assert.deepEqual(
      report.data.report.byDepartment.map((d) => d.department),
      ['Computer Science'])
    const overview = await api('/api/reports/overview', { token: manager.token })
    assert.equal(overview.status, 200)
    assert.equal(overview.data.overview.totalComplaints, list.data.count)
  })

  it('manager ID login, team scope and assign duties', async () => {
    // Manager login: correct ID passes, missing/wrong ID fails.
    const mgr = await registerAndLogin({
      fullName: 'Team Manager', email: 'team.manager@gmail.com',
      password: 'password123', role: 'manager',
    })
    await query("UPDATE users SET department = 'Computer Science' WHERE email = $1",
      ['team.manager@gmail.com'])
    const mgrId = mgr.user.staffId
    assert.ok(mgrId)
    const missing = await api('/api/auth/login', { method: 'POST',
      body: { email: 'team.manager@gmail.com', password: 'password123', portal: 'manager' } })
    assert.equal(missing.status, 401)
    assert.match(missing.data.message, /Manager ID is required/)
    const wrong = await api('/api/auth/login', { method: 'POST',
      body: { email: 'team.manager@gmail.com', password: 'password123', portal: 'manager', managerId: 'MGR-9999' } })
    assert.equal(wrong.status, 401)
    assert.match(wrong.data.message, /Invalid Manager ID/)
    const good = await api('/api/auth/login', { method: 'POST',
      body: { email: 'team.manager@gmail.com', password: 'password123', portal: 'manager', managerId: mgrId } })
    assert.equal(good.status, 200)
    const mgrToken = good.data.token
    const mgrDbId = good.data.user.id

    // A student entering a Manager ID cannot open manager pages.
    const student = await registerAndLogin({
      fullName: 'Team Student', email: 'team.student@gmail.com', password: 'password123',
    })
    await query("UPDATE users SET department = 'Computer Science' WHERE email = $1",
      ['team.student@gmail.com'])
    assert.equal((await api('/api/manager/team', { token: student.token })).status, 403)
    const studentAsManager = await api('/api/auth/login', { method: 'POST',
      body: { email: 'team.student@gmail.com', password: 'password123', portal: 'manager', managerId: mgrId } })
    assert.equal(studentAsManager.status, 403)

    // Own technician + another manager's technician.
    const ownTech = await registerAndLogin({
      fullName: 'Own Tech', email: 'own.tech@gmail.com', password: 'password123', role: 'technician',
    })
    await query('UPDATE users SET department = $1, manager_id = $2 WHERE email = $3',
      ['Computer Science', mgrDbId, 'own.tech@gmail.com'])
    const otherMgr = await registerAndLogin({
      fullName: 'Other Manager', email: 'other.manager@gmail.com', password: 'password123', role: 'manager',
    })
    const otherTech = await registerAndLogin({
      fullName: 'Other Tech', email: 'other.tech@gmail.com', password: 'password123', role: 'technician',
    })
    await query('UPDATE users SET manager_id = $1 WHERE email = $2',
      [otherMgr.user.id, 'other.tech@gmail.com'])

    const team = await api('/api/manager/team', { token: mgrToken })
    assert.equal(team.status, 200)
    assert.deepEqual(team.data.technicians.map((x) => x.email), ['own.tech@gmail.com'])
    assert.equal((await api(`/api/manager/team/${otherTech.user.id}`, { token: mgrToken })).status, 403)

    // Complaint in manager department; assign own tech OK, other tech 403.
    const complaint = await api('/api/complaints', { method: 'POST', token: student.token,
      body: { title: 'Team assign complaint', description: 'Manager team assignment test complaint.',
        category: 'Internet/Network', location: 'Lab 1', priority: 'high', phone: '03001234567' } })
    assert.equal(complaint.status, 201, JSON.stringify(complaint.data))
    const cid = complaint.data.complaint.id
    assert.equal((await api(`/api/complaints/${cid}/assign`, { method: 'PATCH', token: mgrToken,
      body: { technicianId: otherTech.user.id } })).status, 403)
    const assigned = await api(`/api/complaints/${cid}/assign`, { method: 'PATCH', token: mgrToken,
      body: { technicianId: ownTech.user.id } })
    assert.equal(assigned.status, 200, JSON.stringify(assigned.data))
    assert.equal(assigned.data.complaint.status, 'assigned')

    // Technician sees the duty and updates status; performance reflects it.
    const tasks = await api('/api/tasks/my', { token: ownTech.token })
    assert.equal(tasks.status, 200)
    assert.ok(JSON.stringify(tasks.data).includes('Team assign complaint'))
    const started = await api(`/api/tasks/${cid}/status`, { method: 'PATCH', token: ownTech.token,
      body: { status: 'in-progress' } })
    assert.equal(started.status, 200, JSON.stringify(started.data))
    const perf = await api('/api/manager/performance', { token: mgrToken })
    assert.equal(perf.status, 200)
    assert.equal(perf.data.summary.totalTechnicians, 1)
    assert.ok(perf.data.summary.inProgressTasks >= 1)

    // History + unassign own team duty.
    const history = await api('/api/manager/assignment-history', { token: mgrToken })
    assert.equal(history.status, 200)
    assert.ok(history.data.history.some((h) => h.action === 'assigned'))
    assert.equal((await api(`/api/complaints/${cid}/assign`, { method: 'DELETE', token: mgrToken })).status, 200)
  })

})

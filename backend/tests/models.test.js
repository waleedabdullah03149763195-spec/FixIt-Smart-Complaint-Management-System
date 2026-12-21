import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { describe, it } from 'node:test'
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  toComplaintJSON,
} from '../models/Complaint.js'
import { toFeedbackJSON } from '../models/Feedback.js'
import { isUuid, toIso } from '../models/helpers.js'
import { toNotificationJSON } from '../models/Notification.js'
import {
  USER_ROLES,
  createPasswordResetToken,
  toSafeUser,
  validateUserData,
} from '../models/User.js'

describe('User validation (Postgres model)', () => {
  it('flags bad fullName, email, password, role, studentStaffId and phone', () => {
    const { errors } = validateUserData({
      fullName: 'A',
      email: 'not-an-email',
      password: 'short',
      role: 'superadmin',
      studentStaffId: '12',
      phone: '123',
    })
    assert.ok(errors.fullName)
    assert.ok(errors.email)
    assert.ok(errors.password)
    assert.ok(errors.role)
    assert.ok(errors.studentStaffId)
    assert.ok(errors.phone)
  })

  it('accepts a valid user and knows the four roles', () => {
    assert.deepEqual(USER_ROLES, ['user', 'admin', 'technician', 'manager'])
    const { errors } = validateUserData({
      fullName: 'Test Student',
      email: 'test.user@campus.edu',
      password: 'password123',
      role: 'user',
      studentStaffId: 'STU-001',
      phone: '+92 300 1234567',
    })
    assert.deepEqual(errors, {})
  })

  it('enforces the per-role ID rules: Student ID for users, system-allotted Staff ID for staff', () => {
    // A student needs a Student ID and must not have a Staff ID
    assert.ok(
      validateUserData({
        fullName: 'No Id Student',
        email: 'noid@campus.edu',
        password: 'password123',
        role: 'user',
      }).errors.studentStaffId
    )
    assert.ok(
      validateUserData({
        fullName: 'Student With Staff Id',
        email: 's@campus.edu',
        password: 'password123',
        role: 'user',
        studentStaffId: 'STU-001',
        staffId: 'TECH-001',
      }).errors.staffId
    )
    // Staff IDs are allotted by the system, so a technician/manager
    // without one in the request is valid — but they must still not
    // have a Student ID, and a supplied Staff ID must be valid.
    assert.deepEqual(
      validateUserData({
        fullName: 'Tech No Id Yet',
        email: 't@campus.edu',
        password: 'password123',
        role: 'technician',
      }).errors,
      {}
    )
    assert.deepEqual(
      validateUserData({
        fullName: 'Manager No Id Yet',
        email: 'm@campus.edu',
        password: 'password123',
        role: 'manager',
      }).errors,
      {}
    )
    assert.ok(
      validateUserData({
        fullName: 'Tech With Student Id',
        email: 't2@campus.edu',
        password: 'password123',
        role: 'technician',
        staffId: 'TECH-001',
        studentStaffId: 'STU-001',
      }).errors.studentStaffId
    )
    assert.deepEqual(
      validateUserData({
        fullName: 'Real Technician',
        email: 'tech@campus.edu',
        password: 'password123',
        role: 'technician',
        staffId: 'TECH-101',
      }).errors,
      {}
    )
    assert.deepEqual(
      validateUserData({
        fullName: 'Real Manager',
        email: 'mgr@campus.edu',
        password: 'password123',
        role: 'manager',
        staffId: 'EMP-201',
      }).errors,
      {}
    )
  })

  it('creates a SHA-256 hashed reset token with a ~15 minute expiry', () => {
    const { rawToken, hashedToken, expires } = createPasswordResetToken()
    assert.equal(rawToken.length, 64)
    assert.equal(
      hashedToken,
      crypto.createHash('sha256').update(rawToken).digest('hex')
    )
    const msLeft = new Date(expires).getTime() - Date.now()
    assert.ok(msLeft > 14 * 60 * 1000 && msLeft <= 15 * 60 * 1000)
  })

  it('maps a users row to safe JSON without the password hash', () => {
    const safe = toSafeUser({
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Test Student',
      email: 'test@campus.edu',
      password_hash: 'should-never-leak',
      role: 'user',
      student_staff_id: 'STU-001',
      department: 'Computer Science',
      phone: null,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-02T00:00:00.000Z'),
    })
    assert.equal(safe._id, safe.id)
    assert.equal(safe.fullName, 'Test Student')
    assert.equal(safe.studentStaffId, 'STU-001')
    assert.equal(safe.createdAt, '2026-01-01T00:00:00.000Z')
    assert.ok(!('passwordHash' in safe) && !('password_hash' in safe))
    assert.equal(JSON.parse(JSON.stringify(safe)).passwordHash, undefined)
  })
})

describe('Complaint / Feedback / Notification row mappers', () => {
  it('exposes the complaint enums and maps joined rows', () => {
    assert.deepEqual(COMPLAINT_PRIORITIES, ['low', 'medium', 'high', 'urgent'])
    assert.deepEqual(COMPLAINT_STATUSES, [
      'pending',
      'approved',
      'assigned',
      'in-progress',
      'resolved',
      'rejected',
    ])
    const complaint = toComplaintJSON({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Broken AC',
      description: 'AC is leaking.',
      category: 'HVAC',
      location: 'Lab 204',
      priority: 'high',
      status: 'pending',
      created_by: '11111111-1111-4111-8111-111111111111',
      c_id: '11111111-1111-4111-8111-111111111111',
      c_full_name: 'Student One',
      c_email: 'student1@campus.edu',
      c_role: 'user',
      c_department: 'CS',
      c_student_staff_id: 'STU-001',
      t_id: null,
      admin_remarks: [
        { id: 'r1', author: 'Admin User', text: 'We are on it.', createdAt: '2026-01-01T01:00:00.000Z' },
      ],
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    })
    assert.equal(complaint._id, complaint.id)
    assert.equal(complaint.createdBy.fullName, 'Student One')
    assert.equal(complaint.createdBy.studentStaffId, 'STU-001')
    assert.equal(complaint.assignedTechnician, null)
    assert.equal(complaint.adminRemarks.length, 1)
    assert.equal(complaint.adminRemarks[0].text, 'We are on it.')
  })

  it('maps feedback and notification rows', () => {
    const feedback = toFeedbackJSON({
      id: '33333333-3333-4333-8333-333333333333',
      complaint_id: '22222222-2222-4222-8222-222222222222',
      user_id: '11111111-1111-4111-8111-111111111111',
      rating: 5,
      comments: 'Great work',
      suggestion: 'Faster response',
      admin_note: 'Checked with the technician.',
      reviewed: true,
      fc_id: '22222222-2222-4222-8222-222222222222',
      fc_title: 'Broken AC',
      fc_category: 'HVAC',
      fc_location: 'Lab 204',
      fc_priority: 'high',
      fc_status: 'resolved',
      fc_created_at: new Date('2026-01-01T00:00:00.000Z'),
      fu_id: '11111111-1111-4111-8111-111111111111',
      fu_full_name: 'Student One',
      fu_email: 'student1@campus.edu',
      fu_role: 'user',
      fu_department: 'CS',
      fu_student_staff_id: 'STU-001',
      created_at: new Date('2026-01-03T00:00:00.000Z'),
      updated_at: new Date('2026-01-03T00:00:00.000Z'),
    })
    assert.equal(feedback.rating, 5)
    assert.equal(feedback.suggestion, 'Faster response')
    assert.equal(feedback.adminNote, 'Checked with the technician.')
    assert.equal(feedback.reviewed, true)
    assert.equal(feedback.complaint.title, 'Broken AC')
    assert.equal(feedback.user.fullName, 'Student One')

    const notification = toNotificationJSON({
      id: '44444444-4444-4444-8444-444444444444',
      recipient_id: '11111111-1111-4111-8111-111111111111',
      type: 'status_updated',
      title: 'Complaint Resolved',
      message: 'Your complaint was resolved.',
      related_complaint_id: '22222222-2222-4222-8222-222222222222',
      rc_id: '22222222-2222-4222-8222-222222222222',
      rc_title: 'Broken AC',
      rc_category: 'HVAC',
      rc_location: 'Lab 204',
      rc_priority: 'high',
      rc_status: 'resolved',
      is_read: false,
      created_at: new Date('2026-01-03T00:00:00.000Z'),
      updated_at: new Date('2026-01-03T00:00:00.000Z'),
    })
    assert.equal(notification.isRead, false)
    assert.equal(notification.relatedComplaint.title, 'Broken AC')
  })
})

describe('helpers', () => {
  it('validates UUIDs and formats ISO dates', () => {
    assert.equal(isUuid('11111111-1111-4111-8111-111111111111'), true)
    assert.equal(isUuid('not-a-uuid'), false)
    assert.equal(isUuid('123456789012'), false)
    assert.equal(isUuid(null), false)
    assert.equal(toIso(new Date('2026-01-01T00:00:00.000Z')), '2026-01-01T00:00:00.000Z')
    assert.equal(toIso(null), null)
  })
})

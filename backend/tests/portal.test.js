import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  LOGIN_PORTAL_STORAGE_KEY,
  PORTAL_STAFF_ID_PATTERNS,
  normalizePortal,
  portalMismatchMessage,
  staffIdMatches,
  validateStaffIdForPortal,
} from '../../src/utils/portal.js'

// Pure unit tests for the login portal rules. These run without a
// database — the portal lives in the URL (?portal=technician) and is
// enforced in the browser, so its rules must be testable on their own.
describe('login portal rules', () => {
  it('parses the portal param and defaults unknown/missing values to user', () => {
    assert.equal(normalizePortal('technician'), 'technician')
    assert.equal(normalizePortal('ADMIN'), 'admin')
    assert.equal(normalizePortal(' manager '), 'manager')
    assert.equal(normalizePortal('user'), 'user')
    assert.equal(normalizePortal(null), 'user')
    assert.equal(normalizePortal(undefined), 'user')
    assert.equal(normalizePortal(''), 'user')
    assert.equal(normalizePortal('superuser'), 'user')
    assert.equal(normalizePortal('student'), 'user')
  })

  it('keeps the portal key stable for sessionStorage', () => {
    assert.equal(LOGIN_PORTAL_STORAGE_KEY, 'fixit-login-portal')
  })

  it('rejects a student logging in through the Technician portal', () => {
    const message = portalMismatchMessage('technician', 'user')
    assert.match(message, /User account/i)
    assert.match(message, /not a Technician account/i)
    assert.match(message, /Select the User portal/i)
  })

  it('rejects an admin logging in through the Manager portal and vice versa', () => {
    assert.match(portalMismatchMessage('manager', 'admin'), /Admin account/i)
    assert.match(portalMismatchMessage('admin', 'manager'), /Manager account/i)
  })

  it('allows a matching portal (no mismatch message is needed)', () => {
    // The mismatch message is only built when roles differ; a matching
    // pair must still name both roles consistently.
    const message = portalMismatchMessage('technician', 'technician')
    assert.match(message, /Technician account/i)
  })

  it('validates the optional Staff ID field per portal', () => {
    // Blank is fine — the ID is optional, email + password are the login.
    assert.equal(validateStaffIdForPortal('technician', ''), '')
    assert.equal(validateStaffIdForPortal('manager', '   '), '')
    // Correct shapes pass.
    assert.equal(validateStaffIdForPortal('technician', 'TECH-1001'), '')
    assert.equal(validateStaffIdForPortal('technician', 'tech-1001'), '')
    assert.equal(validateStaffIdForPortal('manager', 'MGR-1001'), '')
    // Legacy manager prefix still passes.
    assert.equal(validateStaffIdForPortal('manager', 'EMP-201'), '')
    // Wrong prefix for the portal fails before anything is submitted.
    assert.match(
      validateStaffIdForPortal('technician', 'MGR-1001'),
      /TECH-1001/
    )
    assert.match(
      validateStaffIdForPortal('manager', 'TECH-1001'),
      /MGR-1001/
    )
    assert.match(validateStaffIdForPortal('technician', '1001'), /TECH-1001/)
    // Admin and student portals have no ID field at all.
    assert.equal(validateStaffIdForPortal('admin', 'anything'), '')
    assert.equal(validateStaffIdForPortal('user', 'anything'), '')
    assert.deepEqual(
      Object.keys(PORTAL_STAFF_ID_PATTERNS).sort(),
      ['manager', 'technician']
    )
  })

  it('matches an entered Staff ID against the allotted one, case-insensitively', () => {
    assert.equal(staffIdMatches('TECH-1001', 'tech-1001'), true)
    assert.equal(staffIdMatches('MGR-1002', 'MGR-1002'), true)
    assert.equal(staffIdMatches('TECH-1001', 'TECH-1002'), false)
    assert.equal(staffIdMatches('TECH-1001', 'MGR-1001'), false)
    assert.equal(staffIdMatches(null, 'TECH-1001'), false)
    assert.equal(staffIdMatches('', 'TECH-1001'), false)
    // Blank entry means "do not check" — login proceeds on email/password.
    assert.equal(staffIdMatches('TECH-1001', ''), true)
    assert.equal(staffIdMatches(null, ''), true)
  })
})

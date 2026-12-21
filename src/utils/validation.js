// Shared form validation rules (mirrored in backend/utils/validation.js).
const TYPO_DOMAINS = {
  'gmal.com': 'gmail.com', 'gmal.co': 'gmail.com', 'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com', 'gmaill.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'hotmal.com': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yhaoo.com': 'yahoo.com',
  'outlok.com': 'outlook.com', 'outlook.co': 'outlook.com',
}

export function emailError(raw) {
  const email = String(raw || '').trim().toLowerCase()
  if (!email) return 'Email address is required.'
  if (email.length > 254) return 'Email address cannot exceed 254 characters.'
  const parts = email.split('@')
  if (parts.length !== 2) return 'Enter a complete email address, e.g. name@gmail.com.'
  const [local, domain] = parts
  if (!local || local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return 'Enter a complete email address, e.g. name@gmail.com.'
  }
  const labels = domain.split('.')
  if (labels.length < 2 || labels.some((l) => !l || l.startsWith('-') || l.endsWith('-') || !/^[a-z0-9-]+$/.test(l))) {
    return 'Enter a complete email address, e.g. name@gmail.com.'
  }
  const tld = labels[labels.length - 1]
  if (!/^[a-z]{2,}$/.test(tld)) return 'Email must end with a complete domain like .com or .edu.'
  if (TYPO_DOMAINS[domain]) {
    return `Did you mean ${local}@${TYPO_DOMAINS[domain]}? Please correct the email domain.`
  }
  return ''
}
export const isValidEmail = (v) => !emailError(v)

// New accounts (public registration, admin-created/edited staff) must use
// a @gmail.com address. Login/forgot-password keep using emailError so
// existing non-gmail accounts are never locked out.
export function gmailEmailError(raw) {
  const err = emailError(raw)
  if (err) return err
  const domain = String(raw || '').trim().toLowerCase().split('@')[1]
  return domain === 'gmail.com'
    ? ''
    : 'Only @gmail.com email addresses are allowed.'
}

export function phoneError(raw, { required = true } = {}) {
  const value = String(raw || '').trim()
  if (!value) return required ? 'Phone number is required.' : ''
  if (!/^\+?[\d\s()-]+$/.test(value)) return 'Phone number can only contain digits, spaces and dashes.'
  const digits = value.replace(/\D/g, '')
  const ok =
    (digits.length === 11 && digits.startsWith('03')) ||
    (digits.length === 12 && digits.startsWith('923')) ||
    (value.startsWith('+') && !digits.startsWith('92') && digits.length >= 10 && digits.length <= 15)
  return ok ? '' : 'Enter the complete mobile number — 11 digits starting with 03 (e.g. 03001234567).'
}
export const isValidPhone = (v) => !phoneError(v)

export function nameError(raw) {
  const name = String(raw || '').trim()
  if (!name) return 'Full name is required.'
  if (name.replace(/[^A-Za-z]/g, '').length < 3) return 'Enter the complete name (at least 3 letters).'
  if (name.length > 100) return 'Full name cannot exceed 100 characters.'
  return ''
}

export function studentIdError(raw) {
  const id = String(raw || '').trim()
  if (!id) return 'Student ID is required.'
  if (!/^\d{4,10}$/.test(id)) return 'Student ID must be 4 to 10 digits (numbers only).'
  return ''
}

const COMMON_PASSWORDS = ['password', '12345678', '123456789', 'qwerty123', 'letmein123', 'admin123', 'welcome123']
export function passwordStrength(password = '') {
  const pw = String(password)
  let score = 0
  if (pw.length >= 8) score += 1
  if (pw.length >= 12) score += 1
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1
  if (/\d/.test(pw) && /[A-Za-z]/.test(pw)) score += 1
  if (/[^A-Za-z0-9]/.test(pw)) score += 1
  if (COMMON_PASSWORDS.includes(pw.toLowerCase())) score = Math.min(score, 1)
  const label = !pw ? '' : score <= 2 ? 'Weak' : score === 3 ? 'Medium' : 'Strong'
  const color = label === 'Strong' ? '#16a34a' : label === 'Medium' ? '#f59e0b' : '#dc2626'
  return { score, label, color }
}

export function passwordError(raw) {
  const pw = String(raw || '')
  if (!pw) return 'Password is required.'
  if (pw.length < 8) return 'Password must be at least 8 characters long.'
  if (pw.length > 128) return 'Password cannot exceed 128 characters.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return 'Weak password — use letters and numbers together (e.g. yourname1234).'
  }
  if (COMMON_PASSWORDS.includes(pw.toLowerCase())) return 'This password is too common. Choose a stronger password.'
  return ''
}

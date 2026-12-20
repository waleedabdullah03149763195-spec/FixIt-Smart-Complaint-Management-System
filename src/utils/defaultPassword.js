// Default first password for admin-created staff: first name + 1234
// (e.g. "Ali Raza" -> "ali1234", padded to 8 chars if needed).
// Staff change it themselves from Settings after first sign-in.
export function defaultStaffPassword(fullName = '') {
  const first = fullName.trim().toLowerCase().replace(/[^a-z]/g, ' ').split(/\s+/)[0] || ''
  if (!first) return ''
  let password = `${first}1234`
  while (password.length < 8) password += '5'
  return password
}

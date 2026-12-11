/** Shared helpers for the Postgres models / controllers. */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Postgres ids are UUIDs — this checks that an id has the UUID shape. */
export function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

/** Render a Date / timestamptz value as an ISO string (or null). */
export function toIso(value) {
  if (!value) return null
  if (value instanceof Date) return value.toISOString()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

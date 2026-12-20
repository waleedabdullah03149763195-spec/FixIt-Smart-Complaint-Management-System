// Format dates using the signed-in user's saved preferences
// (language, time zone offset, date format from Settings).
function savedSettings() {
  try {
    const user = JSON.parse(localStorage.getItem('fixit_current_user') || '{}')
    return user?.settings || {}
  } catch {
    return {}
  }
}

function shiftedDate(iso, timeZone) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const match = /^UTC([+-])(\d{2}):(\d{2})$/.exec(timeZone || '')
  if (!match) return date
  const sign = match[1] === '-' ? -1 : 1
  const offsetMinutes = sign * (Number(match[2]) * 60 + Number(match[3]))
  // Shift so UTC getters read as wall-clock time in the chosen zone.
  return new Date(date.getTime() + offsetMinutes * 60_000)
}

export function formatUserDate(iso, { withTime = false } = {}) {
  const settings = savedSettings()
  const date = shiftedDate(iso, settings.timeZone)
  if (!date) return 'Unknown date'
  const pad = (n) => String(n).padStart(2, '0')
  const day = pad(date.getUTCDate())
  const month = pad(date.getUTCMonth() + 1)
  const year = date.getUTCFullYear()
  const format = settings.dateFormat || 'DD/MM/YYYY'
  let text = format
    .replace('YYYY', String(year))
    .replace('MM', month)
    .replace('DD', day)
  if (withTime) {
    text += `, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
  }
  return text
}

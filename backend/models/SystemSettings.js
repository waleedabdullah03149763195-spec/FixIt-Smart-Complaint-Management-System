import { query } from '../config/db.js'
import { toIso } from './helpers.js'

/** The single stored system-settings object ({} until first saved). */
export async function getSystemSettings() {
  const result = await query(
    'SELECT settings, updated_at FROM system_settings WHERE id = 1'
  )
  const row = result.rows[0]
  if (!row) return { settings: {}, updatedAt: null }
  return {
    settings:
      row.settings && typeof row.settings === 'object' && !Array.isArray(row.settings)
        ? row.settings
        : {},
    updatedAt: toIso(row.updated_at),
  }
}

/** Upsert the single system-settings row and return what was stored. */
export async function saveSystemSettings(settings) {
  const result = await query(
    `INSERT INTO system_settings (id, settings, updated_at)
     VALUES (1, $1::jsonb, now())
     ON CONFLICT (id) DO UPDATE
       SET settings = EXCLUDED.settings, updated_at = now()
     RETURNING settings, updated_at`,
    [JSON.stringify(settings)]
  )
  const row = result.rows[0]
  return { settings: row.settings, updatedAt: toIso(row.updated_at) }
}

export default { getSystemSettings, saveSystemSettings }

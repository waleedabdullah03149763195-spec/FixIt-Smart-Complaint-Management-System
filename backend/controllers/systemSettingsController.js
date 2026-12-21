import {
  getSystemSettings,
  saveSystemSettings,
} from '../models/SystemSettings.js'
import { createHttpError } from '../middleware/errorHandler.js'

// The whole settings object is small form data — cap it well below the
// JSON body limit so a runaway payload can never bloat the single row.
const MAX_SETTINGS_BYTES = 20_000
const MAX_SETTINGS_KEYS = 100

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * GET /api/settings
 * Returns the stored system settings (admin only), or {} before the
 * first save — the frontend merges its defaults over this.
 */
export async function getSettings(_req, res, next) {
  try {
    const { settings, updatedAt } = await getSystemSettings()
    return res.status(200).json({ success: true, settings, updatedAt })
  } catch (error) {
    return next(error)
  }
}

/**
 * PUT /api/settings
 * Saves the system settings object (admin only). Accepts either
 * { settings: { ... } } or the settings object itself as the body.
 */
export async function updateSettings(req, res, next) {
  try {
    const body = isPlainObject(req.body) ? req.body : null
    // { settings: {...} } wrapper, or the settings object itself. A
    // wrapper whose settings value is not an object is rejected below.
    const settings = body && 'settings' in body ? body.settings : body

    if (!isPlainObject(settings)) {
      return next(
        createHttpError(400, 'Validation failed.', {
          settings: 'Settings must be an object.',
        })
      )
    }
    if (Object.keys(settings).length > MAX_SETTINGS_KEYS) {
      return next(
        createHttpError(400, 'Validation failed.', {
          settings: `Settings cannot contain more than ${MAX_SETTINGS_KEYS} fields.`,
        })
      )
    }
    if (JSON.stringify(settings).length > MAX_SETTINGS_BYTES) {
      return next(
        createHttpError(400, 'Validation failed.', {
          settings: 'Settings are too large to save.',
        })
      )
    }

    const saved = await saveSystemSettings(settings)
    return res.status(200).json({
      success: true,
      message: 'System settings saved successfully.',
      settings: saved.settings,
      updatedAt: saved.updatedAt,
    })
  } catch (error) {
    return next(error)
  }
}

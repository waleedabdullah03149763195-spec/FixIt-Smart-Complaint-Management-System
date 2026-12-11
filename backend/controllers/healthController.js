import { getDatabaseStatus } from '../config/db.js'

/**
 * GET /api/health
 * Confirms the Express server is running and reports live Postgres state.
 */
export async function getHealthStatus(req, res, next) {
  try {
    const dbStatus = await getDatabaseStatus()

    res.status(200).json({
      success: true,
      message: 'FixIt backend server is running',
      environment: process.env.NODE_ENV || 'development',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    return next(error)
  }
}

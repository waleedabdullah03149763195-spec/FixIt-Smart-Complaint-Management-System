import { query } from '../config/db.js'
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
} from '../models/Complaint.js'
import { createHttpError } from '../middleware/errorHandler.js'

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/

function parseDateRangeQuery(query) {
  const errors = {}
  let startDate = null
  let endDate = null

  if (query.startDate !== undefined && query.startDate !== '') {
    if (typeof query.startDate !== 'string') {
      errors.startDate = 'startDate must be a valid date string.'
    } else {
      const parsed = new Date(query.startDate.trim())
      if (Number.isNaN(parsed.getTime())) {
        errors.startDate = 'startDate is not a valid date.'
      } else {
        startDate = parsed
      }
    }
  }

  if (query.endDate !== undefined && query.endDate !== '') {
    if (typeof query.endDate !== 'string') {
      errors.endDate = 'endDate must be a valid date string.'
    } else {
      const rawEnd = query.endDate.trim()
      const parsed = new Date(rawEnd)
      if (Number.isNaN(parsed.getTime())) {
        errors.endDate = 'endDate is not a valid date.'
      } else {
        if (DATE_ONLY_REGEX.test(rawEnd)) {
          parsed.setUTCHours(23, 59, 59, 999)
        }
        endDate = parsed
      }
    }
  }

  if (startDate && endDate && startDate > endDate) {
    errors.dateRange = 'startDate cannot be after endDate.'
  }

  return { errors, startDate, endDate }
}

/** Build "created_at >= $n AND created_at <= $n" from the parsed range. */
function dateRangeWhere(startDate, endDate, startIndex = 1) {
  const conditions = []
  const params = []
  let i = startIndex
  if (startDate) {
    conditions.push(`created_at >= $${i}`)
    params.push(startDate.toISOString())
    i += 1
  }
  if (endDate) {
    conditions.push(`created_at <= $${i}`)
    params.push(endDate.toISOString())
  }
  return { conditions, params }
}

/**
 * GET /api/reports/overview
 * Returns system-wide complaint, user, feedback, and resolution-time analytics (admin & manager).
 */
export async function getOverviewReport(_req, res, next) {
  try {
    const [statusRows, resolutionRows, userRoleRows, feedbackRows] = await Promise.all([
      query('SELECT status, COUNT(*)::int AS count FROM complaints GROUP BY status'),
      query(
        `SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at))) / 3600 AS avg_hours,
                COUNT(*)::int AS resolved_count
           FROM complaints WHERE status = 'resolved'`
      ),
      query('SELECT role, COUNT(*)::int AS count FROM users GROUP BY role'),
      query(
        'SELECT COUNT(*)::int AS total, AVG(rating)::float AS avg_rating FROM feedback'
      ),
    ])

    const statusCounts = Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s, 0]))
    let totalComplaints = 0
    for (const row of statusRows.rows || []) {
      const count = Number(row?.count) || 0
      totalComplaints += count
      if (row?.status && Object.prototype.hasOwnProperty.call(statusCounts, row.status)) {
        statusCounts[row.status] = count
      }
    }

    let totalUsers = 0
    let totalTechnicians = 0
    for (const row of userRoleRows.rows || []) {
      const count = Number(row?.count) || 0
      totalUsers += count
      if (row?.role === 'technician') {
        totalTechnicians = count
      }
    }

    const feedbackRow = feedbackRows.rows[0] || null
    const totalFeedback = feedbackRow ? Number(feedbackRow.total) || 0 : 0
    const averageFeedbackRating =
      totalFeedback > 0 && typeof feedbackRow.avg_rating === 'number'
        ? Number(feedbackRow.avg_rating.toFixed(2))
        : null

    const resolutionRow = resolutionRows.rows[0] || null
    const averageResolutionTimeHours =
      resolutionRow &&
      resolutionRow.resolved_count > 0 &&
      typeof resolutionRow.avg_hours === 'number' &&
      Number.isFinite(resolutionRow.avg_hours)
        ? Number(resolutionRow.avg_hours.toFixed(2))
        : null

    return res.status(200).json({
      success: true,
      overview: {
        totalComplaints,
        pendingComplaints: statusCounts.pending,
        approvedComplaints: statusCounts.approved,
        assignedComplaints: statusCounts.assigned,
        inProgressComplaints: statusCounts['in-progress'],
        resolvedComplaints: statusCounts.resolved,
        rejectedComplaints: statusCounts.rejected,
        totalUsers,
        totalTechnicians,
        totalFeedback,
        averageFeedbackRating,
        averageResolutionTimeHours,
      },
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/reports/complaints
 * Returns complaints grouped by status, category, priority, and month with optional date range filters.
 */
export async function getComplaintsReport(req, res, next) {
  try {
    const { errors, startDate, endDate } = parseDateRangeQuery(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid date range parameters.', errors))
    }

    const { conditions, params } = dateRangeWhere(startDate, endDate)
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const [byStatusRows, byCategoryRows, byPriorityRows, monthlyRows] =
      await Promise.all([
        query(
          `SELECT status, COUNT(*)::int AS count FROM complaints ${where} GROUP BY status`,
          params
        ),
        query(
          `SELECT category, COUNT(*)::int AS count FROM complaints ${where}
            GROUP BY category ORDER BY count DESC, category ASC`,
          params
        ),
        query(
          `SELECT priority, COUNT(*)::int AS count FROM complaints ${where} GROUP BY priority`,
          params
        ),
        query(
          `SELECT EXTRACT(YEAR FROM created_at)::int AS year,
                  EXTRACT(MONTH FROM created_at)::int AS month,
                  COUNT(*)::int AS count
             FROM complaints ${where}
            GROUP BY year, month ORDER BY year ASC, month ASC`,
          params
        ),
      ])

    const byStatus = Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s, 0]))
    for (const row of byStatusRows.rows || []) {
      if (row?.status && Object.prototype.hasOwnProperty.call(byStatus, row.status)) {
        byStatus[row.status] = Number(row.count) || 0
      }
    }

    const byPriority = Object.fromEntries(COMPLAINT_PRIORITIES.map((p) => [p, 0]))
    for (const row of byPriorityRows.rows || []) {
      if (row?.priority && Object.prototype.hasOwnProperty.call(byPriority, row.priority)) {
        byPriority[row.priority] = Number(row.count) || 0
      }
    }

    const byCategory = (byCategoryRows.rows || []).map((row) => ({
      category: row?.category || 'Uncategorized',
      count: Number(row?.count) || 0,
    }))

    const monthly = (monthlyRows.rows || []).map((row) => {
      const year = row?.year
      const month = row?.month
      const label =
        year && month ? `${year}-${String(month).padStart(2, '0')}` : 'Unknown'
      return {
        year,
        month,
        label,
        count: Number(row?.count) || 0,
      }
    })

    return res.status(200).json({
      success: true,
      filters: {
        startDate: startDate ? startDate.toISOString() : null,
        endDate: endDate ? endDate.toISOString() : null,
      },
      report: {
        byStatus,
        byCategory,
        byPriority,
        monthly,
      },
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/reports/technicians
 * Returns technician workload summaries using safe user fields only (admin & manager).
 */
export async function getTechniciansReport(_req, res, next) {
  try {
    const [techniciansResult, workloadResult] = await Promise.all([
      query(
        `SELECT id, full_name, department FROM users
          WHERE role = 'technician' ORDER BY full_name ASC`
      ),
      query(
        `SELECT assigned_technician AS tech_id,
                COUNT(*)::int AS total_assigned,
                SUM(CASE WHEN status = 'assigned' THEN 1 ELSE 0 END)::int AS assigned_count,
                SUM(CASE WHEN status = 'in-progress' THEN 1 ELSE 0 END)::int AS in_progress_count,
                SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END)::int AS resolved_count
           FROM complaints
          WHERE assigned_technician IS NOT NULL
          GROUP BY assigned_technician`
      ),
    ])

    const statsByTechId = new Map()
    for (const row of workloadResult.rows || []) {
      if (row?.tech_id) {
        statsByTechId.set(row.tech_id, row)
      }
    }

    let totalAssignedComplaints = 0
    let totalInProgressComplaints = 0
    let totalResolvedComplaints = 0

    const technicianReports = (techniciansResult.rows || []).map((tech) => {
      const stats = statsByTechId.get(tech.id)
      const totalAssigned = stats ? Number(stats.total_assigned) || 0 : 0
      const assigned = stats ? Number(stats.assigned_count) || 0 : 0
      const inProgress = stats ? Number(stats.in_progress_count) || 0 : 0
      const resolved = stats ? Number(stats.resolved_count) || 0 : 0

      totalAssignedComplaints += totalAssigned
      totalInProgressComplaints += inProgress
      totalResolvedComplaints += resolved

      return {
        _id: tech.id,
        fullName: tech.full_name,
        department: tech.department || '',
        totalAssigned,
        assignedCount: assigned,
        inProgressCount: inProgress,
        resolvedCount: resolved,
        activeWorkload: assigned + inProgress,
      }
    })

    return res.status(200).json({
      success: true,
      summary: {
        totalTechnicians: technicianReports.length,
        totalAssignedComplaints,
        totalInProgressComplaints,
        totalResolvedComplaints,
      },
      technicians: technicianReports,
    })
  } catch (error) {
    return next(error)
  }
}

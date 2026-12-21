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
 * Manager department scope. Complaints belong to the submitting user's
 * department (users.department — there is no departments table). The
 * backend connects to Supabase PostgreSQL directly, so RLS cannot scope
 * these queries; the restriction is enforced here in every query.
 * Returns a JOIN + WHERE fragment for complaints aliased `c`.
 */
function managerScope(req) {
  if (req.user?.role !== 'manager') return { join: '', where: '', params: [] }
  return {
    join: 'JOIN users cu ON cu.id = c.created_by',
    where: 'LOWER(cu.department) = LOWER($1)',
    params: [(req.user.department || '').trim() || '\u0000none'],
  }
}

function combineWhere(...parts) {
  const present = parts.filter(Boolean)
  return present.length ? `WHERE ${present.join(' AND ')}` : ''
}

/**
 * GET /api/reports/overview
 * Returns system-wide complaint, user, feedback, and resolution-time analytics (admin & manager).
 */
export async function getOverviewReport(req, res, next) {
  const scope = managerScope(req)
  const scopeWhere = combineWhere(scope.where)
  try {
    const [statusRows, resolutionRows, userRoleRows, feedbackRows] = await Promise.all([
      query(`SELECT c.status, COUNT(*)::int AS count FROM complaints c ${scope.join} ${scopeWhere} GROUP BY c.status`, scope.params),
      query(
        `SELECT AVG(EXTRACT(EPOCH FROM (c.updated_at - c.created_at))) / 3600 AS avg_hours,
                COUNT(*)::int AS resolved_count
           FROM complaints c ${scope.join}
           ${combineWhere(scope.where, "c.status = 'resolved'")}`,
        scope.params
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

    const scope = managerScope(req)
    const { conditions, params: dateParams } = dateRangeWhere(
      startDate,
      endDate,
      scope.params.length + 1
    )
    const params = [...scope.params, ...dateParams]
    const where = combineWhere(
      scope.where,
      ...conditions.map((c) => c.replace('created_at', 'c.created_at'))
    )

    const [byStatusRows, byCategoryRows, byPriorityRows, byDepartmentRows, monthlyRows] =
      await Promise.all([
        query(
          `SELECT c.status, COUNT(*)::int AS count FROM complaints c ${scope.join} ${where} GROUP BY c.status`,
          params
        ),
        query(
          `SELECT c.category, COUNT(*)::int AS count FROM complaints c ${scope.join} ${where}
            GROUP BY c.category ORDER BY count DESC, c.category ASC`,
          params
        ),
        query(
          `SELECT c.priority, COUNT(*)::int AS count FROM complaints c ${scope.join} ${where} GROUP BY c.priority`,
          params
        ),
        query(
          `SELECT COALESCE(NULLIF(cu.department, ''), 'Unassigned') AS department,
                  COUNT(*)::int AS count
             FROM complaints c JOIN users cu ON cu.id = c.created_by ${where}
            GROUP BY department ORDER BY count DESC, department ASC`,
          params
        ),
        query(
          `SELECT EXTRACT(YEAR FROM c.created_at)::int AS year,
                  EXTRACT(MONTH FROM c.created_at)::int AS month,
                  COUNT(*)::int AS count
             FROM complaints c ${scope.join} ${where}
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
        byDepartment: (byDepartmentRows.rows || []).map((row) => ({
          department: row?.department || 'Unassigned',
          count: Number(row?.count) || 0,
        })),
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
export async function getTechniciansReport(req, res, next) {
  const scope = managerScope(req)
  const isManager = req.user?.role === 'manager'
  try {
    const [techniciansResult, workloadResult] = await Promise.all([
      query(
        `SELECT id, full_name, department FROM users
          WHERE role = 'technician'
          ${isManager ? 'AND manager_id = $1' : ''}
          ORDER BY full_name ASC`,
        isManager ? [req.user._id] : []
      ),
      query(
        `SELECT c.assigned_technician AS tech_id,
                COUNT(*)::int AS total_assigned,
                SUM(CASE WHEN c.status = 'assigned' THEN 1 ELSE 0 END)::int AS assigned_count,
                SUM(CASE WHEN c.status = 'in-progress' THEN 1 ELSE 0 END)::int AS in_progress_count,
                SUM(CASE WHEN c.status = 'resolved' THEN 1 ELSE 0 END)::int AS resolved_count
           FROM complaints c ${scope.join}
          ${combineWhere(scope.where, 'c.assigned_technician IS NOT NULL')}
          GROUP BY c.assigned_technician`,
        scope.params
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

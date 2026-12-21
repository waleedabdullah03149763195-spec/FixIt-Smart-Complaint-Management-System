import { query } from '../config/db.js'
import { createHttpError } from '../middleware/errorHandler.js'

// Manager team endpoints. A manager's team is strictly the technicians
// whose users.manager_id points at this manager (backfilled from the
// same department when unambiguous; admin can reassign in Manage Users).
// The backend connects to Supabase PostgreSQL directly, so RLS cannot
// scope these queries — every query below is scoped by manager_id /
// department in SQL, which is the enforcement point for this stack.

const TEAM_SELECT = `
  SELECT u.id, u.full_name, u.email, u.staff_id, u.department, u.phone,
         u.is_active, u.settings,
         COUNT(c.id)::int AS total_tasks,
         COUNT(c.id) FILTER (WHERE c.status = 'assigned')::int AS assigned_tasks,
         COUNT(c.id) FILTER (WHERE c.status = 'in-progress')::int AS in_progress_tasks,
         COUNT(c.id) FILTER (WHERE c.status = 'resolved')::int AS resolved_tasks,
         COUNT(c.id) FILTER (WHERE c.status IN ('pending','approved'))::int AS pending_tasks
    FROM users u
    LEFT JOIN complaints c ON c.assigned_technician = u.id
   WHERE u.role = 'technician' AND u.manager_id = $1`

function shapeTechnician(row) {
  const total = row.total_tasks || 0
  const resolved = row.resolved_tasks || 0
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    staffId: row.staff_id,
    department: row.department || '',
    phone: row.phone || null,
    isActive: row.is_active !== false,
    availability:
      (row.settings && typeof row.settings === 'object' && row.settings.availability) ||
      'Available',
    totalTasks: total,
    assignedTasks: row.assigned_tasks || 0,
    inProgressTasks: row.in_progress_tasks || 0,
    pendingTasks: row.pending_tasks || 0,
    resolvedTasks: resolved,
    activeWorkload: (row.assigned_tasks || 0) + (row.in_progress_tasks || 0),
    resolutionRate: total ? Number(((resolved / total) * 100).toFixed(1)) : 0,
  }
}

/** GET /api/manager/team — only this manager's technicians. */
export async function getManagerTeam(req, res, next) {
  try {
    const result = await query(
      `${TEAM_SELECT} GROUP BY u.id ORDER BY u.full_name ASC`,
      [req.user._id]
    )
    const technicians = result.rows.map(shapeTechnician)
    return res.status(200).json({
      success: true,
      count: technicians.length,
      department: req.user.department || '',
      managerId: req.user.staffId || null,
      technicians,
    })
  } catch (error) {
    return next(error)
  }
}

/** GET /api/manager/team/:id — one own-team technician + their tasks. */
export async function getManagerTeamMember(req, res, next) {
  try {
    const result = await query(`${TEAM_SELECT} AND u.id = $2 GROUP BY u.id`, [
      req.user._id,
      req.params.id,
    ])
    if (!result.rows[0]) {
      return next(
        createHttpError(403, 'This technician does not belong to your team.')
      )
    }
    const tasks = await query(
      `SELECT c.id, c.title, c.category, c.priority, c.status, c.location,
              c.created_at, c.updated_at, cu.full_name AS reporter_name,
              cu.department AS reporter_department
         FROM complaints c JOIN users cu ON cu.id = c.created_by
        WHERE c.assigned_technician = $1
        ORDER BY c.created_at DESC LIMIT 50`,
      [req.params.id]
    )
    return res.status(200).json({
      success: true,
      technician: shapeTechnician(result.rows[0]),
      tasks: tasks.rows.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        priority: r.priority,
        status: r.status,
        location: r.location,
        reporterName: r.reporter_name,
        reporterDepartment: r.reporter_department || '',
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

/** GET /api/manager/performance — team performance summary + comparison. */
export async function getManagerPerformance(req, res, next) {
  try {
    const result = await query(
      `${TEAM_SELECT} GROUP BY u.id ORDER BY resolved_tasks DESC, u.full_name ASC`,
      [req.user._id]
    )
    const technicians = result.rows.map(shapeTechnician)
    const sum = (key) => technicians.reduce((a, t) => a + t[key], 0)
    const total = sum('totalTasks')
    const resolved = sum('resolvedTasks')
    return res.status(200).json({
      success: true,
      summary: {
        totalTechnicians: technicians.length,
        totalTasks: total,
        pendingTasks: sum('pendingTasks') + sum('assignedTasks'),
        inProgressTasks: sum('inProgressTasks'),
        resolvedTasks: resolved,
        resolutionRate: total ? Number(((resolved / total) * 100).toFixed(1)) : 0,
      },
      technicians,
    })
  } catch (error) {
    return next(error)
  }
}

/** GET /api/manager/assignment-history — assignments this manager made. */
export async function getAssignmentHistory(req, res, next) {
  try {
    const result = await query(
      `SELECT h.id, h.action, h.created_at, c.id AS complaint_id, c.title,
              c.status, t.full_name AS technician_name, t.staff_id AS technician_staff_id
         FROM assignment_history h
         JOIN complaints c ON c.id = h.complaint_id
         LEFT JOIN users t ON t.id = h.technician_id
        WHERE h.assigned_by = $1
        ORDER BY h.created_at DESC LIMIT 100`,
      [req.user._id]
    )
    return res.status(200).json({
      success: true,
      count: result.rows.length,
      history: result.rows.map((r) => ({
        id: r.id,
        action: r.action,
        complaintId: r.complaint_id,
        complaintTitle: r.title,
        complaintStatus: r.status,
        technicianName: r.technician_name || null,
        technicianStaffId: r.technician_staff_id || null,
        createdAt: r.created_at,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

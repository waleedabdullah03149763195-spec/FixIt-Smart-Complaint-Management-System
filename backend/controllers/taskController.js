import {
  COMPLAINT_STATUSES,
  findComplaintById,
  findComplaints,
  updateComplaintById,
} from '../models/Complaint.js'
import { isUuid } from '../models/helpers.js'
import { createHttpError } from '../middleware/errorHandler.js'
import {
  POPULATE_TECHNICIAN_FIELDS,
  buildComplaintFilterQuery,
} from './complaintController.js'
import { createNotificationsSafe } from './notificationController.js'

const POPULATE_TASK_CREATOR_FIELDS = 'fullName department'

const ALLOWED_TASK_TRANSITIONS = {
  assigned: ['in-progress'],
  'in-progress': ['resolved', 'assigned'],
}

function getAssignedTechnicianId(task) {
  return task.assignedTechnician?._id || task.assignedTechnician || null
}

/**
 * GET /api/tasks/my
 * Returns tasks assigned strictly to the authenticated technician.
 */
export async function getMyTasks(req, res, next) {
  try {
    const { errors, filter } = buildComplaintFilterQuery(req.query)

    if (Object.keys(errors).length > 0) {
      return next(createHttpError(400, 'Invalid filter parameters.', errors))
    }

    const tasks = await findComplaints({
      ...filter,
      assignedTechnician: req.user._id,
    })

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * GET /api/tasks/:id
 * Returns a single task only if it is assigned to the authenticated technician.
 */
export async function getTaskById(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid task ID.'))
    }

    const task = await findComplaintById(id)

    if (!task) {
      return next(createHttpError(404, 'Task not found.'))
    }

    const assignedTechId = getAssignedTechnicianId(task)
    if (!assignedTechId || assignedTechId !== req.user._id) {
      return next(
        createHttpError(
          403,
          'Access denied. You can only access tasks assigned to your account.'
        )
      )
    }

    return res.status(200).json({
      success: true,
      task,
    })
  } catch (error) {
    return next(error)
  }
}

/**
 * PATCH /api/tasks/:id/status
 * Allows only the assigned technician to advance task status along allowed transitions:
 *   assigned -> in-progress
 *   in-progress -> resolved | assigned
 */
export async function updateTaskStatus(req, res, next) {
  try {
    const { id } = req.params

    if (!isUuid(id)) {
      return next(createHttpError(400, 'Invalid task ID.'))
    }

    const task = await findComplaintById(id)
    if (!task) {
      return next(createHttpError(404, 'Task not found.'))
    }

    const assignedTechId = getAssignedTechnicianId(task)
    if (!assignedTechId || assignedTechId !== req.user._id) {
      return next(
        createHttpError(
          403,
          'Access denied. Only the assigned technician can update this task status.'
        )
      )
    }

    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const disallowedFields = Object.keys(payload).filter((key) => key !== 'status')

    if (disallowedFields.length > 0) {
      return next(
        createHttpError(
          403,
          'Access denied. Technicians are only permitted to update task status.'
        )
      )
    }

    if (payload.status === undefined || payload.status === null || typeof payload.status !== 'string') {
      return next(
        createHttpError(400, 'Validation failed.', {
          status: 'Status is required and must be a valid string.',
        })
      )
    }

    const nextStatus = payload.status.trim().toLowerCase()
    if (!COMPLAINT_STATUSES.includes(nextStatus)) {
      return next(
        createHttpError(400, 'Validation failed.', {
          status: `Status must be one of: ${COMPLAINT_STATUSES.join(', ')}.`,
        })
      )
    }

    const currentStatus = typeof task.status === 'string' ? task.status.toLowerCase() : ''
    if (nextStatus === currentStatus) {
      return next(
        createHttpError(400, `Task is already marked as "${currentStatus}".`)
      )
    }

    const allowedNextStatuses = ALLOWED_TASK_TRANSITIONS[currentStatus] || []
    if (!allowedNextStatuses.includes(nextStatus)) {
      return next(
        createHttpError(
          400,
          `Invalid status transition from "${currentStatus}" to "${nextStatus}".`
        )
      )
    }

    const updatedTask = await updateComplaintById(id, { status: nextStatus })

    const ownerId = updatedTask.createdBy?._id || updatedTask.createdBy
    await createNotificationsSafe([
      {
        recipient: ownerId,
        type: 'status_updated',
        title: nextStatus === 'resolved' ? 'Complaint Resolved' : 'Complaint Status Updated',
        message: `The status of your complaint "${updatedTask.title}" changed from ${currentStatus} to ${nextStatus}.`,
        relatedComplaint: updatedTask._id,
      },
    ])

    return res.status(200).json({
      success: true,
      message: 'Task status updated successfully.',
      task: updatedTask,
    })
  } catch (error) {
    return next(error)
  }
}

export { POPULATE_TASK_CREATOR_FIELDS, POPULATE_TECHNICIAN_FIELDS }

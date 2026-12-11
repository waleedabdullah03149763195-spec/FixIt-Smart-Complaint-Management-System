import { Router } from 'express'
import {
  getMyTasks,
  getTaskById,
  updateTaskStatus,
} from '../controllers/taskController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.get('/my', protect, authorizeRoles('technician'), getMyTasks)
router.get('/:id', protect, authorizeRoles('technician'), getTaskById)
router.patch('/:id/status', protect, authorizeRoles('technician'), updateTaskStatus)

export default router

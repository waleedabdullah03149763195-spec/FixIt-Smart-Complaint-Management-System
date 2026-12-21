import { Router } from 'express'
import {
  createFeedback,
  getAllFeedback,
  getFeedbackById,
  getMyFeedback,
  reviewFeedback,
} from '../controllers/feedbackController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.post('/', protect, authorizeRoles('user'), createFeedback)
router.get('/my', protect, authorizeRoles('user'), getMyFeedback)
router.get('/', protect, authorizeRoles('admin', 'manager'), getAllFeedback)
router.get('/:id', protect, authorizeRoles('user', 'admin', 'manager'), getFeedbackById)
router.patch('/:id/review', protect, authorizeRoles('admin'), reviewFeedback)

export default router

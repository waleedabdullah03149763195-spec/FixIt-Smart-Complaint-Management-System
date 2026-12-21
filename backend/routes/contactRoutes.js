import { Router } from 'express'
import {
  getContactMessages,
  submitContactMessage,
} from '../controllers/contactController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.post('/', submitContactMessage)
router.get('/', protect, authorizeRoles('admin'), getContactMessages)

export default router

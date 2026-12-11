import { Router } from 'express'
import {
  deleteNotification,
  getMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../controllers/notificationController.js'
import { protect } from '../middleware/authMiddleware.js'

const router = Router()

router.get('/my', protect, getMyNotifications)
router.patch('/read-all', protect, markAllNotificationsAsRead)
router.patch('/:id/read', protect, markNotificationAsRead)
router.delete('/:id', protect, deleteNotification)

export default router

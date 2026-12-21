import { Router } from 'express'
import {
  changePassword,
  forgotPassword,
  googleAuth,
  getCurrentUser,
  loginUser,
  registerUser,
  resetPassword,
  updateCurrentUser,
} from '../controllers/authController.js'
import { protect } from '../middleware/authMiddleware.js'

const router = Router()

router.post('/register', registerUser)
router.post('/login', loginUser)
router.post('/google', googleAuth)
router.get('/me', protect, getCurrentUser)
router.patch('/me', protect, updateCurrentUser)
router.post('/change-password', protect, changePassword)
router.post('/forgot-password', forgotPassword)
router.post('/reset-password', resetPassword)

export default router

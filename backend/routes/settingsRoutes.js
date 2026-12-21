import { Router } from 'express'
import { getSettings, updateSettings } from '../controllers/systemSettingsController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.get('/', protect, authorizeRoles('admin'), getSettings)
router.put('/', protect, authorizeRoles('admin'), updateSettings)

export default router

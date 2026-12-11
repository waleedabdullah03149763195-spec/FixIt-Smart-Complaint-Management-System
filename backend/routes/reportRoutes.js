import { Router } from 'express'
import {
  getComplaintsReport,
  getOverviewReport,
  getTechniciansReport,
} from '../controllers/reportController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.use(protect, authorizeRoles('admin', 'manager'))

router.get('/overview', getOverviewReport)
router.get('/complaints', getComplaintsReport)
router.get('/technicians', getTechniciansReport)

export default router

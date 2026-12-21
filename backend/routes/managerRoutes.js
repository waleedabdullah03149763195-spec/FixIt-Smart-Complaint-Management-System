import { Router } from 'express'
import {
  getAssignmentHistory,
  getManagerPerformance,
  getManagerTeam,
  getManagerTeamMember,
} from '../controllers/managerController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

// Manager-only team management. Admin keeps its existing system-wide
// routes; these endpoints are scoped to the logged-in manager's team.
router.use(protect, authorizeRoles('manager'))
router.get('/team', getManagerTeam)
router.get('/team/:id', getManagerTeamMember)
router.get('/performance', getManagerPerformance)
router.get('/assignment-history', getAssignmentHistory)

export default router

import { Router } from 'express'
import {
  addAdminRemark,
  assignTechnicianToComplaint,
  createComplaint,
  deleteComplaint,
  getAllComplaints,
  getAvailableTechnicians,
  getComplaintById,
  getMyComplaints,
  reopenComplaint,
  removeTechnicianAssignment,
  updateComplaint,
} from '../controllers/complaintController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'

const router = Router()

router.post('/', protect, authorizeRoles('user'), createComplaint)
router.get('/my', protect, authorizeRoles('user'), getMyComplaints)
router.get('/technicians', protect, authorizeRoles('admin', 'manager'), getAvailableTechnicians)
router.get('/', protect, authorizeRoles('admin', 'manager'), getAllComplaints)
router.patch('/:id/assign', protect, authorizeRoles('admin', 'manager'), assignTechnicianToComplaint)
router.delete('/:id/assign', protect, authorizeRoles('admin', 'manager'), removeTechnicianAssignment)
router.get(
  '/:id',
  protect,
  authorizeRoles('user', 'admin', 'manager', 'technician'),
  getComplaintById
)
router.post('/:id/remarks', protect, authorizeRoles('admin'), addAdminRemark)
router.patch('/:id', protect, authorizeRoles('admin'), updateComplaint)
router.patch('/:id/reopen', protect, authorizeRoles('user'), reopenComplaint)
router.delete('/:id', protect, authorizeRoles('admin'), deleteComplaint)

export default router

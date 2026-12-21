import { Router } from 'express'
import {
  approveStaffRegistration,
  createStaffAccount,
  listAllUsers,
  deleteUserAccount,
  updateStaffAccount,
  renameDepartment,
} from '../controllers/authController.js'
import { removeDemoData, seedDemoData } from '../controllers/demoSeedController.js'
import { authorizeRoles, protect } from '../middleware/authMiddleware.js'
import { USER_ROLES } from '../models/User.js'

const router = Router()

// Protected RBAC verification routes for: user, admin, technician, manager
for (const role of USER_ROLES) {
  router.get(`/${role}`, protect, authorizeRoles(role), (req, res) => {
    return res.status(200).json({
      success: true,
      message: `Access granted for ${role} role.`,
      requiredRole: role,
      user: typeof req.user.toJSON === 'function' ? req.user.toJSON() : req.user,
    })
  })
}

// Admin-only staff provisioning. This is the ONLY way technician and
// manager accounts are created: public registration can only create users.
// Admin accounts can be created here ONLY by the owner admin
// (Waleed Abdullah, OWNER_EMAIL); non-owner admins get 403, and nobody
// can edit/deactivate/delete the owner account.
// A technician gets a Technician ID and a manager gets an Employee ID
// (both stored as staff_id); neither gets a Student ID.
router.post('/users', protect, authorizeRoles('admin'), createStaffAccount)
router.get('/users', protect, authorizeRoles('admin'), listAllUsers)
// Admin approval of self-registered technician/manager requests: the
// Staff ID is allotted by the system at approval, never typed by anyone.
router.patch('/users/:id/approve', protect, authorizeRoles('admin'), approveStaffRegistration)
router.patch('/users/:id', protect, authorizeRoles('admin'), updateStaffAccount)
router.delete('/users/:id', protect, authorizeRoles('admin'), deleteUserAccount)
router.patch('/departments', protect, authorizeRoles('admin'), renameDepartment)

export default router

// Admin-only demo/testing data (never touches the admin or real accounts).
router.post('/seed-demo', protect, authorizeRoles('admin'), seedDemoData)
router.delete('/seed-demo', protect, authorizeRoles('admin'), removeDemoData)

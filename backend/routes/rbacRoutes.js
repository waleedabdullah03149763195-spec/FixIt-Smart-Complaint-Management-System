import { Router } from 'express'
import { createStaffAccount, listAllUsers } from '../controllers/authController.js'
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
// manager accounts are created: public registration can only create users,
// and this endpoint refuses the 'admin' and 'user' roles outright.
// A technician gets a Technician ID and a manager gets an Employee ID
// (both stored as staff_id); neither gets a Student ID.
router.post('/users', protect, authorizeRoles('admin'), createStaffAccount)
router.get('/users', protect, authorizeRoles('admin'), listAllUsers)

export default router

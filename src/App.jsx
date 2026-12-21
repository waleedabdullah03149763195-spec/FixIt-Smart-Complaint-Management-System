import { Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import About from './pages/About'
import Contact from './pages/Contact'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import UserDashboard from './pages/UserDashboard'
import SubmitComplaint from './pages/SubmitComplaint'
import MyComplaints from './pages/MyComplaints'
import ComplaintDetails from './pages/ComplaintDetails'
import Notifications from './pages/Notifications'
import Feedback from './pages/Feedback'
import UserProfile from './pages/UserProfile'
import UserSettings from './pages/UserSettings'
import AdminDashboard from './pages/AdminDashboard'
import AdminComplaints from './pages/AdminComplaints'
import ManageTechnicians from './pages/ManageTechnicians'
import ManageUsers from './pages/ManageUsers'
import ManageManagers from './pages/ManageManagers'
import ManageDepartments from './pages/ManageDepartments'
import AdminReports from './pages/AdminReports'
import AdminFeedback from './pages/AdminFeedback'
import AdminSettings from './pages/AdminSettings'
import TechnicianDashboard from './pages/TechnicianDashboard'
import AssignedTasks from './pages/AssignedTasks'
import TaskDetails from './pages/TaskDetails'
import CompletedTasks from './pages/CompletedTasks'
import TaskHistory from './pages/TaskHistory'
import DepartmentPerformance from './pages/DepartmentPerformance'
import ManagerComplaintsOverview from './pages/ManagerComplaintsOverview'
import ManagerTeam from './pages/ManagerTeam'
import ManagerDashboard from './pages/ManagerDashboard'
import TechnicianPerformance from './pages/TechnicianPerformance'
import NotFound from './pages/NotFound'
import './design-system.css'

function App() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* User Routes */}
      <Route path="/user/dashboard" element={<ProtectedRoute allowedRoles={['user']}><UserDashboard /></ProtectedRoute>} />
      <Route path="/user/submit-complaint" element={<ProtectedRoute allowedRoles={['user']}><SubmitComplaint /></ProtectedRoute>} />
      <Route path="/user/complaints" element={<ProtectedRoute allowedRoles={['user']}><MyComplaints /></ProtectedRoute>} />
      <Route path="/user/complaints/:id" element={<ProtectedRoute allowedRoles={['user']}><ComplaintDetails /></ProtectedRoute>} />
      <Route path="/user/notifications" element={<ProtectedRoute allowedRoles={['user']}><Notifications /></ProtectedRoute>} />
      <Route path="/user/feedback" element={<ProtectedRoute allowedRoles={['user']}><Feedback /></ProtectedRoute>} />
      <Route path="/user/profile" element={<ProtectedRoute allowedRoles={['user']}><UserProfile /></ProtectedRoute>} />
      <Route path="/user/settings" element={<ProtectedRoute allowedRoles={['user']}><UserSettings /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/complaints" element={<ProtectedRoute allowedRoles={['admin']}><AdminComplaints /></ProtectedRoute>} />
      <Route path="/admin/technicians" element={<ProtectedRoute allowedRoles={['admin']}><ManageTechnicians /></ProtectedRoute>} />
      <Route path="/admin/managers" element={<ProtectedRoute allowedRoles={['admin']}><ManageManagers /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><ManageUsers /></ProtectedRoute>} />
      <Route path="/admin/departments" element={<ProtectedRoute allowedRoles={['admin']}><ManageDepartments /></ProtectedRoute>} />
      <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={['admin']}><AdminReports /></ProtectedRoute>} />
      <Route path="/admin/feedback" element={<ProtectedRoute allowedRoles={['admin']}><AdminFeedback /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={['admin']}><AdminSettings /></ProtectedRoute>} />

      {/* Technician Routes */}
      <Route path="/technician/dashboard" element={<ProtectedRoute allowedRoles={['technician']}><TechnicianDashboard /></ProtectedRoute>} />
      <Route path="/technician/tasks" element={<ProtectedRoute allowedRoles={['technician']}><AssignedTasks /></ProtectedRoute>} />
      <Route path="/technician/tasks/:id" element={<ProtectedRoute allowedRoles={['technician']}><TaskDetails /></ProtectedRoute>} />
      <Route path="/technician/completed-tasks" element={<ProtectedRoute allowedRoles={['technician']}><CompletedTasks /></ProtectedRoute>} />
      <Route path="/technician/settings" element={<ProtectedRoute allowedRoles={['technician']}><UserSettings /></ProtectedRoute>} />
      <Route path="/technician/history" element={<ProtectedRoute allowedRoles={['technician']}><TaskHistory /></ProtectedRoute>} />

      {/* Manager Routes */}
      <Route path="/manager/dashboard" element={<ProtectedRoute allowedRoles={['manager']}><ManagerDashboard /></ProtectedRoute>} />
      <Route path="/manager/complaints-overview" element={<ProtectedRoute allowedRoles={['manager']}><ManagerComplaintsOverview /></ProtectedRoute>} />
      <Route path="/manager/department-performance" element={<ProtectedRoute allowedRoles={['manager']}><DepartmentPerformance /></ProtectedRoute>} />
      <Route path="/manager/settings" element={<ProtectedRoute allowedRoles={['manager']}><UserSettings /></ProtectedRoute>} />
      <Route path="/manager/technician-performance" element={<ProtectedRoute allowedRoles={['manager']}><TechnicianPerformance /></ProtectedRoute>} />
      <Route path="/manager/my-technicians" element={<ProtectedRoute allowedRoles={['manager']}><ManagerTeam mode="team" /></ProtectedRoute>} />
      <Route path="/manager/assign-duties" element={<ProtectedRoute allowedRoles={['manager']}><ManagerTeam mode="assign" /></ProtectedRoute>} />

      {/* Unknown URLs show a friendly 404 instead of a blank page */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App

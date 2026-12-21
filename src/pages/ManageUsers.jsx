import { logoutUser } from '../services/authService'
import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Power,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import './ManageUsers.css'
import { defaultStaffPassword } from '../utils/defaultPassword'
import { emailError, gmailEmailError, nameError, passwordError, phoneError } from '../utils/validation'
import { useAuth } from '../context/AuthContext'
import {
  approveStaffRegistration,
  listUsers,
  createStaffAccount,
  rejectStaffRegistration,
  updateStaffAccount,
  deleteUserAccount,
} from '../services/adminService'

const STATUSES = ['All Statuses', 'Active', 'Inactive', 'Pending Verification']

const ITEMS_PER_PAGE = 6

// Map a real account from GET /api/rbac/users to the directory row shape.
// The backend has no "inactive" flag and no complaint counts, residence or
// emergency contact — those fields are not shown anywhere.
function mapUserToRow(raw) {
  const created = raw.createdAt ? new Date(raw.createdAt) : null
  const role = typeof raw.role === 'string' && raw.role ? raw.role : 'user'
  return {
    id: raw._id || raw.id || '',
    name: raw.fullName || 'Unknown User',
    email: raw.email || '',
    idCode: raw.studentStaffId || raw.staffId || '',
    role,
    roleLabel: role.charAt(0).toUpperCase() + role.slice(1),
    department: raw.department || 'Not assigned',
    phone: raw.phone || 'Not provided',
    registrationDate:
      created && !Number.isNaN(created.getTime())
        ? created.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '—',
    registrationTime: created && !Number.isNaN(created.getTime()) ? created.getTime() : 0,
    status: raw.isActive === false ? 'Inactive' : raw.isVerified ? 'Active' : 'Pending Verification',
    isVerified: Boolean(raw.isVerified),
    isOwner: Boolean(raw.isOwner),
    isActive: raw.isActive !== false,
    studentStaffId: raw.studentStaffId || '',
  }
}

function ManageUsers() {
  const { user } = useAuth()
  const currentIsOwner = Boolean(user?.isOwner)
  const displayName = user?.fullName?.trim() || 'there'
  const userInitials =
    displayName === 'there'
      ? '?'
      : displayName
          .split(' ')
          .map((part) => part[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
  // Navigation & responsive state
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)

  // Real data from GET /api/rbac/users (no hardcoded users).
  const [users, setUsers] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  // Bumped to reload the user list (retry button, after adding a manager).
  const [reloadKey, setReloadKey] = useState(0)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [statusFilter, setStatusFilter] = useState('All Statuses')
  const [roleFilter, setRoleFilter] = useState('all')
  const [sortBy, setSortBy] = useState('name-asc') // 'name-asc' | 'name-desc' | 'date-desc' | 'id-asc'
  const [currentPage, setCurrentPage] = useState(1)

  // Modals state
  const [detailsModalOpen, setDetailsModalOpen] = useState(false)
  const [addManagerModalOpen, setAddManagerModalOpen] = useState(false)
  const [addAdminModalOpen, setAddAdminModalOpen] = useState(false)
  const [adminForm, setAdminForm] = useState({ name: '', email: '', password: '', department: 'Campus Administration', phone: '' })
  const [adminErrors, setAdminErrors] = useState({})
  const [activeUser, setActiveUser] = useState(null)

  // The Manager ID the system allotted to the manager just created.
  const [createdManager, setCreatedManager] = useState(null)

  // Add Manager form state
  const [managerForm, setManagerForm] = useState({
    name: '',
    email: '',
    password: '',
    department: '',
    phone: '',
  })
  const [managerErrors, setManagerErrors] = useState({})
  const [editUser, setEditUser] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', department: '', studentStaffId: '' })
  const [editErrors, setEditErrors] = useState({})
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    const fetchUsers = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const response = await listUsers()
        const list = Array.isArray(response?.users) ? response.users : []
        setUsers(list.map(mapUserToRow))
      } catch (err) {
        setLoadError(err?.message || 'Failed to load users. Please try again.')
        setUsers([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchUsers()
  }, [reloadKey])

  const [approvingId, setApprovingId] = useState(null)

  const handleApprove = async (row) => {
    setApprovingId(row.id)
    try {
      const data = await approveStaffRegistration(row.id)
      setToastMessage({ type: 'success', text: data.message })
      setReloadKey((k) => k + 1)
    } catch (err) {
      setToastMessage({
        type: 'error',
        text: err?.message || 'Could not approve this account.',
      })
    } finally {
      setApprovingId(null)
    }
  }

  const handleReject = async (row) => {
    setApprovingId(row.id)
    try {
      const data = await rejectStaffRegistration(row.id)
      setToastMessage({ type: 'success', text: data.message })
      setReloadKey((k) => k + 1)
    } catch (err) {
      setToastMessage({
        type: 'error',
        text: err?.message || 'Could not reject this request.',
      })
    } finally {
      setApprovingId(null)
    }
  }


  const handleOpenEdit = (row) => {
    setEditUser(row)
    setEditForm({ name: row.name, email: row.email, phone: row.phone === 'Not provided' ? '' : row.phone, department: row.department, studentStaffId: row.studentStaffId || '' })
    setEditErrors({})
  }
  const handleSaveEdit = async () => {
    const errors = {}
    if (nameError(editForm.name)) errors.name = nameError(editForm.name)
    const editEmailErr = editForm.email.trim().toLowerCase() === String(editUser.email || '').toLowerCase()
      ? emailError(editForm.email) : gmailEmailError(editForm.email)
    if (editEmailErr) errors.email = editEmailErr
    if (editForm.phone.trim() && phoneError(editForm.phone)) errors.phone = phoneError(editForm.phone)
    if (!editForm.department.trim()) errors.department = 'Department is required.'
    if (editUser.role === 'user' && !/^\d{6}$/.test(editForm.studentStaffId.trim())) errors.studentStaffId = 'Student ID must be exactly 6 digits.'
    setEditErrors(errors)
    if (Object.keys(errors).length) return
    setBusyId(editUser.id)
    try {
      const payload = { fullName: editForm.name.trim(), email: editForm.email.trim(), phone: editForm.phone.trim() || null, department: editForm.department.trim() }
      if (editUser.role === 'user') payload.studentStaffId = editForm.studentStaffId.trim()
      await updateStaffAccount(editUser.id, payload)
      setToastMessage({ type: 'success', text: `${editForm.name.trim()} updated.` })
      setEditUser(null)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setEditErrors({ submit: err?.errors?.email || err?.errors?.studentStaffId || err?.message || 'Could not update this account.' })
    } finally { setBusyId(null) }
  }
  const handleToggleActive = async (row) => {
    const action = row.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`${action === 'deactivate' ? 'Deactivate' : 'Activate'} ${row.name} (${row.roleLabel})?${row.isActive ? ' They will not be able to sign in.' : ''}`)) return
    setBusyId(row.id)
    try {
      await updateStaffAccount(row.id, { isActive: !row.isActive })
      setToastMessage({ type: 'success', text: `${row.name} ${row.isActive ? 'deactivated' : 'activated'}.` })
      setReloadKey((k) => k + 1)
    } catch (err) {
      setToastMessage({ type: 'error', text: err?.message || `Could not ${action} this account.` })
    } finally { setBusyId(null) }
  }
  const handleDelete = async (row) => {
    if (!window.confirm(`Delete ${row.name} (${row.roleLabel}, ${row.email}) permanently? Their complaints and feedback will also be deleted. This cannot be undone.`)) return
    setBusyId(row.id)
    try {
      const data = await deleteUserAccount(row.id)
      setToastMessage({ type: 'success', text: data.message })
      setReloadKey((k) => k + 1)
    } catch (err) {
      setToastMessage({ type: 'error', text: err?.message || 'Could not delete this account.' })
    } finally { setBusyId(null) }
  }

  // Owner rule: the owner row can never be edited/deactivated/deleted;
  // other admin rows only by the owner; nobody manages their own row here.
  const canManageRow = (row) =>
    !row.isOwner &&
    row.id !== user?.id &&
    row.id !== user?._id &&
    (row.role !== 'admin' || currentIsOwner)
  const manageTitle = (row, action) =>
    row.isOwner
      ? 'Owner admin account is protected'
      : row.role === 'admin' && !currentIsOwner
        ? 'Only the owner admin can manage admin accounts'
        : action

  // Department filter options derived from the real accounts.
  const departments = useMemo(() => {
    const unique = [...new Set(users.map((u) => u.department))].sort((a, b) =>
      a.localeCompare(b)
    )
    return ['All Departments', ...unique]
  }, [users])

  // Stats calculation
  const stats = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.status === 'Active').length,
      inactive: users.filter((u) => u.status === 'Inactive').length,
      pending: users.filter((u) => u.status === 'Pending Verification').length,
    }
  }, [users])

  // Filtered and sorted users
  const processedUsers = useMemo(() => {
    const result = users.filter((row) => {
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.idCode.toLowerCase().includes(q) ||
        row.department.toLowerCase().includes(q) ||
        row.roleLabel.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q)

      const matchesDept =
        departmentFilter === 'All Departments' || row.department === departmentFilter
      const matchesStatus =
        statusFilter === 'All Statuses' || row.status === statusFilter
      const matchesRole = roleFilter === 'all' || row.role === roleFilter

      return matchesSearch && matchesDept && matchesStatus && matchesRole
    })

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name)
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name)
      if (sortBy === 'date-desc') return b.registrationTime - a.registrationTime
      if (sortBy === 'id-asc') return a.idCode.localeCompare(b.idCode)
      return 0
    })

    return result
  }, [users, searchQuery, departmentFilter, statusFilter, roleFilter, sortBy])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(processedUsers.length / ITEMS_PER_PAGE))
  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
    return processedUsers.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [processedUsers, currentPage])

  // Filter change helper
  const handleFilterChange = (setter, value) => {
    setter(value)
    setCurrentPage(1)
  }

  // Clear filters
  const handleClearFilters = () => {
    setSearchQuery('')
    setDepartmentFilter('All Departments')
    setStatusFilter('All Statuses')
    setRoleFilter('all')
    setSortBy('name-asc')
    setCurrentPage(1)
  }

  // 1. View User Details
  const handleOpenDetails = (row) => {
    setActiveUser(row)
    setDetailsModalOpen(true)
  }

  // 2. Add Manager — the only write action here. The Staff ID is allotted
  // by the system (MGR-1001, ...) and shown after creation; no ID is typed.
  const handleOpenAddManager = () => {
    setManagerForm({ name: '', email: '', password: '', department: '', phone: '' })
    setManagerErrors({})
    setCreatedManager(null)
    setAddManagerModalOpen(true)
  }

  const validateManagerForm = () => {
    const errors = {}
    if (nameError(managerForm.name)) errors.name = nameError(managerForm.name)

    if (gmailEmailError(managerForm.email)) errors.email = gmailEmailError(managerForm.email)

    if (passwordError(managerForm.password)) errors.password = passwordError(managerForm.password)

    if (managerForm.phone?.trim() && phoneError(managerForm.phone)) errors.phone = phoneError(managerForm.phone)
    if (!managerForm.department.trim()) errors.department = 'Department is required.'

    return errors
  }

  const handleSaveNewManager = async (e) => {
    e.preventDefault()
    const errors = validateManagerForm()

    if (Object.keys(errors).length > 0) {
      setManagerErrors(errors)
      return
    }

    setManagerErrors({})
    try {
      const response = await createStaffAccount({
        fullName: managerForm.name.trim(),
        email: managerForm.email.trim(),
        password: managerForm.password,
        role: 'manager',
        department: managerForm.department.trim(),
        phone: managerForm.phone.trim() || undefined,
      })
      const created = response?.user || {}
      const staffId = created.staffId || ''
      setAddManagerModalOpen(false)
      setCreatedManager({ name: created.fullName || managerForm.name, staffId })
      setToastMessage({
        type: 'success',
        text: `Manager ${created.fullName || managerForm.name} added — allotted Manager ID: ${staffId}. Share this ID with them; they will sign in with their email and password.`,
      })
      setTimeout(() => setToastMessage(null), 8000)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setManagerErrors({
        submit:
          err?.errors?.email || err?.message || 'Could not create the manager. Please try again.',
      })
    }
  }

  // Add Admin — owner only (button hidden otherwise, backend enforces 403).
  const handleOpenAddAdmin = () => {
    setAdminForm({ name: '', email: '', password: '', department: 'Campus Administration', phone: '' })
    setAdminErrors({})
    setAddAdminModalOpen(true)
  }
  const handleSaveNewAdmin = async (e) => {
    e.preventDefault()
    const errors = {}
    if (nameError(adminForm.name)) errors.name = nameError(adminForm.name)
    if (gmailEmailError(adminForm.email)) errors.email = gmailEmailError(adminForm.email)
    if (passwordError(adminForm.password)) errors.password = passwordError(adminForm.password)
    if (adminForm.phone?.trim() && phoneError(adminForm.phone)) errors.phone = phoneError(adminForm.phone)
    if (!adminForm.department.trim()) errors.department = 'Department is required.'
    if (Object.keys(errors).length > 0) { setAdminErrors(errors); return }
    setAdminErrors({})
    try {
      const response = await createStaffAccount({
        fullName: adminForm.name.trim(),
        email: adminForm.email.trim(),
        password: adminForm.password,
        role: 'admin',
        department: adminForm.department.trim(),
        phone: adminForm.phone.trim() || undefined,
      })
      const created = response?.user || {}
      setAddAdminModalOpen(false)
      setToastMessage({
        type: 'success',
        text: `Admin ${created.fullName || adminForm.name} added — allotted Admin ID: ${created.staffId || ''}. They sign in through the Admin portal with their email and password.`,
      })
      setTimeout(() => setToastMessage(null), 8000)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setAdminErrors({ submit: err?.errors?.email || err?.message || 'Could not create the admin. Please try again.' })
    }
  }

  // Status Badge Class
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Active':
        return 'badge-user-status badge-user-status--active'
      case 'Inactive':
        return 'badge-user-status badge-user-status--inactive'
      default:
        return 'badge-user-status badge-user-status--pending'
    }
  }


  return (
    <div className="manage-users-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Admin Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Admin navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#1e7fe0' }}>
              <ShieldCheck size={20} strokeWidth={2.4} />
            </span>
            <span>
              FixIt <span className="admin-portal-badge">Admin</span>
            </span>
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <Link
            to="/admin/dashboard"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/admin/complaints"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>Manage Complaints</span>
          </Link>

          <Link
            to="/admin/technicians"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <HardHat size={18} />
            <span>Manage Technicians</span>
          </Link>

          <Link
            to="/admin/managers"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            <span>Manage Managers</span>
          </Link>

          <Link
            to="/admin/users"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            <span>Manage Users</span>
          </Link>

          <Link
            to="/admin/departments"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Building2 size={18} />
            <span>Manage Departments</span>
          </Link>

          <Link
            to="/admin/reports"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <BarChart3 size={18} />
            <span>Reports & Analytics</span>
          </Link>

          <Link
            to="/admin/feedback"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <MessageSquare size={18} />
            <span>Manage Feedback</span>
          </Link>

          <div className="sidebar-divider" />

          <Link
            to="/admin/settings"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Settings size={18} />
            <span>Settings</span>
          </Link>

          <Link to="/login" className="sidebar-nav__item" onClick={() => { logoutUser(); setSidebarOpen(false) }}>
            <LogOut size={18} />
            <span>Logout</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div
              className="sidebar-avatar"
              style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}
            >{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{currentIsOwner ? 'Owner Administrator' : 'Administrator'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Container
          ==================================================================== */}
      <div className="manage-users-main">
        {/* Top Header Bar */}
        <header className="manage-users-header-bar">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="admin-greeting">
              <h1>
                <span>Manage Campus Users</span>
                <span className="admin-portal-badge">{users.length} Registered</span>
              </h1>
              <p>Student and staff directory, account status oversight, and complaint history.</p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="btn-add-tech"
              onClick={handleOpenAddManager}
            >
              <Plus size={16} />
              <span>Add Manager</span>
            </button>

            {currentIsOwner && (
              <button
                type="button"
                className="btn-add-tech"
                onClick={handleOpenAddAdmin}
              >
                <ShieldCheck size={16} />
                <span>Add Admin</span>
              </button>
            )}

            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text:
                    stats.pending > 0
                      ? `User alerts: ${stats.pending} account${stats.pending === 1 ? '' : 's'} pending verification.`
                      : 'No user accounts pending verification.',
                })
              }
              aria-label="Notifications"
            >
              <Bell size={18} />
            </button>

            {/* Profile Dropdown */}
            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
              >
                <div
                  className="profile-avatar-thumb"
                  style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}
                >
                  {userInitials}
                </div>
                <span className="profile-menu-name">{displayName}</span>
                <ChevronDown size={14} color="#5b6b82" />
              </button>

              {profileDropdownOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown__header">
                    <p className="profile-dropdown__name">{displayName}</p>
                    <p className="profile-dropdown__email">{user?.email || ''}</p>
                  </div>
                  <Link
                    to="/admin/dashboard"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <LayoutDashboard size={15} />
                    <span>Admin Dashboard</span>
                  </Link>
                  <Link
                    to="/admin/users"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Users size={15} />
                    <span>Manage Users</span>
                  </Link>
                  <Link
                    to="/login"
                    className="profile-dropdown__item profile-dropdown__item--danger"
                    onClick={() => { logoutUser(); setProfileDropdownOpen(false) }}
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main className="manage-users-content">
          {/* Toast Notification Alert */}
          {toastMessage && (
            <div
              className={`admin-toast admin-toast--${toastMessage.type}`}
              role="status"
              aria-live="polite"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {toastMessage.type === 'success' ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}
                <span>{toastMessage.text}</span>
              </div>
              <button
                type="button"
                className="profile-toast-close"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Allotted Manager ID for the manager just created */}
          {createdManager && (
            <div
              className="admin-toast admin-toast--success"
              role="status"
              aria-live="polite"
              style={{ marginBottom: '1rem' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} />
                <span>
                  Manager <strong>{createdManager.name}</strong> created — allotted
                  Manager ID: <strong>{createdManager.staffId}</strong>. Share this
                  ID with them.
                </span>
              </div>
              <button
                type="button"
                className="profile-toast-close"
                onClick={() => setCreatedManager(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Read-only note: no user update/delete endpoint exists yet. */}
          <div
            style={{
              fontSize: '0.84rem',
              color: '#2563eb',
              background: '#f0f9ff',
              border: '1px solid #bfdbfe',
              borderRadius: '10px',
              padding: '0.6rem 0.75rem',
              marginBottom: '1rem',
            }}
          >
            Manage every account here — edit details, activate or deactivate, or delete. The owner admin account is protected: nobody can edit, deactivate or delete it. Only the owner can add or manage other admin accounts.
          </div>

          {/* ================================================================
              1. Top Statistics Quick Strip
              ================================================================ */}
          <div className="users-stats-strip">
            <div
              className={`user-stat-card ${statusFilter === 'All Statuses' ? 'user-stat-card--active' : ''
                }`}
              onClick={() => handleFilterChange(setStatusFilter, 'All Statuses')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="user-stat-label">Total Users</span>
                <div className="user-stat-val">{stats.total}</div>
              </div>
              <div className="user-stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Users size={20} />
              </div>
            </div>

            <div
              className={`user-stat-card ${statusFilter === 'Active' ? 'user-stat-card--active' : ''
                }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Active')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="user-stat-label">Active Accounts</span>
                <div className="user-stat-val" style={{ color: '#059669' }}>
                  {stats.active}
                </div>
              </div>
              <div className="user-stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <UserCheck size={20} />
              </div>
            </div>

            <div
              className={`user-stat-card ${statusFilter === 'Inactive' ? 'user-stat-card--active' : ''
                }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Inactive')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="user-stat-label">Inactive / Disabled</span>
                <div className="user-stat-val" style={{ color: '#5b6b82' }}>
                  {stats.inactive}
                </div>
              </div>
              <div className="user-stat-icon" style={{ background: '#eaf2fe', color: '#5b6b82' }}>
                <Power size={20} />
              </div>
            </div>

            <div
              className={`user-stat-card ${statusFilter === 'Pending Verification' ? 'user-stat-card--active' : ''
                }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Pending Verification')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="user-stat-label">Pending Verification</span>
                <div className="user-stat-val" style={{ color: '#d97706' }}>
                  {stats.pending}
                </div>
              </div>
              <div className="user-stat-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                <AlertCircle size={20} />
              </div>
            </div>
          </div>

          {/* ================================================================
              2. Search, Filter & Sort Toolbar
              ================================================================ */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {[
              ['all', 'All Users'],
              ['user', 'Students'],
              ['technician', 'Technicians'],
              ['manager', 'Managers'],
              ['admin', 'Admins'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => handleFilterChange(setRoleFilter, value)}
                style={{
                  padding: '0.55rem 1.1rem',
                  borderRadius: '999px',
                  border: '1px solid #c3d7f2',
                  cursor: 'pointer',
                  fontWeight: 600,
                  background: roleFilter === value ? '#2563eb' : '#ffffff',
                  color: roleFilter === value ? '#ffffff' : '#24365e',
                }}
              >
                {label} ({value === 'all' ? users.length : users.filter((u) => u.role === value).length})
              </button>
            ))}
          </div>

          <div className="users-toolbar-card">
            <div className="users-toolbar-left">
              <div className="users-search-wrap">
                <Search size={16} className="users-search-icon" />
                <input
                  type="text"
                  className="users-search-input"
                  placeholder="Search by name, ID code, role, or email..."
                  value={searchQuery}
                  onChange={(e) => handleFilterChange(setSearchQuery, e.target.value)}
                />
              </div>

              <select
                className="filter-select"
                value={departmentFilter}
                onChange={(e) => handleFilterChange(setDepartmentFilter, e.target.value)}
                aria-label="Filter by department"
              >
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => handleFilterChange(setStatusFilter, e.target.value)}
                aria-label="Filter by status"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="users-toolbar-right">
              <select
                className="filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort users"
              >
                <option value="name-asc">Name (A → Z)</option>
                <option value="name-desc">Name (Z → A)</option>
                <option value="date-desc">Registration Date (Newest)</option>
                <option value="id-asc">ID Code</option>
              </select>

              {(searchQuery ||
                departmentFilter !== 'All Departments' ||
                statusFilter !== 'All Statuses') && (
                  <button
                    type="button"
                    className="btn-clear-filters"
                    onClick={handleClearFilters}
                  >
                    <RotateCcw size={13} />
                    <span>Clear</span>
                  </button>
                )}
            </div>
          </div>

          {/* ================================================================
              3. Users Table & Mobile Cards View
              ================================================================ */}
          <div className="users-table-card">
            {isLoading ? (
              <div style={{ textAlign: 'center', padding: '3.5rem 1rem' }} role="status" aria-live="polite">
                <Users size={32} style={{ color: '#94a3b8', margin: '0 auto 0.65rem' }} />
                <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                  Loading users…
                </p>
                <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                  Fetching the user directory.
                </p>
              </div>
            ) : loadError ? (
              <div style={{ textAlign: 'center', padding: '3.5rem 1rem' }} role="alert">
                <AlertCircle size={32} style={{ color: '#dc2626', margin: '0 auto 0.65rem' }} />
                <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                  Could not load users.
                </p>
                <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                  {loadError}
                </p>
                <button
                  type="button"
                  className="btn-table-assign"
                  style={{ marginTop: '1rem' }}
                  onClick={() => setReloadKey((k) => k + 1)}
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
            {/* Desktop Data Table */}
            <div className="users-table-container">
              <table className="manage-users-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Full Name & Email</th>
                    <th>ID Code</th>
                    <th>Department</th>
                    <th>Registered</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
                        <Users size={32} style={{ color: '#94a3b8', margin: '0 auto 0.65rem' }} />
                        <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                          No users yet.
                        </p>
                        <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                          Accounts created by admins and public registration will appear here.
                        </p>
                      </td>
                    </tr>
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
                        <Users size={32} style={{ color: '#94a3b8', margin: '0 auto 0.65rem' }} />
                        <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                          No users found matching current filters.
                        </p>
                        <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                          Try clearing filters or checking spelling.
                        </p>
                        <button
                          type="button"
                          className="btn-table-assign"
                          style={{ marginTop: '1rem' }}
                          onClick={handleClearFilters}
                        >
                          Clear All Filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((row) => (
                      <tr key={row.id}>
                        {/* User ID */}
                        <td>
                          <span
                            className="student-id-code"
                            onClick={() => handleOpenDetails(row)}
                            style={{ cursor: 'pointer' }}
                            title={row.id}
                          >
                            {row.id.slice(0, 8)}
                          </span>
                        </td>

                        {/* Full Name & Email */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <div className="user-avatar-mini">
                              {row.name.split(' ').map((n) => n[0]).join('')}
                            </div>
                            <div>
                              <span className="user-name-title">{row.name}</span>
                              {row.isOwner && (
                                <span style={{ marginLeft: '0.45rem', fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.04em', color: '#ffffff', background: 'linear-gradient(135deg, #1d4ed8, #0ea5e9)', borderRadius: '999px', padding: '0.12rem 0.5rem', verticalAlign: 'middle' }}>
                                  OWNER
                                </span>
                              )}
                              <span className="user-email-sub">{row.email}</span>
                              <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--muted)' }}>
                                {row.roleLabel}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* ID Code (Student ID for users, Staff ID for staff) */}
                        <td>
                          <span className="student-id-code">{row.idCode || '—'}</span>
                        </td>

                        {/* Department */}
                        <td>
                          <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                            {row.department}
                          </span>
                        </td>

                        {/* Registered Date */}
                        <td>
                          <span style={{ fontSize: '0.82rem', color: 'var(--slate)', whiteSpace: 'nowrap' }}>
                            {row.registrationDate}
                          </span>
                        </td>

                        {/* Status */}
                        <td>
                          <span className={getStatusBadgeClass(row.status)}>
                            {row.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn-action-icon"
                              onClick={() => handleOpenDetails(row)}
                              title="View User Details"
                            >
                              <Eye size={14} />
                            </button>

                            {!row.isVerified &&
                              (row.role === 'technician' || row.role === 'manager') && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-approve-request"
                                    disabled={approvingId === row.id}
                                    onClick={() => handleApprove(row)}
                                    title={`Approve and allot ${row.role === 'technician' ? 'Technician' : 'Manager'} ID`}
                                  >
                                    <UserCheck size={14} />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-reject-request"
                                    disabled={approvingId === row.id}
                                    onClick={() => handleReject(row)}
                                    title="Reject this request"
                                  >
                                    <X size={14} />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}

                            <button type="button" className="btn-action-icon" disabled={!canManageRow(row) || busyId === row.id} title={manageTitle(row, 'Edit user')} onClick={() => handleOpenEdit(row)}>
                              <Edit3 size={14} />
                            </button>

                            <button type="button" className="btn-action-icon" disabled={!canManageRow(row) || busyId === row.id} title={manageTitle(row, row.isActive ? 'Deactivate user' : 'Activate user')} style={{ color: row.isActive ? '#d97706' : '#16a34a' }} onClick={() => handleToggleActive(row)}>
                              <Power size={14} />
                            </button>

                            <button type="button" className="btn-action-icon" disabled={!canManageRow(row) || busyId === row.id} title={manageTitle(row, 'Delete user')} style={{ color: '#ef4444' }} onClick={() => handleDelete(row)}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (Shown on small screens) */}
            <div className="users-mobile-cards">
              {paginatedUsers.map((row) => (
                <div key={row.id} className="user-mobile-card">
                  <div className="user-mobile-card__header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div className="user-avatar-mini">
                        {row.name.split(' ').map((n) => n[0]).join('')}
                      </div>
                      <div>
                        <span className="user-name-title">{row.name}</span>
                        {row.isOwner && (
                          <span style={{ marginLeft: '0.45rem', fontSize: '0.68rem', fontWeight: 800, color: '#ffffff', background: 'linear-gradient(135deg, #1d4ed8, #0ea5e9)', borderRadius: '999px', padding: '0.12rem 0.5rem' }}>
                            OWNER
                          </span>
                        )}
                        <span className="user-email-sub">{row.idCode || row.roleLabel}</span>
                      </div>
                    </div>

                    <span className={getStatusBadgeClass(row.status)}>
                      {row.status}
                    </span>
                  </div>

                  <div className="user-mobile-card__body">
                    <div>
                      <span style={{ color: 'var(--muted)' }}>Department: </span>
                      <span style={{ fontWeight: 600 }}>{row.department}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--muted)' }}>Email: </span>
                      <span>{row.email}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--muted)' }}>Registered: </span>
                      <span>{row.registrationDate}</span>
                    </div>
                  </div>

                  <div className="user-mobile-card__footer">
                    <button
                      type="button"
                      className="btn-tech-card-action"
                      onClick={() => handleOpenDetails(row)}
                    >
                      <Eye size={13} />
                      <span>Details</span>
                    </button>
                    <button type="button" className="btn-tech-card-action" disabled={!canManageRow(row) || busyId === row.id} onClick={() => handleOpenEdit(row)}>
                      <Edit3 size={13} /><span>Edit</span>
                    </button>
                    <button type="button" className="btn-tech-card-action" disabled={!canManageRow(row) || busyId === row.id} onClick={() => handleToggleActive(row)}>
                      <Power size={13} /><span>{row.isActive ? 'Deactivate' : 'Activate'}</span>
                    </button>
                    <button type="button" className="btn-tech-card-action" disabled={!canManageRow(row) || busyId === row.id} style={{ color: '#ef4444' }} onClick={() => handleDelete(row)}>
                      <Trash2 size={13} /><span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Bar */}
            {processedUsers.length > 0 && (
              <div className="complaints-pagination">
                <span className="pagination-info">
                  Showing{' '}
                  <strong>
                    {(currentPage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(currentPage * ITEMS_PER_PAGE, processedUsers.length)}
                  </strong>{' '}
                  of <strong>{processedUsers.length}</strong> registered users
                </span>

                <div className="pagination-controls">
                  <button
                    type="button"
                    className="btn-pagination"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      className={`btn-pagination ${currentPage === pageNum ? 'btn-pagination--active' : ''
                        }`}
                      onClick={() => setCurrentPage(pageNum)}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    type="button"
                    className="btn-pagination"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    aria-label="Next page"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* ====================================================================
          1. View User Details Modal (read-only — real account fields only)
          ==================================================================== */}
      {detailsModalOpen && activeUser && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailsModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Student & User Information</h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setDetailsModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="user-profile-modal-hero">
                <div className="user-profile-modal-avatar">
                  {activeUser.name.split(' ').map((n) => n[0]).join('')}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', color: 'var(--navy)', fontWeight: 800 }}>
                    {activeUser.name}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                    <span className="student-id-code">{activeUser.idCode || activeUser.roleLabel}</span>
                    <span className={getStatusBadgeClass(activeUser.status)}>
                      {activeUser.status}
                    </span>
                  </div>
                </div>
              </div>

              <div className="user-details-grid">
                <div className="user-detail-tile">
                  <label>Internal User ID</label>
                  <span title={activeUser.id}>{activeUser.id.slice(0, 8)}</span>
                </div>

                <div className="user-detail-tile">
                  <label>Role</label>
                  <span>{activeUser.roleLabel}</span>
                </div>

                <div className="user-detail-tile">
                  <label>{activeUser.role === 'user' ? 'Student ID' : 'Staff ID'}</label>
                  <span>{activeUser.idCode || '—'}</span>
                </div>

                <div className="user-detail-tile">
                  <label>Department</label>
                  <span>{activeUser.department}</span>
                </div>

                <div className="user-detail-tile">
                  <label>Email Address</label>
                  <span style={{ fontSize: '0.8rem' }}>{activeUser.email}</span>
                </div>

                <div className="user-detail-tile">
                  <label>Contact Phone</label>
                  <span>{activeUser.phone}</span>
                </div>

                <div className="user-detail-tile">
                  <label>Registered Date</label>
                  <span>{activeUser.registrationDate}</span>
                </div>
              </div>

              <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.85rem' }}>
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-settings-cancel"
                onClick={() => setDetailsModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}


      {editUser && (
        <div className="modal-backdrop" onClick={() => setEditUser(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h3>Edit {editUser.roleLabel}: {editUser.name}</h3>
              <button type="button" className="modal-close" onClick={() => setEditUser(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              {[
                ['name', 'Full Name *', 'text'],
                ['email', 'Email *', 'email'],
                ['phone', 'Phone Number', 'tel'],
                ['department', editUser.role === 'technician' ? 'Specialization *' : 'Department *', 'text'],
                ...(editUser.role === 'user' ? [['studentStaffId', 'Student ID *', 'text']] : []),
              ].map(([key, label, type]) => (
                <div className="modal-form-group" key={key} style={{ marginBottom: '0.9rem' }}>
                  <label className="modal-label"><span>{label}</span></label>
                  <input type={type} className="modal-input" value={editForm[key]} autoComplete="off" name={`edit-${key}`}
                    readOnly={key === 'email'} onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                    onChange={(e) => setEditForm({ ...editForm, [key]: e.target.value })} />
                  {editErrors[key] && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{editErrors[key]}</span>}
                </div>
              ))}
              {editErrors.submit && <p style={{ color: '#dc2626', fontSize: '0.84rem' }}>{editErrors.submit}</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-settings-cancel" onClick={() => setEditUser(null)}>Cancel</button>
              <button type="button" className="btn-settings-save" disabled={busyId === editUser.id} onClick={handleSaveEdit}>
                {busyId === editUser.id ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          2. Add Manager Modal
          ==================================================================== */}
      {addManagerModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setAddManagerModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New Manager</h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setAddManagerModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveNewManager}>
              <div className="modal-body">
                <div className="modal-form-grid">
                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Full Name *</span>
                    </label>
                    <input
                      type="text"
                      className={`modal-input ${managerErrors.name ? 'modal-input--error' : ''}`}
                      placeholder="e.g. Sarah Ahmed"
                      value={managerForm.name}
                      onChange={(e) => setManagerForm({ ...managerForm, name: e.target.value, password: defaultStaffPassword(e.target.value) })}
                    />
                    {managerErrors.name && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{managerErrors.name}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Campus Email *</span>
                    </label>
                    <input
                      type="email"
                      className={`modal-input ${managerErrors.email ? 'modal-input--error' : ''}`}
                      placeholder="s.ahmed@gmail.com"
                      value={managerForm.email}
                      onChange={(e) => setManagerForm({ ...managerForm, email: e.target.value })}
                    />
                    {managerErrors.email && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{managerErrors.email}</span>
                    )}
                  </div>

                  <div className="modal-form-group modal-form-group--full">
                    <p
                      style={{
                        fontSize: '0.84rem',
                        color: '#2563eb',
                        background: '#f0f9ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: '10px',
                        padding: '0.6rem 0.75rem',
                        margin: 0,
                      }}
                    >
                      No Manager ID to type — the system will allot one automatically
                      (e.g. MGR-1001) and show it to you after creation. Managers never
                      have a Student ID.
                    </p>
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Initial Password *</span>
                    </label>
                    <input
                      type="text"
                      className={`modal-input ${managerErrors.password ? 'modal-input--error' : ''}`}
                      placeholder="Auto: first name + 1234"
                      value={managerForm.password}
                      readOnly
                      autoComplete="off"
                      name="staff-initial-password"
                    />
                    <span style={{ fontSize: '0.74rem', color: '#5b6b82' }}>
                      Default password: <strong>{managerForm.password || 'first name + 1234'}</strong> — they can change it in Settings after signing in.
                    </span>
                    {managerErrors.password && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{managerErrors.password}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Department *</span>
                    </label>
                    <input
                      type="text"
                      className={`modal-input ${managerErrors.department ? 'modal-input--error' : ''}`}
                      placeholder="e.g. Computer Science & IT"
                      value={managerForm.department}
                      onChange={(e) => setManagerForm({ ...managerForm, department: e.target.value })}
                    />
                    {managerErrors.department && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{managerErrors.department}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Phone Number</span>
                    </label>
                    <input
                      type="tel"
                      className="modal-input"
                      placeholder="+1 (555) 019-XXXX"
                      value={managerForm.phone}
                      onChange={(e) => setManagerForm({ ...managerForm, phone: e.target.value })}
                    />
                  </div>
                </div>

                {managerErrors.submit && (
                  <p style={{ fontSize: '0.84rem', color: '#dc2626', marginTop: '0.75rem' }}>
                    {managerErrors.submit}
                  </p>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-settings-cancel"
                  onClick={() => setAddManagerModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-settings-save">
                  Add Manager
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {addAdminModalOpen && currentIsOwner && (
        <div className="modal-backdrop" onClick={() => setAddAdminModalOpen(false)} role="dialog" aria-modal="true">
          <div className="assign-modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New Admin</h3>
              <button type="button" className="sidebar-close-btn" style={{ display: 'inline-flex' }} onClick={() => setAddAdminModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveNewAdmin}>
              <div className="modal-body">
                <div className="modal-form-grid">
                  <div className="modal-form-group">
                    <label className="modal-label"><span>Full Name *</span></label>
                    <input type="text" className={`modal-input ${adminErrors.name ? 'modal-input--error' : ''}`} placeholder="e.g. Ahmed Raza" value={adminForm.name}
                      onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value, password: defaultStaffPassword(e.target.value) })} />
                    {adminErrors.name && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{adminErrors.name}</span>}
                  </div>
                  <div className="modal-form-group">
                    <label className="modal-label"><span>Gmail Address *</span></label>
                    <input type="email" className={`modal-input ${adminErrors.email ? 'modal-input--error' : ''}`} placeholder="ahmed.raza@gmail.com" value={adminForm.email}
                      onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} />
                    {adminErrors.email && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{adminErrors.email}</span>}
                  </div>
                  <div className="modal-form-group modal-form-group--full">
                    <p style={{ fontSize: '0.84rem', color: '#2563eb', background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.6rem 0.75rem', margin: 0 }}>
                      Only you, the owner admin, can create admin accounts. The system allots an Admin ID (e.g. ADM-1001) automatically. This admin will have full admin access, but can never edit, deactivate or delete your owner account.
                    </p>
                  </div>
                  <div className="modal-form-group">
                    <label className="modal-label"><span>Initial Password *</span></label>
                    <input type="text" className={`modal-input ${adminErrors.password ? 'modal-input--error' : ''}`} placeholder="Auto: first name + 1234" value={adminForm.password} readOnly autoComplete="off" name="admin-initial-password" />
                    <span style={{ fontSize: '0.74rem', color: '#5b6b82' }}>
                      Default password: <strong>{adminForm.password || 'first name + 1234'}</strong> — they can change it in Settings after signing in.
                    </span>
                    {adminErrors.password && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{adminErrors.password}</span>}
                  </div>
                  <div className="modal-form-group">
                    <label className="modal-label"><span>Department *</span></label>
                    <input type="text" className={`modal-input ${adminErrors.department ? 'modal-input--error' : ''}`} placeholder="Campus Administration" value={adminForm.department}
                      onChange={(e) => setAdminForm({ ...adminForm, department: e.target.value })} />
                    {adminErrors.department && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{adminErrors.department}</span>}
                  </div>
                  <div className="modal-form-group">
                    <label className="modal-label"><span>Phone Number</span></label>
                    <input type="tel" className="modal-input" placeholder="03XX XXXXXXX" value={adminForm.phone}
                      onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })} />
                    {adminErrors.phone && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{adminErrors.phone}</span>}
                  </div>
                </div>
                {adminErrors.submit && <p style={{ color: '#dc2626', fontSize: '0.84rem', marginTop: '0.75rem' }}>{adminErrors.submit}</p>}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-settings-cancel" onClick={() => setAddAdminModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-settings-save">Add Admin</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ManageUsers

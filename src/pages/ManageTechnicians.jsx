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
  Eye,
  FileText,
  HardHat,
  LayoutDashboard,
  LayoutGrid,
  List,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import { getAvailableTechnicians, assignTechnician, getAllComplaints, normalizeComplaintForUI } from '../services/complaintService'
import { createStaffAccount, listUsers, updateStaffAccount } from '../services/adminService'
import { getTechniciansReport } from '../services/reportService'
import './ManageTechnicians.css'
import { defaultStaffPassword } from '../utils/defaultPassword'
import { emailError, gmailEmailError, nameError, passwordError, phoneError } from '../utils/validation'
import { useAuth } from '../context/AuthContext'

const SPECIALIZATIONS = [
  'Plumbing',
  'HVAC / Air Conditioning',
  'Electrical',
  'Carpentry & Furniture',
  'IT & Networking',
  'Civil & Building Maintenance',
  'General Maintenance',
]

const DEPARTMENTS = [
  'All Departments',
  'Computer Science & IT',
  'Civil Facilities',
  'Hostel & Residential',
  'Science Laboratories',
  'Central Library',
]


function ManageTechnicians() {
  const { user } = useAuth()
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
  const [viewMode, setViewMode] = useState('cards') // 'cards' | 'table'

  // Master Data & Feedback
  const [technicians, setTechnicians] = useState([])
  const [unassignedComplaints, setUnassignedComplaints] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [error, setError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')

  // Modals state
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [detailsModalOpen, setDetailsModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', department: 'Plumbing', managerId: '' })
  const [managers, setManagers] = useState([])
  const [editErrors, setEditErrors] = useState({})
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assignError, setAssignError] = useState(null)
  const [isAssigning, setIsAssigning] = useState(false)

  // Selected technician for actions
  const [activeTech, setActiveTech] = useState(null)
  const [selectedComplaintId, setSelectedComplaintId] = useState('')

  // The ID the system allotted to the technician just created — shown
  // prominently after creation so the admin can pass it on.
  const [createdStaff, setCreatedStaff] = useState(null)

  // Form State for Add / Edit
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    department: 'Plumbing',
    // Role for the account being created in the Add form: the same form
    // creates technicians (TECH-...) and managers (MGR-...).
    staffRole: 'technician',
  })
  const [formErrors, setFormErrors] = useState({})

  // Fetch technicians + real workload counts from the reports API
  useEffect(() => {
    const fetchTechnicians = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const [techResponse, reportResponse, managerResponse] = await Promise.all([
          getAvailableTechnicians(),
          getTechniciansReport(),
          listUsers('manager').catch(() => ({ users: [] })),
        ])
        setManagers(Array.isArray(managerResponse?.users) ? managerResponse.users : [])
        const techniciansList = Array.isArray(techResponse?.technicians) ? techResponse.technicians : []
        const workloadById = new Map()
        for (const row of reportResponse?.technicians || []) {
          workloadById.set(row._id || row.id, row)
        }

        // Map backend technician data to UI format. `id` is the database
        // id (used when assigning complaints); `staffId` is the
        // system-allotted Technician ID shown in the directory.
        const mappedTechnicians = techniciansList.map((tech) => {
          const workload = workloadById.get(tech._id || tech.id) || {}
          return {
            id: tech._id || tech.id || '',
            staffId: tech.staffId || '',
            name: tech.fullName || 'Unknown Technician',
            email: tech.email || '',
            phone: tech.phone || 'Not provided',
            department: tech.department || 'General',
            managerId: tech.managerId || '',
            // Real counts from the reports API (0 when the technician has
            // no complaints yet). There is no rating or availability field
            // in the backend, so none is shown.
            assignedTasks: (workload.assignedCount || 0) + (workload.inProgressCount || 0),
            completedTasks: workload.resolvedCount || 0,
          }
        })

        setTechnicians(mappedTechnicians)
      } catch (err) {
        setError(err.message || 'Failed to load technicians. Please try again.')
        setTechnicians([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchTechnicians()
  }, [reloadKey])

  // Fetch unassigned complaints
  useEffect(() => {
    const fetchUnassignedComplaints = async () => {
      try {
        const response = await getAllComplaints()
        const complaintsList = Array.isArray(response?.complaints) ? response.complaints : []
        
        // Filter for unassigned complaints (no assignedTechnician)
        const unassigned = complaintsList
          .filter(complaint => !complaint.assignedTechnician && ['pending','approved'].includes(String(complaint.status).toLowerCase()))
          .map(normalizeComplaintForUI)
          .filter(Boolean)
        
        setUnassignedComplaints(unassigned)
      } catch (err) {
        console.error('Failed to load unassigned complaints:', err)
        setToastMessage({
          type: 'error',
          text: 'Failed to load unassigned complaints. Please try again.',
        })
        setTimeout(() => setToastMessage(null), 3500)
      }
    }

    fetchUnassignedComplaints()
  }, [])

  // Stats computation
  const stats = useMemo(() => {
    return {
      total: technicians.length,
      withActiveWork: technicians.filter((t) => t.assignedTasks > 0).length,
      activeJobs: technicians.reduce((acc, t) => acc + t.assignedTasks, 0),
      totalJobs: technicians.reduce((acc, t) => acc + t.completedTasks, 0),
    }
  }, [technicians])

  // Filtered technicians
  const filteredTechnicians = useMemo(() => {
    return technicians.filter((tech) => {
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        tech.name.toLowerCase().includes(q) ||
        (tech.staffId || '').toLowerCase().includes(q) ||
        tech.id.toLowerCase().includes(q) ||
        tech.department.toLowerCase().includes(q)

      const matchesDept =
        departmentFilter === 'All Departments' || tech.department === departmentFilter

      return matchesSearch && matchesDept
    })
  }, [technicians, searchQuery, departmentFilter])

  // Form validation
  const validateTechForm = () => {
    const errors = {}
    if (nameError(formData.name)) errors.name = nameError(formData.name)

    if (gmailEmailError(formData.email)) errors.email = gmailEmailError(formData.email)

    if (phoneError(formData.phone)) errors.phone = phoneError(formData.phone)
    // Only the Add form sets a password (edit keeps the existing one).
    if (addModalOpen) {
      if (passwordError(formData.password)) errors.password = passwordError(formData.password)
    }

    return errors
  }

  // 1. Add Technician
  const handleOpenAddModal = () => {
    setFormData({
      name: '',
      email: '',
      password: '',
      phone: '',
      department: 'Plumbing',
      staffRole: 'technician',
    })
    setFormErrors({})
    setCreatedStaff(null)
    setAddModalOpen(true)
  }

  const handleSaveNewTechnician = async (e) => {
    e.preventDefault()
    const errors = validateTechForm()

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors)
      return
    }

    // No Staff ID is typed anywhere: the system allots it
    // (TECH-1001, TECH-1002, ... for technicians; MGR-1001, ... for
    // managers) and returns it in the response.
    const isManager = formData.staffRole === 'manager'
    const roleLabel = isManager ? 'Manager' : 'Technician'
    const idLabel = isManager ? 'Manager ID' : 'Technician ID'
    setFormErrors({})
    try {
      const response = await createStaffAccount({
        fullName: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        role: isManager ? 'manager' : 'technician',
        department: formData.department,
        phone: formData.phone.trim(),
      })
      const created = response?.user || {}
      const newStaff = {
        id: created._id || created.id || '',
        staffId: created.staffId || '',
        name: created.fullName || formData.name,
        email: created.email || formData.email,
        phone: created.phone || formData.phone,
        department: created.department || formData.department,
        assignedTasks: 0,
        completedTasks: 0,
      }

      // Managers do not belong in the technicians directory — only add
      // technicians to this list. Either way, show the allotted ID.
      if (!isManager) setTechnicians((prev) => [newStaff, ...prev])
      setAddModalOpen(false)
      setCreatedStaff({ name: newStaff.name, staffId: newStaff.staffId, roleLabel, idLabel })
      setToastMessage({
        type: 'success',
        text: `${roleLabel} ${newStaff.name} added — allotted ${idLabel}: ${newStaff.staffId}. Share this ID with them; they will sign in with their email and password.`,
      })
      setTimeout(() => setToastMessage(null), 8000)
    } catch (err) {
      setFormErrors({
        submit: err?.errors?.email || err?.message || `Could not create the ${roleLabel.toLowerCase()}. Please try again.`,
      })
    }
  }

  // 3. View Details
  const handleOpenDetails = (tech) => {
    setActiveTech(tech)
    setDetailsModalOpen(true)
  }

  const handleOpenEdit = (tech) => {
    setEditTarget(tech)
    setEditForm({
      name: tech.name,
      email: tech.email,
      phone: tech.phone === 'Not provided' ? '' : tech.phone,
      department: tech.department,
      managerId: tech.managerId || '',
    })
    setEditErrors({})
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    const errors = {}
    if (nameError(editForm.name)) errors.name = nameError(editForm.name)
    const editEmailErr = editForm.email.trim().toLowerCase() === String(editTarget.email || '').toLowerCase()
      ? emailError(editForm.email) : gmailEmailError(editForm.email)
    if (editEmailErr) errors.email = editEmailErr
    if (phoneError(editForm.phone)) errors.phone = phoneError(editForm.phone)
    if (Object.keys(errors).length > 0) { setEditErrors(errors); return }
    try {
      const response = await updateStaffAccount(editTarget.id, {
        fullName: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        department: editForm.department,
        managerId: editForm.managerId || null,
      })
      const updated = response?.user || {}
      setTechnicians((prev) => prev.map((row) => row.id === editTarget.id ? {
        ...row,
        name: updated.fullName || editForm.name,
        email: updated.email || editForm.email,
        phone: updated.phone || editForm.phone,
        department: updated.department || editForm.department,
        managerId: updated.managerId || '',
      } : row))
      setEditTarget(null)
      setToastMessage({ type: 'success', text: 'Technician account updated.' })
      setTimeout(() => setToastMessage(null), 8000)
    } catch (error) {
      setEditErrors({ submit: error?.message || 'Could not update technician. Please try again.' })
    }
  }

  // 5. Open Assign Complaint Modal
  const handleOpenAssignModal = (tech) => {
    setActiveTech(tech)
    setAssignError(null)
    // Set default selected complaint to the first unassigned complaint if available
    if (unassignedComplaints.length > 0) {
      setSelectedComplaintId(unassignedComplaints[0].id)
      setAssignModalOpen(true)
    } else {
      setToastMessage({
        type: 'error',
        text: 'No unassigned complaints available to assign.',
      })
      setTimeout(() => setToastMessage(null), 3500)
    }
  }

  const handleConfirmAssignComplaint = async (complaintId = selectedComplaintId) => {
    if (isAssigning) return
    if (!activeTech || !complaintId) {
      setToastMessage({
        type: 'error',
        text: 'Please select a complaint to assign.',
      })
      setTimeout(() => setToastMessage(null), 3500)
      return
    }

    try {
      setIsAssigning(true)
      setAssignError(null)
      // Call the real API to assign technician
      await assignTechnician(complaintId, activeTech.id)
      
      // Refresh the directory so the workload counts come from the server
      setReloadKey((k) => k + 1)

      // Remove the assigned complaint from unassigned list
      setUnassignedComplaints((prev) =>
        prev.filter((complaint) => complaint.id !== complaintId)
      )

      setAssignModalOpen(false)
      setToastMessage({
        type: 'success',
        text: `Complaint assigned to ${activeTech.name}. Work order dispatched successfully.`,
      })
      setTimeout(() => setToastMessage(null), 3500)
    } catch (err) {
      console.error('Failed to assign technician:', err)
      setAssignError(err.message || 'Could not assign this complaint. Please try again.')
    } finally {
      setIsAssigning(false)
    }
  }

  return (
    <div className="manage-tech-layout">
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
            className="sidebar-nav__item sidebar-nav__item--active"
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
            className="sidebar-nav__item"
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
              <span className="sidebar-user__role">Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Container
          ==================================================================== */}
      <div className="manage-tech-main">
        {/* Top Header Bar */}
        <header className="manage-tech-header-bar">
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
                <span>Manage Maintenance Technicians</span>
                <span className="admin-portal-badge">{technicians.length} Specialists</span>
              </h1>
              <p>Specialist directory, real-time availability tracking, and work order assignment.</p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="btn-add-tech"
              onClick={handleOpenAddModal}
            >
              <Plus size={16} />
              <span>Add Technician</span>
            </button>

            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text: `Roster: ${stats.total} technicians, ${stats.activeJobs} active work orders.`,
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
                    to="/admin/complaints"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <FileText size={15} />
                    <span>Manage Complaints</span>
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
        <main className="manage-tech-content">
          {isLoading && (
            <p role="status" aria-live="polite">Loading technicians…</p>
          )}
          {error && (
            <p role="alert" className="admin-error-banner">{error}</p>
          )}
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

          {/* Allotted ID for the staff member just created */}
          {createdStaff && (
            <div
              className="admin-toast admin-toast--success"
              role="status"
              aria-live="polite"
              style={{ marginBottom: '1rem' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} />
                <span>
                  {createdStaff.roleLabel || 'Technician'} <strong>{createdStaff.name}</strong> created — allotted
                  {createdStaff.idLabel || 'Technician ID'}: <strong>{createdStaff.staffId}</strong>. Share this
                  ID with them.
                </span>
              </div>
              <button
                type="button"
                className="profile-toast-close"
                onClick={() => setCreatedStaff(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Technician records are read-only for now: no backend endpoint
              exists yet for editing or deleting staff accounts. */}
          <div
            style={{
              fontSize: '0.84rem',
              color: 'var(--muted)',
              background: '#f4f8ff',
              border: '1px solid #dbe7f5',
              borderRadius: '8px',
              padding: '0.6rem 0.75rem',
              marginBottom: '1rem',
            }}
          >
            Add technicians, edit their details from their card, and dispatch complaints to them. Managers are managed from the Manage Managers page.
          </div>

          {/* ================================================================
              1. Top Statistics Quick Strip
              ================================================================ */}
          <div className="tech-stats-strip">
            <div className="tech-stat-card">
              <div>
                <span className="tech-stat-label">Total Technicians</span>
                <div className="tech-stat-val">{stats.total}</div>
              </div>
              <div className="tech-stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Users size={20} />
              </div>
            </div>

            <div className="tech-stat-card">
              <div>
                <span className="tech-stat-label">Active Work Orders</span>
                <div className="tech-stat-val" style={{ color: '#2563eb' }}>
                  {stats.activeJobs}
                </div>
              </div>
              <div className="tech-stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Wrench size={20} />
              </div>
            </div>

            <div className="tech-stat-card">
              <div>
                <span className="tech-stat-label">Technicians on Jobs</span>
                <div className="tech-stat-val" style={{ color: '#d97706' }}>
                  {stats.withActiveWork}
                </div>
              </div>
              <div className="tech-stat-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                <UserCheck size={20} />
              </div>
            </div>

            <div
              className="tech-stat-card"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text: `Campus specialists have resolved ${stats.totalJobs} maintenance requests to date.`,
                })
              }
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="tech-stat-label">Completed Jobs</span>
                <div className="tech-stat-val" style={{ color: '#1e7fe0' }}>
                  {stats.totalJobs}
                </div>
              </div>
              <div className="tech-stat-icon" style={{ background: '#f4f8ff', color: '#1e7fe0' }}>
                <CheckCircle2 size={20} />
              </div>
            </div>
          </div>

          {/* ================================================================
              2. Toolbar (Search, Filter, Table/Card Switcher)
              ================================================================ */}
          <div className="tech-toolbar-card">
            <div className="tech-toolbar-left">
              {/* Search Bar */}
              <div className="tech-search-wrap">
                <Search size={16} className="tech-search-icon" />
                <input
                  type="text"
                  className="tech-search-input"
                  placeholder="Search by name, Staff ID, or department..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Department Filter */}
              <select
                className="filter-select"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filter by Department"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

            </div>

            <div className="tech-toolbar-right">
              {/* Clear filters button */}
              {(searchQuery || departmentFilter !== 'All Departments') && (
                <button
                  type="button"
                  className="btn-clear-filters"
                  onClick={() => {
                    setSearchQuery('')
                    setDepartmentFilter('All Departments')
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Clear</span>
                </button>
              )}

              {/* View Mode Toggle */}
              <div className="view-mode-toggle" aria-label="Toggle view mode">
                <button
                  type="button"
                  className={`view-mode-btn ${
                    viewMode === 'cards' ? 'view-mode-btn--active' : ''
                  }`}
                  onClick={() => setViewMode('cards')}
                  title="Card Grid View"
                >
                  <LayoutGrid size={16} />
                </button>
                <button
                  type="button"
                  className={`view-mode-btn ${
                    viewMode === 'table' ? 'view-mode-btn--active' : ''
                  }`}
                  onClick={() => setViewMode('table')}
                  title="Table Data View"
                >
                  <List size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* ================================================================
              3. Main Directory Display (Cards vs Table)
              ================================================================ */}
          {filteredTechnicians.length === 0 ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '4rem 1.5rem',
                textAlign: 'center',
              }}
            >
              <HardHat size={36} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', fontWeight: 700 }}>
                No technicians match current filters
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
                Try adjusting your search query or selecting a different department.
              </p>
            </div>
          ) : viewMode === 'cards' ? (
            /* ==============================================================
               Card Grid View
               ============================================================== */
            <div className="tech-grid-view">
              {filteredTechnicians.map((tech) => (
                <div key={tech.id} className="tech-card">
                  <div>
                    {/* Top Row: Avatar & Status */}
                    <div className="tech-card__top">
                      <div className="tech-profile-left">
                        <div className="tech-avatar-circle">
                          {tech.name.split(' ').map((n) => n[0]).join('')}
                        </div>
                        <div>
                          <h3 className="tech-name">{tech.name}</h3>
                          <span className="tech-id-badge">{tech.staffId || tech.id}</span>
                        </div>
                      </div>
                    </div>

                    {/* Technician Info */}
                    <div className="tech-card__info" style={{ marginTop: '1rem' }}>
                      <div className="tech-info-row">
                        <Building2 size={14} color="#5b6b82" />
                        <span>{tech.department}</span>
                      </div>

                      <div className="tech-info-row">
                        <Mail size={14} color="#5b6b82" />
                        <span style={{ fontSize: '0.8rem', color: 'var(--slate)' }}>
                          {tech.email}
                        </span>
                      </div>

                      <div className="tech-info-row">
                        <Phone size={14} color="#5b6b82" />
                        <span style={{ fontSize: '0.8rem', color: 'var(--slate)' }}>
                          {tech.phone}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tasks Box */}
                  <div className="tech-tasks-box">
                    <div className="task-stat-col">
                      <div className="task-stat-num" style={{ color: '#2563eb' }}>
                        {tech.assignedTasks}
                      </div>
                      <div className="task-stat-label">Active Tasks</div>
                    </div>

                    <div style={{ width: '1px', height: '24px', background: '#dbe7f5' }} />

                    <div className="task-stat-col">
                      <div className="task-stat-num" style={{ color: '#059669' }}>
                        {tech.completedTasks}
                      </div>
                      <div className="task-stat-label">Completed</div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="tech-card__actions">
                    <button
                      type="button"
                      className="btn-tech-card-action btn-tech-card-assign"
                      onClick={() => handleOpenAssignModal(tech)}
                      title="Dispatch Complaint to Technician"
                    >
                      <UserCheck size={14} />
                      <span>Assign</span>
                    </button>

                    <button
                      type="button"
                      className="btn-tech-card-action"
                      onClick={() => handleOpenEdit(tech)}
                      title="Edit Technician"
                    >
                      <Pencil size={14} />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      className="btn-tech-card-action"
                      onClick={() => handleOpenDetails(tech)}
                      title="View Details"
                    >
                      <Eye size={14} />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* ==============================================================
               Table View
               ============================================================== */
            <div className="tech-table-card">
              <table className="tech-table">
                <thead>
                  <tr>
                    <th>Tech ID</th>
                    <th>Specialist Name</th>
                    <th>Department</th>
                    <th>Contact Info</th>
                    <th>Active Tasks</th>
                    <th>Completed</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTechnicians.map((tech) => (
                    <tr key={tech.id}>
                      <td>
                        <span className="tech-id-badge" style={{ fontSize: '0.82rem' }}>
                          {tech.staffId || tech.id}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <div
                            className="tech-avatar-circle"
                            style={{ width: '32px', height: '32px', fontSize: '0.85rem' }}
                          >
                            {tech.name.split(' ').map((n) => n[0]).join('')}
                          </div>
                          <div>
                            <span style={{ fontWeight: 700, color: 'var(--navy)', display: 'block' }}>
                              {tech.name}
                            </span>                          </div>
                        </div>
                      </td>

                      <td>
                        <span style={{ fontSize: '0.84rem' }}>{tech.department}</span>
                      </td>

                      <td>
                        <div style={{ fontSize: '0.8rem' }}>
                          <div style={{ color: 'var(--navy)', fontWeight: 500 }}>{tech.phone}</div>
                          <div style={{ color: 'var(--muted)' }}>{tech.email}</div>
                        </div>
                      </td>

                      <td>
                        <span
                          style={{
                            fontWeight: 700,
                            color: tech.assignedTasks > 0 ? '#2563eb' : '#5b6b82',
                            fontSize: '0.9rem',
                          }}
                        >
                          {tech.assignedTasks} Active
                        </span>
                      </td>

                      <td>
                        <span style={{ fontWeight: 700, color: '#059669', fontSize: '0.9rem' }}>
                          {tech.completedTasks}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-action-icon btn-action-assign"
                            onClick={() => handleOpenAssignModal(tech)}
                            title="Assign Complaint"
                          >
                            <UserCheck size={14} />
                          </button>

                          <button
                            type="button"
                            className="btn-action-icon"
                            onClick={() => handleOpenDetails(tech)}
                            title="View Profile Details"
                          >
                            <Eye size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      {/* ====================================================================
          1. Add Technician Modal
          ==================================================================== */}
      {addModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setAddModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{formData.staffRole === 'manager' ? 'Add New Manager' : 'Add New Campus Technician'}</h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setAddModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveNewTechnician}>
              <div className="modal-body">
                <div className="modal-form-grid">
                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Full Name *</span>
                    </label>
                    <input
                      type="text"
                      className={`modal-input ${formErrors.name ? 'modal-input--error' : ''}`}
                      placeholder="e.g. Samuel Rodriguez"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value, password: defaultStaffPassword(e.target.value) })}
                    />
                    {formErrors.name && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{formErrors.name}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Campus Email *</span>
                    </label>
                    <input
                      type="email"
                      className={`modal-input ${formErrors.email ? 'modal-input--error' : ''}`}
                      placeholder="Technician ki apni email likhein"
                      autoComplete="off"
                      name="staff-email"
                      readOnly
                      onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                    {formErrors.email && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{formErrors.email}</span>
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
                      No {formData.staffRole === 'manager' ? 'Manager' : 'Technician'} ID to type — the system will allot one
                      automatically (e.g. {formData.staffRole === 'manager' ? 'MGR-1001' : 'TECH-1001'}) and show it to you after
                      creation. Technicians and managers never have a Student ID.
                    </p>
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Initial Password *</span>
                    </label>
                    <input
                      type="text"
                      className={`modal-input ${formErrors.password ? 'modal-input--error' : ''}`}
                      placeholder="Auto: first name + 1234"
                      value={formData.password}
                      readOnly
                      autoComplete="off"
                      name="staff-initial-password"
                    />
                    <span style={{ fontSize: '0.74rem', color: '#5b6b82' }}>
                      Default password: <strong>{formData.password || 'first name + 1234'}</strong> — they can change it in Settings after signing in.
                    </span>
                    {formErrors.password && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{formErrors.password}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>Phone Number *</span>
                    </label>
                    <input
                      type="tel"
                      className={`modal-input ${formErrors.phone ? 'modal-input--error' : ''}`}
                      placeholder="+1 (555) 019-XXXX"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                    {formErrors.phone && (
                      <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{formErrors.phone}</span>
                    )}
                  </div>

                  <div className="modal-form-group">
                    <label className="modal-label">
                      <span>{formData.staffRole === 'manager' ? 'Department' : 'Specialization (kis cheez ka technician hai)'}</span>
                    </label>
                    <select
                      className="modal-input"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    >
                      {(formData.staffRole === 'manager'
                        ? DEPARTMENTS.filter((d) => d !== 'All Departments')
                        : SPECIALIZATIONS
                      ).map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {formErrors.submit && (
                <p style={{ fontSize: '0.84rem', color: '#dc2626', padding: '0 1.25rem' }} role="alert">
                  {formErrors.submit}
                </p>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-settings-cancel"
                  onClick={() => setAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-settings-save">
                  {formData.staffRole === 'manager' ? 'Add Manager' : 'Add Technician'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          3. View Technician Details Modal
          ==================================================================== */}
      {detailsModalOpen && activeTech && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailsModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Technician Profile & Performance</h3>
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
              <div className="tech-details-header">
                <div className="tech-avatar-circle" style={{ width: '56px', height: '56px', fontSize: '1.35rem' }}>
                  {activeTech.name.split(' ').map((n) => n[0]).join('')}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', color: 'var(--navy)', fontWeight: 800 }}>
                    {activeTech.name}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                    <span className="tech-id-badge">{activeTech.staffId || activeTech.id}</span>                  </div>
                </div>
              </div>

              <div className="tech-details-grid">
                <div className="tech-detail-box">
                  <label>Department</label>
                  <span>{activeTech.department}</span>
                </div>
                <div className="tech-detail-box">
                  <label>Campus Email</label>
                  <span style={{ fontSize: '0.82rem' }}>{activeTech.email}</span>
                </div>

                <div className="tech-detail-box">
                  <label>Direct Contact</label>
                  <span>{activeTech.phone}</span>
                </div>

                <div className="tech-detail-box">
                  <label>Active Work Orders</label>
                  <span style={{ color: '#2563eb' }}>{activeTech.assignedTasks} Active Jobs</span>
                </div>

                <div className="tech-detail-box">
                  <label>Lifetime Completed</label>
                  <span style={{ color: '#059669' }}>{activeTech.completedTasks} Resolved</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-settings-cancel"
                onClick={() => setDetailsModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-settings-save"
                onClick={() => {
                  setDetailsModalOpen(false)
                  handleOpenAssignModal(activeTech)
                }}
              >
                Assign Work Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          4. Assign Complaint Modal
          ==================================================================== */}
      {assignModalOpen && activeTech && (
        <div
          className="modal-backdrop"
          onClick={() => setAssignModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Dispatch Work Order to {activeTech.name}</h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setAssignModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">Selected Specialist</span>
                <div className="modal-ticket-title">
                  {activeTech.name} — {activeTech.department}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                  Currently has {activeTech.assignedTasks} active jobs.
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: 'var(--navy)',
                    marginBottom: '0.65rem',
                  }}
                >
                  Click a complaint to assign it to {activeTech.name}
                </label>
                <div className="tech-select-list">
                  {unassignedComplaints.length === 0 ? (
                    <div className="tech-select-option" style={{ textAlign: 'center', padding: '1.5rem' }}>
                      <AlertCircle size={18} />
                      <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem' }}>No unassigned complaints available</span>
                    </div>
                  ) : (
                    unassignedComplaints.map((c) => (
                      <div
                        key={c.id}
                        className={`tech-select-option ${
                          selectedComplaintId === c.id ? 'tech-select-option--active' : ''
                        }`}
                        onClick={() => { setSelectedComplaintId(c.id); setAssignError(null); handleConfirmAssignComplaint(c.id) }}
                        role="button"
                        tabIndex={0}
                      >
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.85rem' }}>
                            #{c.id}
                          </div>
                          <div style={{ fontWeight: 600, color: 'var(--navy)', fontSize: '0.88rem' }}>
                            {c.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                            {c.location} · {c.status}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {assignError && (
              <p role="alert" style={{ margin: '0 1.5rem', padding: '0.7rem 1rem', borderRadius: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: '0.85rem', fontWeight: 600 }}>
                {assignError}
              </p>
            )}
            <div className="modal-footer">
              <button
                type="button"
                className="btn-settings-cancel"
                onClick={() => setAssignModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-settings-save"
                disabled={isAssigning}
                onClick={() => handleConfirmAssignComplaint()}
              >
                {isAssigning ? 'Assigning…' : 'Confirm Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <div className="modal-backdrop" onClick={() => setEditTarget(null)}>
          <form className="assign-modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveEdit} noValidate>
            <div className="modal-header">
              <h3>Edit Technician — {editTarget.staffId}</h3>
              <button type="button" onClick={() => setEditTarget(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="modal-form-grid">
                <div className="modal-form-group">
                  <label className="modal-label"><span>Full Name *</span></label>
                  <input type="text" className="modal-input" value={editForm.name} autoComplete="off"
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                  {editErrors.name && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{editErrors.name}</span>}
                </div>
                <div className="modal-form-group">
                  <label className="modal-label"><span>Campus Email *</span></label>
                  <input type="email" className="modal-input" value={editForm.email} autoComplete="off" name="staff-email"
                    readOnly onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
                  {editErrors.email && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{editErrors.email}</span>}
                </div>
                <div className="modal-form-group">
                  <label className="modal-label"><span>Phone Number *</span></label>
                  <input type="tel" className="modal-input" value={editForm.phone} autoComplete="off"
                    placeholder="03XX-XXXXXXX (11 digits)"
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
                  {editErrors.phone && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{editErrors.phone}</span>}
                </div>
                <div className="modal-form-group">
                  <label className="modal-label"><span>Manager (Team)</span></label>
                  <select className="modal-input" value={editForm.managerId}
                    onChange={(e) => setEditForm({ ...editForm, managerId: e.target.value })}>
                    <option value="">No manager</option>
                    {managers.map((m) => (
                      <option key={m.id || m._id} value={m.id || m._id}>
                        {m.fullName} ({m.staffId || '—'}) · {m.department}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="modal-form-group">
                  <label className="modal-label"><span>Specialization</span></label>
                  <select className="modal-input" value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}>
                    {[...new Set([editForm.department, ...SPECIALIZATIONS])].map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
              </div>
              {editErrors.submit && <p style={{ fontSize: '0.84rem', color: '#dc2626' }} role="alert">{editErrors.submit}</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-settings-cancel" onClick={() => setEditTarget(null)}>Cancel</button>
              <button type="submit" className="btn-settings-save">Save Changes</button>
            </div>
          </form>
        </div>
      )}

    </div>
  )
}

export default ManageTechnicians

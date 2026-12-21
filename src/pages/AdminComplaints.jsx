import { logoutUser } from '../services/authService'
import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import {
  addAdminRemark,
  assignTechnician,
  getAllComplaints,
  getAvailableTechnicians,
  normalizeComplaintForUI,
  updateComplaint,
} from '../services/complaintService'
import './AdminComplaints.css'
import { useAuth } from '../context/AuthContext'



// Display status label -> API status value (backend enum)
const STATUS_API_MAP = {
  Pending: 'pending',
  'In Progress': 'in-progress',
  Resolved: 'resolved',
  Rejected: 'rejected',
}

const DEPARTMENTS_LIST = [
  'All Departments',
  'Computer Science & IT',
  'Civil Facilities',
  'Electrical & Power Systems',
  'Hostel & Residential',
  'Science Laboratories',
  'Central Library',
  'Campus Administration',
]

const STATUSES_LIST = ['All Statuses', 'Pending', 'In Progress', 'Resolved', 'Rejected']
const PRIORITIES_LIST = ['All Priorities', 'Urgent', 'High', 'Medium', 'Low']

const ITEMS_PER_PAGE = 6

function AdminComplaints() {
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

  // Dataset & Feedback
  const [complaints, setComplaints] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  // Filter, search & sorting state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All Statuses')
  const [priorityFilter, setPriorityFilter] = useState('All Priorities')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [sortBy, setSortBy] = useState('date-desc') // 'date-desc' | 'date-asc' | 'priority-desc' | 'priority-asc'
  const [currentPage, setCurrentPage] = useState(1)

  // Assign Technician Modal State
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [chosenTechId, setChosenTechId] = useState('')
  const [isAssigning, setIsAssigning] = useState(false)
  const [availableTechnicians, setAvailableTechnicians] = useState([])
  const [reloadKey, setReloadKey] = useState(0)

  // Remarks Modal State
  const [remarksModalOpen, setRemarksModalOpen] = useState(false)
  const [remarkTicket, setRemarkTicket] = useState(null)
  const [remarkText, setRemarkText] = useState('')
  const [remarkError, setRemarkError] = useState('')
  const [isSavingRemark, setIsSavingRemark] = useState(false)

  // Complaint Details Modal State
  const [detailsTicket, setDetailsTicket] = useState(null)
  const [enlargedPhoto, setEnlargedPhoto] = useState(null)

  // Status Change Confirmation Modal State
  const [statusConfirmModalOpen, setStatusConfirmModalOpen] = useState(false)
  const [pendingStatusChange, setPendingStatusChange] = useState(null) // { ticket, targetStatus }

  // Fetch complaints + technicians from the real API. The normalized
  // complaint does not carry display-ready requester/technician fields,
  // so derive them here from the joined creator/technician records.
  useEffect(() => {
    const fetchComplaints = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await getAllComplaints()
        const complaintsList = Array.isArray(response?.complaints) ? response.complaints : []
        const normalizedComplaints = complaintsList
          .map(normalizeComplaintForUI)
          .filter(Boolean)
          .map((c) => ({
            ...c,
            studentName: c.createdBy?.fullName || 'Unknown',
            studentId: c.createdBy?.studentStaffId || '—',
            assignedTech: c.technician?.name || null,
            assignedTechId:
              c.assignedTechnician?._id ||
              c.assignedTechnician?.id ||
              (typeof c.assignedTechnician === 'string' ? c.assignedTechnician : null),
          }))
        setComplaints(normalizedComplaints)
      } catch (err) {
        setError(err.message || 'Failed to load complaints. Please try again.')
        setComplaints([])
      } finally {
        setIsLoading(false)
      }
    }

    const fetchTechnicians = async () => {
      try {
        const response = await getAvailableTechnicians()
        setAvailableTechnicians(Array.isArray(response?.technicians) ? response.technicians : [])
      } catch (err) {
        console.error('Failed to load technicians:', err)
        setAvailableTechnicians([])
      }
    }

    fetchComplaints()
    fetchTechnicians()
  }, [reloadKey])

  // Quick stats calculations
  const statsCounts = useMemo(() => {
    return {
      total: complaints.length,
      pending: complaints.filter((c) => c.status === 'Pending' || c.status === 'pending').length,
      inProgress: complaints.filter((c) => c.status === 'In Progress' || c.status.toLowerCase().includes('progress') || c.status === 'assigned').length,
      resolved: complaints.filter((c) => c.status === 'Resolved' || c.status === 'resolved').length,
      rejected: complaints.filter((c) => c.status === 'Rejected' || c.status === 'rejected').length,
    }
  }, [complaints])

  // Filtered and sorted complaints
  const processedComplaints = useMemo(() => {
    const priorityWeight = { Urgent: 4, High: 3, Medium: 2, Low: 1 }

    const result = complaints.filter((item) => {
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.studentName && item.studentName.toLowerCase().includes(q)) ||
        (item.studentId && item.studentId.toLowerCase().includes(q)) ||
        item.location.toLowerCase().includes(q)

      // Map backend statuses to UI statuses for filtering
      const itemStatus = item.status.toLowerCase()
      let matchesStatus = true
      if (statusFilter !== 'All Statuses') {
        const filterStatus = statusFilter.toLowerCase()
        if (filterStatus === 'pending') matchesStatus = itemStatus === 'pending'
        else if (filterStatus === 'in progress') matchesStatus = itemStatus.includes('progress') || itemStatus === 'in-progress' || itemStatus === 'assigned'
        else if (filterStatus === 'resolved') matchesStatus = itemStatus === 'resolved'
        else if (filterStatus === 'rejected') matchesStatus = itemStatus === 'rejected'
        else matchesStatus = itemStatus === filterStatus
      }

      const matchesPriority =
        priorityFilter === 'All Priorities' || item.priority.toLowerCase() === priorityFilter.toLowerCase()
      
      const matchesDepartment =
        departmentFilter === 'All Departments' || 
        (item.department && item.department.toLowerCase() === departmentFilter.toLowerCase())

      return matchesSearch && matchesStatus && matchesPriority && matchesDepartment
    })

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'date-desc') {
        return new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt)
      }
      if (sortBy === 'date-asc') {
        return new Date(a.date || a.createdAt) - new Date(b.date || b.createdAt)
      }
      if (sortBy === 'priority-desc') {
        return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0)
      }
      if (sortBy === 'priority-asc') {
        return (priorityWeight[a.priority] || 0) - (priorityWeight[b.priority] || 0)
      }
      return 0
    })

    return result
  }, [complaints, searchQuery, statusFilter, priorityFilter, departmentFilter, sortBy])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(processedComplaints.length / ITEMS_PER_PAGE))
  const paginatedComplaints = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
    return processedComplaints.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [processedComplaints, currentPage])

  // Reset pagination when filters change
  const handleFilterChange = (setter, value) => {
    setter(value)
    setCurrentPage(1)
  }

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery('')
    setStatusFilter('All Statuses')
    setPriorityFilter('All Priorities')
    setDepartmentFilter('All Departments')
    setSortBy('date-desc')
    setCurrentPage(1)
  }

  // 1. Open Assign Modal
  const handleOpenAssignModal = (ticket) => {
    setSelectedTicket(ticket)
    setChosenTechId(ticket.assignedTechId || availableTechnicians[0]?._id || availableTechnicians[0]?.id || '')
    setAssignModalOpen(true)
  }

  // Confirm Assign Technician — real API call (PATCH /api/complaints/:id/assign)
  const handleConfirmAssignment = async (techId = chosenTechId) => {
    if (!selectedTicket || !techId || isAssigning) return

    const chosenTech = availableTechnicians.find(
      (t) => (t._id || t.id) === techId
    )
    try {
      setIsAssigning(true)
      await assignTechnician(selectedTicket.id, techId)
      setAssignModalOpen(false)
      setToastMessage({
        type: 'success',
        text: `Technician ${chosenTech?.fullName || ''} dispatched to ticket ${selectedTicket.id}.`.trim(),
      })
      setTimeout(() => setToastMessage(null), 3500)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setToastMessage({
        type: 'error',
        text: err.message || 'Failed to assign technician. Please try again.',
      })
      setTimeout(() => setToastMessage(null), 3500)
    } finally {
      setIsAssigning(false)
    }
  }

  // 2. Open Remarks Modal
  const handleOpenRemarksModal = (ticket) => {
    setRemarkTicket(ticket)
    setRemarkText('')
    setRemarkError('')
    setRemarksModalOpen(true)
  }

  // Save a new admin remark — real API call
  // (POST /api/complaints/:id/remarks). The student sees it on their
  // Complaint Details page.
  const handleSaveRemark = async () => {
    if (!remarkTicket || isSavingRemark) return
    const text = remarkText.trim()
    if (text.length < 3 || text.length > 1000) {
      setRemarkError('Remark must be between 3 and 1000 characters.')
      return
    }
    setIsSavingRemark(true)
    setRemarkError('')
    try {
      const response = await addAdminRemark(remarkTicket.id, text)
      const savedRemarks = Array.isArray(response?.complaint?.adminRemarks)
        ? response.complaint.adminRemarks
        : [...(remarkTicket.adminRemarks || []), response?.remark].filter(Boolean)
      setRemarkTicket((prev) => (prev ? { ...prev, adminRemarks: savedRemarks } : prev))
      setComplaints((prev) =>
        prev.map((c) => (c.id === remarkTicket.id ? { ...c, adminRemarks: savedRemarks } : c))
      )
      setRemarkText('')
      setToastMessage({ type: 'success', text: 'Admin remark saved successfully.' })
      setReloadKey((k) => k + 1)
    } catch (err) {
      setRemarkError(err.message || 'Failed to save remark. Please try again.')
      setToastMessage({
        type: 'error',
        text: err.message || 'Failed to save remark. Please try again.',
      })
    } finally {
      setIsSavingRemark(false)
      setTimeout(() => setToastMessage(null), 3500)
    }
  }



  // 3. Initiate Status Change
  const handleRequestStatusChange = (ticket, targetStatus) => {
    if (ticket.status === targetStatus) return

    // Require confirmation for critical statuses (Resolved or Rejected)
    if (targetStatus === 'Resolved' || targetStatus === 'Rejected') {
      setPendingStatusChange({ ticket, targetStatus })
      setStatusConfirmModalOpen(true)
    } else {
      // Direct update for Pending or In Progress
      applyStatusChange(ticket.id, targetStatus)
    }
  }

  // Confirm Status Change in modal
  const handleConfirmStatusChange = () => {
    if (!pendingStatusChange) return
    applyStatusChange(pendingStatusChange.ticket.id, pendingStatusChange.targetStatus)
    setStatusConfirmModalOpen(false)
    setPendingStatusChange(null)
  }

  const applyStatusChange = async (ticketId, targetStatus) => {
    const apiStatus = STATUS_API_MAP[targetStatus]
    if (!apiStatus) return
    try {
      await updateComplaint(ticketId, { status: apiStatus })
      setComplaints((prev) =>
        prev.map((c) => (c.id === ticketId ? { ...c, status: targetStatus } : c))
      )
      setToastMessage({
        type: 'success',
        text: `Ticket ${ticketId} status updated to "${targetStatus}".`,
      })
    } catch (err) {
      setToastMessage({
        type: 'error',
        text: err.message || 'Failed to update status. Please try again.',
      })
    }
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Helper priority badge class
  const getPriorityBadgeClass = (priority) => {
    switch (priority) {
      case 'Urgent':
        return 'badge-priority badge-priority--urgent'
      case 'High':
        return 'badge-priority badge-priority--high'
      case 'Medium':
        return 'badge-priority badge-priority--medium'
      default:
        return 'badge-priority badge-priority--low'
    }
  }

  // Helper status inline select class
  const getStatusDropdownClass = (status) => {
    switch (status) {
      case 'Pending':
        return 'status-dropdown-inline status-dropdown-inline--pending'
      case 'In Progress':
        return 'status-dropdown-inline status-dropdown-inline--progress'
      case 'Resolved':
        return 'status-dropdown-inline status-dropdown-inline--resolved'
      default:
        return 'status-dropdown-inline status-dropdown-inline--rejected'
    }
  }

  return (
    <div className="admin-complaints-layout">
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
            className="sidebar-nav__item sidebar-nav__item--active"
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
      <div className="admin-complaints-main">
        {/* Header Bar */}
        <header className="admin-complaints-header-bar">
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
                <span>Manage Complaints & Work Orders</span>
                <span className="admin-portal-badge">{complaints.length} Records</span>
              </h1>
              <p>Campus maintenance ticket dispatch, real-time status management, and audit remarks.</p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text: 'Alerts: 3 complaints currently require technician assignment.',
                })
              }
              aria-label="Notifications"
            >
              <Bell size={18} />
              <span
                style={{
                  position: 'absolute',
                  top: '6px',
                  right: '6px',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#ef4444',
                }}
              />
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
        <main className="complaints-content">
          {isLoading && (
            <p role="status" aria-live="polite">Loading complaints…</p>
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

          {/* ================================================================
              1. Top Statistics Quick Filter Strip
              ================================================================ */}
          <div className="complaints-stats-strip">
            <div
              className={`stat-strip-box ${
                statusFilter === 'All Statuses' ? 'stat-strip-box--active' : ''
              }`}
              onClick={() => handleFilterChange(setStatusFilter, 'All Statuses')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="stat-strip-label">Total Complaints</span>
                <div className="stat-strip-val">{statsCounts.total}</div>
              </div>
              <div className="stat-strip-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <FileText size={18} />
              </div>
            </div>

            <div
              className={`stat-strip-box ${
                statusFilter === 'Pending' ? 'stat-strip-box--active' : ''
              }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Pending')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="stat-strip-label">Pending</span>
                <div className="stat-strip-val" style={{ color: '#d97706' }}>
                  {statsCounts.pending}
                </div>
              </div>
              <div className="stat-strip-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                <Clock size={18} />
              </div>
            </div>

            <div
              className={`stat-strip-box ${
                statusFilter === 'In Progress' ? 'stat-strip-box--active' : ''
              }`}
              onClick={() => handleFilterChange(setStatusFilter, 'In Progress')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="stat-strip-label">In Progress</span>
                <div className="stat-strip-val" style={{ color: '#2563eb' }}>
                  {statsCounts.inProgress}
                </div>
              </div>
              <div className="stat-strip-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Wrench size={18} />
              </div>
            </div>

            <div
              className={`stat-strip-box ${
                statusFilter === 'Resolved' ? 'stat-strip-box--active' : ''
              }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Resolved')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="stat-strip-label">Resolved</span>
                <div className="stat-strip-val" style={{ color: '#059669' }}>
                  {statsCounts.resolved}
                </div>
              </div>
              <div className="stat-strip-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <CheckCircle2 size={18} />
              </div>
            </div>

            <div
              className={`stat-strip-box ${
                statusFilter === 'Rejected' ? 'stat-strip-box--active' : ''
              }`}
              onClick={() => handleFilterChange(setStatusFilter, 'Rejected')}
              role="button"
              tabIndex={0}
            >
              <div>
                <span className="stat-strip-label">Rejected</span>
                <div className="stat-strip-val" style={{ color: '#dc2626' }}>
                  {statsCounts.rejected}
                </div>
              </div>
              <div className="stat-strip-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
                <X size={18} />
              </div>
            </div>
          </div>

          {/* ================================================================
              2. Search, Filters & Sorting Toolbar Card
              ================================================================ */}
          <div className="complaints-filter-card">
            <div className="filter-row-top">
              {/* Search Bar */}
              <div className="complaints-search-wrap">
                <Search size={16} className="complaints-search-icon" />
                <input
                  type="text"
                  className="complaints-search-input"
                  placeholder="Search by ID (#CMP-1048), title, student name, or location..."
                  value={searchQuery}
                  onChange={(e) => handleFilterChange(setSearchQuery, e.target.value)}
                />
              </div>

              {/* Filter Controls Cluster */}
              <div className="filter-row-controls">
                {/* Department Filter */}
                <select
                  className="filter-select"
                  value={departmentFilter}
                  onChange={(e) => handleFilterChange(setDepartmentFilter, e.target.value)}
                  aria-label="Filter by department"
                >
                  {DEPARTMENTS_LIST.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  className="filter-select"
                  value={statusFilter}
                  onChange={(e) => handleFilterChange(setStatusFilter, e.target.value)}
                  aria-label="Filter by status"
                >
                  {STATUSES_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                {/* Priority Filter */}
                <select
                  className="filter-select"
                  value={priorityFilter}
                  onChange={(e) => handleFilterChange(setPriorityFilter, e.target.value)}
                  aria-label="Filter by priority"
                >
                  {PRIORITIES_LIST.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>

                {/* Sort Option */}
                <select
                  className="filter-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort complaints"
                >
                  <option value="date-desc">Date (Newest First)</option>
                  <option value="date-asc">Date (Oldest First)</option>
                  <option value="priority-desc">Priority (Highest First)</option>
                  <option value="priority-asc">Priority (Lowest First)</option>
                </select>

                {/* Clear Filters Button */}
                {(searchQuery ||
                  statusFilter !== 'All Statuses' ||
                  priorityFilter !== 'All Priorities' ||
                  departmentFilter !== 'All Departments') && (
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
          </div>

          {/* ================================================================
              3. Complaints Table & Pagination Card
              ================================================================ */}
          <div className="complaints-table-card">
            <div className="complaints-table-container">
              <table className="manage-complaints-table">
                <thead>
                  <tr>
                    <th>Ticket ID</th>
                    <th>Complaint Title & Location</th>
                    <th>Student Requester</th>
                    <th>Department</th>
                    <th>Submitted</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assigned Tech</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedComplaints.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
                        <AlertCircle
                          size={32}
                          style={{ color: '#94a3b8', margin: '0 auto 0.65rem' }}
                        />
                        <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                          No complaints match your active filters.
                        </p>
                        <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                          Try clearing filters or searching with different keywords.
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
                    paginatedComplaints.map((item) => (
                      <tr key={item.id}>
                        {/* ID */}
                        <td>
                          <span
                            className="ticket-code-pill"
                            onClick={() => setDetailsTicket(item)}
                            title="Click to view complaint details"
                          >
                            {item.id}
                          </span>
                        </td>

                        {/* Title & Room Location */}
                        <td>
                          <span className="table-title-main" style={{cursor:'pointer'}} onClick={() => setDetailsTicket(item)} title="View complaint details">{item.title}</span>
                          <span className="table-sub-loc">{item.location}</span>
                        </td>

                        {/* Student / User */}
                        <td>
                          <span className="table-user-main">{item.studentName}</span>
                          <span className="table-user-sub">{item.studentId}</span>
                        </td>

                        {/* Department */}
                        <td>
                          <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                            {item.department}
                          </span>
                        </td>

                        {/* Date */}
                        <td>
                          <span style={{ fontSize: '0.82rem', color: 'var(--slate)', whiteSpace: 'nowrap' }}>
                            {item.displayDate}
                          </span>
                        </td>

                        {/* Priority Badge */}
                        <td>
                          <span className={getPriorityBadgeClass(item.priority)}>
                            {item.priority}
                          </span>
                        </td>

                        {/* Status (Interactive dropdown selector) */}
                        <td>
                          <select
                            className={getStatusDropdownClass(item.status)}
                            value={item.status}
                            onChange={(e) => handleRequestStatusChange(item, e.target.value)}
                            title="Change complaint status"
                          >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Resolved">Resolved</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                        </td>

                        {/* Assigned Technician */}
                        <td>
                          {item.assignedTech ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <div
                                style={{
                                  width: '24px',
                                  height: '24px',
                                  borderRadius: '50%',
                                  background: '#dbe7f5',
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  display: 'grid',
                                  placeItems: 'center',
                                }}
                              >
                                {item.assignedTech.slice(0, 2).toUpperCase()}
                              </div>
                              <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                                {item.assignedTech}
                              </span>
                            </div>
                          ) : (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                color: '#dc2626',
                                fontWeight: 700,
                                background: '#fef2f2',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '6px',
                                border: '1px solid #fecaca',
                              }}
                            >
                              Unassigned
                            </span>
                          )}
                        </td>

                        {/* Actions Cluster */}
                        <td>
                          <div className="table-action-cluster" style={{ justifyContent: 'flex-end' }}>
                            {/* Assign / Reassign Button */}
                            <button
                              type="button"
                              className="btn-action-icon btn-action-assign"
                              onClick={() => handleOpenAssignModal(item)}
                              disabled={['Resolved', 'Rejected'].includes(item.status)}
                              title={['Resolved', 'Rejected'].includes(item.status) ? `Cannot assign a ${item.status.toLowerCase()} complaint` : item.assignedTech ? 'Reassign Technician' : 'Assign Technician'}
                            >
                              <UserCheck size={15} />
                            </button>

                            <button
                              type="button"
                              className="btn-action-icon btn-action-remarks"
                              onClick={() => setDetailsTicket(item)}
                              title="View complaint details"
                              aria-label="View complaint details"
                            >
                              <Eye size={15} />
                            </button>

                            {/* Remarks Button */}
                            <button
                              type="button"
                              className="btn-action-icon btn-action-remarks"
                              onClick={() => handleOpenRemarksModal(item)}
                              title="Add or view admin remarks"
                            >
                              <MessageSquare size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {processedComplaints.length > 0 && (
              <div className="complaints-pagination">
                <span className="pagination-info">
                  Showing{' '}
                  <strong>
                    {(currentPage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(currentPage * ITEMS_PER_PAGE, processedComplaints.length)}
                  </strong>{' '}
                  of <strong>{processedComplaints.length}</strong> complaints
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
                      className={`btn-pagination ${
                        currentPage === pageNum ? 'btn-pagination--active' : ''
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
          </div>
        </main>
      </div>

      {/* ====================================================================
          1. Assign or Reassign Technician Modal
          ==================================================================== */}
      {assignModalOpen && selectedTicket && (
        <div
          className="modal-backdrop"
          onClick={() => setAssignModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {selectedTicket.assignedTech
                  ? 'Reassign Maintenance Specialist'
                  : 'Assign Maintenance Specialist'}
              </h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setAssignModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {/* Ticket Preview Box */}
              <div className="modal-ticket-preview">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="modal-ticket-id">{selectedTicket.id}</span>
                  <span className={getPriorityBadgeClass(selectedTicket.priority)}>
                    {selectedTicket.priority}
                  </span>
                </div>
                <div className="modal-ticket-title">{selectedTicket.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.25rem' }}>
                  Location: {selectedTicket.location}
                </div>
                {selectedTicket.assignedTech && (
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: '#2563eb',
                      fontWeight: 600,
                      marginTop: '0.35rem',
                    }}
                  >
                    Current: {selectedTicket.assignedTech}
                  </div>
                )}
              </div>

              {/* Technician Radio List */}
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
                  Click a technician to assign this complaint
                </label>
                <div className="tech-select-list">
                  {availableTechnicians.length === 0 ? (
                    <p style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                      No technician accounts yet — an admin can create one from
                      Manage Technicians.
                    </p>
                  ) : (
                    availableTechnicians.map((tech) => {
                      const techId = tech._id || tech.id
                      return (
                        <div
                          key={techId}
                          className={`tech-select-option ${
                            chosenTechId === techId ? 'tech-select-option--active' : ''
                          }`}
                          onClick={() => { setChosenTechId(techId); handleConfirmAssignment(techId) }}
                          role="button"
                          tabIndex={0}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '0.9rem' }}>
                              {tech.fullName}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                              {tech.department || 'Campus Technician'}
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              background: '#eaf2fe',
                              color: '#475569',
                              fontWeight: 700,
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                            }}
                          >
                            {tech.staffId || 'Technician'}
                          </span>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>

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
                onClick={() => handleConfirmAssignment()}
                disabled={!chosenTechId || isAssigning}
              >
                {selectedTicket.assignedTech ? 'Confirm Reassignment' : 'Dispatch Technician'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          2. Admin Remarks & History Modal
          ==================================================================== */}
      {remarksModalOpen && remarkTicket && (
        <div
          className="modal-backdrop"
          onClick={() => setRemarksModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Admin Remarks & Audit Log</h3>
              <button
                type="button"
                className="sidebar-close-btn"
                style={{ display: 'inline-flex' }}
                onClick={() => setRemarksModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {/* Ticket Preview Box */}
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">{remarkTicket.id}</span>
                <div className="modal-ticket-title">{remarkTicket.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                  Requester: {remarkTicket.studentName} ({remarkTicket.department})
                </div>
              </div>

              {/* Remarks History */}
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--navy)',
                    marginBottom: '0.5rem',
                  }}
                >
                  Previous Remarks ({remarkTicket.adminRemarks?.length || 0})
                </label>

                {remarkTicket.adminRemarks && remarkTicket.adminRemarks.length > 0 ? (
                  <div className="modal-remarks-history">
                    {remarkTicket.adminRemarks.map((r, index) => (
                      <div key={r.id || index} className="remark-bubble">
                        <div className="remark-meta">
                          <span className="remark-author">{r.author || 'Admin'}</span>
                          <span>
                            {r.createdAt
                              ? new Date(r.createdAt).toLocaleString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>
                        <p style={{ margin: 0, color: 'var(--slate)', lineHeight: 1.4 }}>{r.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '0.82rem', color: 'var(--muted)', fontStyle: 'italic', padding: '0.5rem 0' }}>
                    No administrative remarks have been logged for this ticket yet.
                  </p>
                )}
              </div>

              {/* Add a new remark — saved to the server and shown to the student */}
              <div>
                <label
                  htmlFor="admin-remark-text"
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--navy)',
                    marginBottom: '0.5rem',
                  }}
                >
                  Add Admin Remark
                </label>
                <textarea
                  id="admin-remark-text"
                  rows="3"
                  maxLength={1000}
                  placeholder="Write a remark for this ticket (the student will see it)..."
                  value={remarkText}
                  onChange={(e) => {
                    setRemarkText(e.target.value)
                    setRemarkError('')
                  }}
                  aria-invalid={Boolean(remarkError)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    border: remarkError ? '1px solid #dc2626' : '1px solid #dbe7f5',
                    borderRadius: '8px',
                    padding: '0.6rem 0.75rem',
                    fontSize: '0.88rem',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
                {remarkError && (
                  <p style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: '0.35rem' }}>
                    {remarkError}
                  </p>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-settings-cancel"
                onClick={() => setRemarksModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-settings-save"
                onClick={handleSaveRemark}
                disabled={isSavingRemark}
              >
                {isSavingRemark ? 'Saving...' : 'Save Remark'}
              </button>
            </div>
          </div>
        </div>
      )}


      {detailsTicket && (
        <div className="modal-backdrop" onClick={() => setDetailsTicket(null)} role="dialog" aria-modal="true">
          <div className="assign-modal-card" style={{ maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Complaint Details</h3>
              <button type="button" className="sidebar-close-btn" style={{ display: 'inline-flex' }} onClick={() => setDetailsTicket(null)} aria-label="Close details"><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">{detailsTicket.id}</span>
                <div className="modal-ticket-title">{detailsTicket.title}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: '0.25rem' }}>
                  {detailsTicket.category || 'General'} · {detailsTicket.location || '—'} · {detailsTicket.displayDate}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '0.75rem', fontSize: '0.88rem' }}>
                <div><strong>Reporter</strong><br />{detailsTicket.studentName}</div>
                <div><strong>Student ID</strong><br />{detailsTicket.studentId}</div>
                <div><strong>Email</strong><br />{detailsTicket.createdBy?.email || 'Not provided'}</div>
                <div><strong>Contact Phone</strong><br />{detailsTicket.reporterPhone || detailsTicket.createdBy?.phone || 'Not provided'}</div>
                <div><strong>Department</strong><br />{detailsTicket.department}</div>
                <div><strong>Priority</strong><br />{detailsTicket.priority}</div>
                <div><strong>Status</strong><br />{detailsTicket.status}</div>
                <div><strong>Assigned Technician</strong><br />{detailsTicket.assignedTech || 'Unassigned'}</div>
              </div>
              <div>
                <strong style={{ fontSize: '0.88rem' }}>Description</strong>
                <p style={{ margin: '0.35rem 0 0', color: 'var(--slate)', lineHeight: 1.55 }}>{detailsTicket.description || 'No description provided.'}</p>
              </div>
              <div>
                <strong style={{ fontSize: '0.88rem' }}>Uploaded Photos ({detailsTicket.attachments?.length || 0})</strong>
                {detailsTicket.attachments?.length ? (
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    {detailsTicket.attachments.map((att, i) => (
                      <button key={att.id || i} type="button" onClick={() => setEnlargedPhoto(att)} title="Click to enlarge" style={{ padding: 0, border: '1px solid #dbe7f5', borderRadius: '10px', overflow: 'hidden', cursor: 'zoom-in', background: '#fff' }}>
                        <img src={att.url} alt={att.name || `Complaint photo ${i + 1}`} style={{ width: '150px', height: '110px', objectFit: 'cover', display: 'block' }} />
                      </button>
                    ))}
                  </div>
                ) : <p style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>No photos uploaded with this complaint.</p>}
              </div>
              <div>
                <strong style={{ fontSize: '0.88rem' }}>Timeline</strong>
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', color: 'var(--slate)', fontSize: '0.86rem', lineHeight: 1.6 }}>
                  <li>Submitted{detailsTicket.displayDate ? ` on ${detailsTicket.displayDate}` : ''} by {detailsTicket.studentName}</li>
                  {detailsTicket.assignedTech && <li>Assigned to {detailsTicket.assignedTech}</li>}
                  <li>Current status: {detailsTicket.status}</li>
                  {(detailsTicket.adminRemarks || []).map((r, i) => <li key={r.id || i}>Admin remark: {r.text}</li>)}
                </ul>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-settings-cancel" onClick={() => { const t = detailsTicket; setDetailsTicket(null); handleOpenRemarksModal(t) }}>Remarks</button>
              <button type="button" className="btn-settings-save" onClick={() => setDetailsTicket(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {enlargedPhoto && (
        <div className="modal-backdrop" onClick={() => setEnlargedPhoto(null)} role="dialog" aria-modal="true" style={{ zIndex: 1200 }}>
          <img src={enlargedPhoto.url} alt={enlargedPhoto.name || 'Complaint photo'} style={{ maxWidth: '92vw', maxHeight: '90vh', borderRadius: '12px' }} onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {/* ====================================================================
          3. Status Change Confirmation Modal
          ==================================================================== */}
      {statusConfirmModalOpen && pendingStatusChange && (
        <div
          className="modal-backdrop"
          onClick={() => setStatusConfirmModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="confirm-dialog-card" onClick={(e) => e.stopPropagation()}>
            <div
              className={`confirm-icon-bubble ${
                pendingStatusChange.targetStatus === 'Rejected'
                  ? 'confirm-icon--danger'
                  : 'confirm-icon--success'
              }`}
            >
              {pendingStatusChange.targetStatus === 'Rejected' ? (
                <AlertTriangle size={26} />
              ) : (
                <CheckCircle2 size={26} />
              )}
            </div>

            <h3 className="confirm-title">
              {pendingStatusChange.targetStatus === 'Rejected'
                ? 'Reject Maintenance Request?'
                : 'Mark Complaint as Resolved?'}
            </h3>

            <p className="confirm-desc">
              {pendingStatusChange.targetStatus === 'Rejected' ? (
                <>
                  Are you sure you want to reject ticket{' '}
                  <strong>{pendingStatusChange.ticket.id}</strong> (
                  {pendingStatusChange.ticket.title})? The requester will be notified that this
                  maintenance request was declined.
                </>
              ) : (
                <>
                  Are you sure you want to mark ticket{' '}
                  <strong>{pendingStatusChange.ticket.id}</strong> as{' '}
                  <strong>Resolved</strong>? This will record the work as complete and invite the
                  student to submit feedback.
                </>
              )}
            </p>

            <div className="confirm-actions-row">
              <button
                type="button"
                className="btn-confirm-cancel"
                onClick={() => {
                  setStatusConfirmModalOpen(false)
                  setPendingStatusChange(null)
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`btn-confirm-proceed ${
                  pendingStatusChange.targetStatus === 'Rejected'
                    ? 'btn-confirm-proceed--danger'
                    : 'btn-confirm-proceed--success'
                }`}
                onClick={handleConfirmStatusChange}
              >
                Confirm {pendingStatusChange.targetStatus}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminComplaints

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
  Menu,
  MessageSquare,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import './ManageDepartments.css'
import { useAuth } from '../context/AuthContext'
import { listUsers, renameDepartment } from '../services/adminService'
import { getAllComplaints, normalizeComplaintForUI } from '../services/complaintService'

// Presentation-only palette for department cards (not data).
const DEPT_COLORS = ['#2563eb', '#0891b2', '#f59e0b', '#1e7fe0', '#10b981', '#0ea5e9', '#1e7fe0', '#ea580c']

const OPEN_STATUSES = ['Pending', 'Approved', 'Assigned', 'In Progress']

function ManageDepartments() {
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

  // Real data: departments are derived from user accounts (there is no
  // departments table or backend endpoint), with complaint counts joined
  // from the real complaint list. Nothing here is hardcoded.
  const [departments, setDepartments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  // Bumped to reload the derived departments (retry button).
  const [reloadKey, setReloadKey] = useState(0)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('name-asc') // 'name-asc' | 'complaints-desc' | 'techs-desc' | 'rate-desc'

  // Modals state (details only — departments are read-only).
  const [detailsModalOpen, setDetailsModalOpen] = useState(false)
  const [activeDept, setActiveDept] = useState(null)
  const [renameValue, setRenameValue] = useState('')
  const [isRenaming, setIsRenaming] = useState(false)

  useEffect(() => {
    const fetchDepartments = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const [usersRes, complaintsRes] = await Promise.all([
          listUsers(),
          getAllComplaints(),
        ])
      const users = Array.isArray(usersRes?.users) ? usersRes.users : []
      const complaints = (Array.isArray(complaintsRes?.complaints)
        ? complaintsRes.complaints
        : []
      )
        .map(normalizeComplaintForUI)
        .filter(Boolean)

      // Group accounts by their department field.
      const byDept = new Map()
      for (const u of users) {
        const name = (u.department || '').trim() || 'Not assigned'
        if (!byDept.has(name)) {
          byDept.set(name, {
            name,
            membersCount: 0,
            techniciansCount: 0,
            managersCount: 0,
            totalComplaints: 0,
            pendingComplaints: 0,
            resolvedComplaints: 0,
          })
        }
        const dept = byDept.get(name)
        dept.membersCount += 1
        if (u.role === 'technician') dept.techniciansCount += 1
        if (u.role === 'manager') dept.managersCount += 1
      }

      // Count complaints by the department of the user who submitted them.
      for (const c of complaints) {
        const name = (c.department || '').trim() || 'Not assigned'
        if (!byDept.has(name)) {
          byDept.set(name, {
            name,
            membersCount: 0,
            techniciansCount: 0,
            managersCount: 0,
            totalComplaints: 0,
            pendingComplaints: 0,
            resolvedComplaints: 0,
          })
        }
        const dept = byDept.get(name)
        dept.totalComplaints += 1
        if (c.status === 'Resolved') dept.resolvedComplaints += 1
        else if (OPEN_STATUSES.includes(c.status)) dept.pendingComplaints += 1
      }

      const derived = [...byDept.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((dept, i) => ({ ...dept, color: DEPT_COLORS[i % DEPT_COLORS.length] }))
      setDepartments(derived)
    } catch (err) {
      setLoadError(err?.message || 'Failed to load departments. Please try again.')
      setDepartments([])
    } finally {
      setIsLoading(false)
    }
  }

    fetchDepartments()
  }, [reloadKey])

  // Stats calculation
  const stats = useMemo(() => {
    return {
      totalDepts: departments.length,
      totalTechs: departments.reduce((acc, d) => acc + d.techniciansCount, 0),
      totalPending: departments.reduce((acc, d) => acc + d.pendingComplaints, 0),
      totalResolved: departments.reduce((acc, d) => acc + d.resolvedComplaints, 0),
    }
  }, [departments])

  // Department with the most pending complaints (for the alerts button).
  const busiestDept = useMemo(() => {
    if (departments.length === 0) return null
    return departments.reduce((top, d) =>
      d.pendingComplaints > (top?.pendingComplaints || 0) ? d : top
    , null)
  }, [departments])

  // Filtered and sorted departments
  const processedDepartments = useMemo(() => {
    const result = departments.filter((dept) => {
      const q = searchQuery.toLowerCase().trim()
      return !q || dept.name.toLowerCase().includes(q)
    })

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name)
      if (sortBy === 'complaints-desc') return b.totalComplaints - a.totalComplaints
      if (sortBy === 'techs-desc') return b.techniciansCount - a.techniciansCount
      if (sortBy === 'rate-desc') {
        const rateA = a.totalComplaints > 0 ? a.resolvedComplaints / a.totalComplaints : 0
        const rateB = b.totalComplaints > 0 ? b.resolvedComplaints / b.totalComplaints : 0
        return rateB - rateA
      }
      return 0
    })

    return result
  }, [departments, searchQuery, sortBy])

  // 1. View Department Details
  const handleOpenDetails = (dept) => {
    setActiveDept(dept)
    setRenameValue(dept.name)
    setDetailsModalOpen(true)
  }

  const handleRenameDepartment = async () => {
    const to = renameValue.trim()
    if (!activeDept || to.length < 3) {
      setToastMessage({ type: 'error', text: 'Enter a complete new department name (at least 3 characters).' })
      setTimeout(() => setToastMessage(null), 3500)
      return
    }
    setIsRenaming(true)
    try {
      const res = await renameDepartment(activeDept.name, to)
      setDetailsModalOpen(false)
      setReloadKey((k) => k + 1)
      setToastMessage({ type: 'success', text: res?.message || `Department renamed to ${to}.` })
      setTimeout(() => setToastMessage(null), 4000)
    } catch (err) {
      setToastMessage({ type: 'error', text: err?.message || 'Could not rename the department.' })
      setTimeout(() => setToastMessage(null), 4000)
    } finally { setIsRenaming(false) }
  }

  // Render department category icon (presentation only).
  const renderDeptIcon = (color) => (
    <div className="dept-icon-box" style={{ background: color }}>
      <Building2 size={22} color="#ffffff" />
    </div>
  )

  const resolutionRate = (dept) =>
    dept.totalComplaints > 0
      ? Math.round((dept.resolvedComplaints / dept.totalComplaints) * 100)
      : 100

  return (
    <div className="manage-depts-layout">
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
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            <span>Manage Users</span>
          </Link>

          <Link
            to="/admin/departments"
            className="sidebar-nav__item sidebar-nav__item--active"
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
      <div className="manage-depts-main">
        {/* Top Header Bar */}
        <header className="manage-depts-header-bar">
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
                <span>Facility Departments Directory</span>
                <span className="admin-portal-badge">{departments.length} Units</span>
              </h1>
              <p>Maintenance division structure, workforce allocation, and workload oversight.</p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text:
                    busiestDept && busiestDept.pendingComplaints > 0
                      ? `Departments alert: ${busiestDept.name} has ${busiestDept.pendingComplaints} complaint${busiestDept.pendingComplaints === 1 ? '' : 's'} awaiting technician pickup.`
                      : 'No department has complaints awaiting technician pickup.',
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
                    to="/admin/departments"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Building2 size={15} />
                    <span>Manage Departments</span>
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
        <main className="manage-depts-content">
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

          {/* Read-only note: there is no departments backend yet. */}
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
            Departments come from user accounts. Open a department to rename it for all its members at once.
          </div>

          {isLoading ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '4rem 1.5rem',
                textAlign: 'center',
              }}
              role="status"
              aria-live="polite"
            >
              <Building2 size={36} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', fontWeight: 700 }}>
                Loading departments…
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
                Deriving departments from user accounts and complaints.
              </p>
            </div>
          ) : loadError ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '4rem 1.5rem',
                textAlign: 'center',
              }}
              role="alert"
            >
              <AlertCircle size={36} style={{ color: '#dc2626', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', fontWeight: 700 }}>
                Could not load departments.
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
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
          {/* ================================================================
              1. Top Statistics Quick Strip
              ================================================================ */}
          <div className="depts-stats-strip">
            <div className="dept-stat-card">
              <div>
                <span className="dept-stat-label">Facility Divisions</span>
                <div className="dept-stat-val">{stats.totalDepts}</div>
              </div>
              <div className="dept-stat-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                <Building2 size={20} />
              </div>
            </div>

            <div className="dept-stat-card">
              <div>
                <span className="dept-stat-label">Assigned Technicians</span>
                <div className="dept-stat-val" style={{ color: '#1e7fe0' }}>
                  {stats.totalTechs}
                </div>
              </div>
              <div className="dept-stat-icon" style={{ background: '#f0f9ff', color: '#1e7fe0' }}>
                <HardHat size={20} />
              </div>
            </div>

            <div className="dept-stat-card">
              <div>
                <span className="dept-stat-label">Pending Complaints</span>
                <div className="dept-stat-val" style={{ color: '#d97706' }}>
                  {stats.totalPending}
                </div>
              </div>
              <div className="dept-stat-icon" style={{ background: '#fffbeb', color: '#d97706' }}>
                <Wrench size={20} />
              </div>
            </div>

            <div className="dept-stat-card">
              <div>
                <span className="dept-stat-label">Resolved Complaints</span>
                <div className="dept-stat-val" style={{ color: '#059669' }}>
                  {stats.totalResolved}
                </div>
              </div>
              <div className="dept-stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                <CheckCircle2 size={20} />
              </div>
            </div>
          </div>

          {/* ================================================================
              2. Toolbar (Search, Sort, Table/Card Switcher)
              ================================================================ */}
          <div className="depts-toolbar-card">
            <div className="depts-toolbar-left">
              <div className="depts-search-wrap">
                <Search size={16} className="depts-search-icon" />
                <input
                  type="text"
                  className="depts-search-input"
                  placeholder="Search by department name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <select
                className="filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort departments"
              >
                <option value="name-asc">Name (A → Z)</option>
                <option value="complaints-desc">Complaints (Highest First)</option>
                <option value="techs-desc">Technicians (Most First)</option>
                <option value="rate-desc">Resolution Rate (%)</option>
              </select>
            </div>

            <div className="depts-toolbar-right">
              {searchQuery && (
                <button
                  type="button"
                  className="btn-clear-filters"
                  onClick={() => setSearchQuery('')}
                >
                  <RotateCcw size={13} />
                  <span>Clear Search</span>
                </button>
              )}

              {/* View Mode Toggle */}
              <div className="view-mode-toggle" aria-label="Toggle view mode">
                <button
                  type="button"
                  className={`view-mode-btn ${viewMode === 'cards' ? 'view-mode-btn--active' : ''
                    }`}
                  onClick={() => setViewMode('cards')}
                  title="Card Grid View"
                >
                  <LayoutGrid size={16} />
                </button>
                <button
                  type="button"
                  className={`view-mode-btn ${viewMode === 'table' ? 'view-mode-btn--active' : ''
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
              3. Departments Grid or Table View (read-only)
              ================================================================ */}
          {departments.length === 0 ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '4rem 1.5rem',
                textAlign: 'center',
              }}
            >
              <Building2 size={36} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', fontWeight: 700 }}>
                No departments yet
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
                Departments appear here once user accounts have a department.
              </p>
            </div>
          ) : processedDepartments.length === 0 ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid var(--border)',
                borderRadius: '16px',
                padding: '4rem 1.5rem',
                textAlign: 'center',
              }}
            >
              <Building2 size={36} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--navy)', fontWeight: 700 }}>
                No departments found
              </h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
                No department matched your search query. Try typing another division keyword.
              </p>
            </div>
          ) : viewMode === 'cards' ? (
            /* Cards View */
            <div className="depts-grid-view">
              {processedDepartments.map((dept) => {
                const rate = resolutionRate(dept)

                return (
                  <div key={dept.name} className="dept-card">
                    <div>
                      {/* Header */}
                      <div className="dept-card__header">
                        <div className="dept-header-left">
                          {renderDeptIcon(dept.color)}
                          <div>
                            <h3 className="dept-name-title">{dept.name}</h3>
                            <span className="dept-id-chip">{dept.membersCount} members</span>
                          </div>
                        </div>
                      </div>

                      {/* Members */}
                      <div className="dept-head-row" style={{ marginTop: '0.85rem' }}>
                        <span className="dept-head-label">Members:</span>
                        <span>{dept.membersCount} accounts ({dept.managersCount} manager{dept.managersCount === 1 ? '' : 's'})</span>
                      </div>
                    </div>

                    <div>
                      {/* Metrics Box */}
                      <div className="dept-metrics-box">
                        <div className="dept-metric-item">
                          <span className="dept-metric-num" style={{ color: '#1e7fe0' }}>
                            {dept.techniciansCount}
                          </span>
                          <span className="dept-metric-label">Technicians</span>
                        </div>

                        <div className="dept-metric-item">
                          <span className="dept-metric-num" style={{ color: '#d97706' }}>
                            {dept.pendingComplaints}
                          </span>
                          <span className="dept-metric-label">Pending</span>
                        </div>

                        <div className="dept-metric-item">
                          <span className="dept-metric-num" style={{ color: '#059669' }}>
                            {dept.resolvedComplaints}
                          </span>
                          <span className="dept-metric-label">Resolved</span>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="dept-resolution-progress" style={{ marginTop: '0.85rem' }}>
                        <div className="resolution-progress-meta">
                          <span>Resolution Rate</span>
                          <span>{rate}%</span>
                        </div>
                        <div className="resolution-progress-track">
                          <div
                            className="resolution-progress-fill"
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="dept-card__actions">
                      <button
                        type="button"
                        className="btn-tech-card-action"
                        onClick={() => handleOpenDetails(dept)}
                      >
                        <Eye size={14} />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* Table View */
            <div className="depts-table-card">
              <table className="manage-depts-table">
                <thead>
                  <tr>
                    <th>Department Name</th>
                    <th>Members</th>
                    <th>Technicians</th>
                    <th>Pending</th>
                    <th>Resolved</th>
                    <th>Total Complaints</th>
                    <th>Resolution Rate</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {processedDepartments.map((dept) => {
                    const rate = resolutionRate(dept)

                    return (
                      <tr key={dept.name}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            {renderDeptIcon(dept.color)}
                            <div>
                              <span style={{ fontWeight: 700, color: 'var(--navy)', display: 'block' }}>
                                {dept.name}
                              </span>
                              <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                                {dept.managersCount} manager{dept.managersCount === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                            {dept.membersCount}
                          </span>
                        </td>

                        <td>
                          <span style={{ fontWeight: 700, color: '#1e7fe0' }}>
                            {dept.techniciansCount} Techs
                          </span>
                        </td>

                        <td>
                          <span style={{ fontWeight: 700, color: '#d97706' }}>
                            {dept.pendingComplaints}
                          </span>
                        </td>

                        <td>
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            {dept.resolvedComplaints}
                          </span>
                        </td>

                        <td>
                          <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                            {dept.totalComplaints}
                          </span>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <div
                              style={{
                                width: '48px',
                                height: '6px',
                                background: '#eaf2fe',
                                borderRadius: '4px',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${rate}%`,
                                  height: '100%',
                                  background: '#10b981',
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#059669' }}>
                              {rate}%
                            </span>
                          </div>
                        </td>

                        <td>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              justifyContent: 'flex-end',
                            }}
                          >
                            <button
                              type="button"
                              className="btn-action-icon"
                              onClick={() => handleOpenDetails(dept)}
                              title="View Details"
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {/* ====================================================================
          View Department Details Modal (read-only — derived data only)
          ==================================================================== */}
      {detailsModalOpen && activeDept && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailsModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="assign-modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Department Profile & Diagnostics</h3>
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
              <div className="dept-details-hero">
                {renderDeptIcon(activeDept.color)}
                <div>
                  <h3 style={{ fontSize: '1.2rem', color: 'var(--navy)', fontWeight: 800 }}>
                    {activeDept.name}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                    <span className="dept-id-chip">{activeDept.membersCount} members</span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)', fontWeight: 600 }}>
                      Derived from user accounts
                    </span>
                  </div>
                </div>
              </div>

              <div className="tech-details-grid">
                <div className="tech-detail-box">
                  <label>Member Accounts</label>
                  <span style={{ color: 'var(--navy)' }}>{activeDept.membersCount} Members</span>
                </div>

                <div className="tech-detail-box">
                  <label>Assigned Technicians</label>
                  <span style={{ color: '#1e7fe0' }}>{activeDept.techniciansCount} Specialists</span>
                </div>

                <div className="tech-detail-box">
                  <label>Managers</label>
                  <span style={{ color: 'var(--navy)' }}>{activeDept.managersCount} Managers</span>
                </div>

                <div className="tech-detail-box">
                  <label>Pending Complaints</label>
                  <span style={{ color: '#d97706' }}>{activeDept.pendingComplaints} Pending</span>
                </div>

                <div className="tech-detail-box">
                  <label>Resolved Complaints</label>
                  <span style={{ color: '#059669' }}>{activeDept.resolvedComplaints} Completed</span>
                </div>

                <div className="tech-detail-box">
                  <label>Total Logged</label>
                  <span style={{ color: 'var(--navy)' }}>{activeDept.totalComplaints} Tickets</span>
                </div>

                <div className="tech-detail-box" style={{ gridColumn: '1 / -1' }}>
                  <label>Resolution Rate</label>
                  <span style={{ color: '#059669' }}>{resolutionRate(activeDept)}%</span>
                </div>
              </div>

              <div style={{ marginTop: '1rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)' }}>Rename department</label>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={120} style={{ flex: 1, padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: '10px' }} aria-label="New department name" />
                  <button type="button" className="btn-settings-cancel" disabled={isRenaming} onClick={handleRenameDepartment}>{isRenaming ? 'Renaming…' : 'Rename'}</button>
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: '0.4rem' }}>Renaming updates every account in this department.</p>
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
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ManageDepartments

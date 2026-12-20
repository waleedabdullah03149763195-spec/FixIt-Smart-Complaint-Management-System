import { logoutUser } from '../services/authService'
import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import './AdminDashboard.css'
import { useAuth } from '../context/AuthContext'
import { getOverviewReport } from '../services/reportService'
import { removeDemoData, seedDemoData } from '../services/adminService'
import {
  getAllComplaints,
  normalizeComplaintForUI,
  getAvailableTechnicians,
  assignTechnician,
} from '../services/complaintService'

// Presentation-only palette for the category chart (not data).
const CHART_COLORS = ['#2563eb', '#0891b2', '#f59e0b', '#7c3aed', '#10b981', '#ec4899']

const PRIORITY_ORDER = [
  { key: 'Urgent', color: '#dc2626' },
  { key: 'High', color: '#f59e0b' },
  { key: 'Medium', color: '#3b82f6' },
  { key: 'Low', color: '#64748b' },
]

const IN_PROGRESS_STATUSES = ['Pending', 'Approved', 'Assigned', 'In Progress']

function formatRelativeTime(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = Date.now() - date.getTime()
  if (diffMs < 0) return 'Just now'
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Complaint IDs are UUIDs — show the first 8 characters in tables and
// activity items, with the full ID kept in links and title attributes.
function shortComplaintId(id) {
  return String(id || '').slice(0, 8)
}

function AdminDashboard() {
  const { user } = useAuth()
  const displayName = user?.fullName?.trim() || 'there'
  const firstName = displayName === 'there' ? 'there' : displayName.split(' ')[0]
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

  // Filters & search state
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [dateRange, setDateRange] = useState('This Month')
  const [toastMessage, setToastMessage] = useState(null)

  // Real data from the API (no hardcoded complaints or activity).
  const [complaints, setComplaints] = useState([])
  const [overview, setOverview] = useState(null)
  const [technicians, setTechnicians] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  // Bumped to reload the dashboard (retry button).
  const [reloadKey, setReloadKey] = useState(0)

  // Quick Assign Modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [chosenTechId, setChosenTechId] = useState('')
  const [isAssigning, setIsAssigning] = useState(false)

  useEffect(() => {
    const fetchDashboard = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const [overviewRes, complaintsRes, techsRes] = await Promise.all([
          getOverviewReport(),
          getAllComplaints(),
          getAvailableTechnicians(),
        ])
        setOverview(overviewRes?.overview || null)
        const list = Array.isArray(complaintsRes?.complaints) ? complaintsRes.complaints : []
        setComplaints(list.map(normalizeComplaintForUI).filter(Boolean))
        setTechnicians(Array.isArray(techsRes?.technicians) ? techsRes.technicians : [])
      } catch (err) {
        setLoadError(err?.message || 'Failed to load dashboard data. Please try again.')
        setComplaints([])
        setOverview(null)
      } finally {
        setIsLoading(false)
      }
    }

    fetchDashboard()
  }, [reloadKey])

  // Table-ready view of the real complaints: submitter name and assigned
  // technician resolved from the joined creator / technician records.
  const displayComplaints = useMemo(() => {
    return complaints.map((c) => {
      const creator =
        c.createdBy && typeof c.createdBy === 'object' ? c.createdBy : null
      return {
        ...c,
        shortId: shortComplaintId(c.id),
        studentName: creator?.fullName || 'Unknown reporter',
        assignedTech: c.technician?.name || null,
      }
    })
  }, [complaints])

  // Filtered complaints calculation
  const filteredComplaints = useMemo(() => {
    return displayComplaints.filter((item) => {
      const matchesSearch =
        item.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.shortId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.location.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesStatus = statusFilter === 'All' || item.status === statusFilter
      const matchesPriority = priorityFilter === 'All' || item.priority === priorityFilter

      return matchesSearch && matchesStatus && matchesPriority
    })
  }, [displayComplaints, searchQuery, statusFilter, priorityFilter])

  // KPI numbers: prefer the overview report, fall back to the loaded list.
  const kpis = useMemo(() => {
    const total = overview?.totalComplaints ?? complaints.length
    const pending = overview?.pendingComplaints ?? complaints.filter((c) => c.status === 'Pending').length
    const inProgress =
      overview?.inProgressComplaints ??
      complaints.filter((c) => c.status === 'In Progress').length
    const resolved = overview?.resolvedComplaints ?? complaints.filter((c) => c.status === 'Resolved').length
    const urgentUnassigned = complaints.filter(
      (c) => c.priority === 'Urgent' && !c.assignedTechnician && c.status !== 'Resolved' && c.status !== 'Rejected'
    ).length
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0
    return {
      total,
      pending,
      inProgress,
      resolved,
      urgentUnassigned,
      resolutionRate,
      totalTechnicians: overview?.totalTechnicians ?? 0,
      averageResolutionTimeHours: overview?.averageResolutionTimeHours ?? null,
    }
  }, [overview, complaints])

  // Monthly trend for the last 6 months, derived from the real complaints:
  // logged = created in that month; resolved = marked resolved in that month.
  const monthlyTrend = useMemo(() => {
    const months = []
    const now = new Date()
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        logged: 0,
        resolved: 0,
      })
    }
    const byKey = new Map(months.map((m) => [m.key, m]))
    for (const c of complaints) {
      const created = c.date ? new Date(c.date) : null
      if (created && !Number.isNaN(created.getTime())) {
        const entry = byKey.get(`${created.getFullYear()}-${created.getMonth()}`)
        if (entry) entry.logged += 1
      }
      if (c.status === 'Resolved') {
        const updated = c.updatedAt ? new Date(c.updatedAt) : null
        if (updated && !Number.isNaN(updated.getTime())) {
          const entry = byKey.get(`${updated.getFullYear()}-${updated.getMonth()}`)
          if (entry) entry.resolved += 1
        }
      }
    }
    return months
  }, [complaints])

  // Complaints by category, from the real complaint list.
  const categoryBreakdown = useMemo(() => {
    const counts = new Map()
    for (const c of complaints) {
      const name = c.category || 'Uncategorized'
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    const total = complaints.length || 1
    return [...counts.entries()]
      .map(([name, count], i) => ({
        name,
        count,
        percent: Math.round((count / total) * 100),
        color: CHART_COLORS[i % CHART_COLORS.length],
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
  }, [complaints])

  // Priority distribution, from the real complaint list.
  const priorityCounts = useMemo(() => {
    const counts = { Urgent: 0, High: 0, Medium: 0, Low: 0 }
    for (const c of complaints) {
      if (Object.prototype.hasOwnProperty.call(counts, c.priority)) {
        counts[c.priority] += 1
      }
    }
    return counts
  }, [complaints])

  // Activity feed derived from real complaint data — recent submissions,
  // dispatches and resolutions. Never invented names or events.
  const activities = useMemo(() => {
    const sorted = [...displayComplaints]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.date || 0) - new Date(a.updatedAt || a.date || 0)
      )
      .slice(0, 5)
    return sorted.map((c) => {
      if (c.status === 'Resolved') {
        return {
          id: c.id,
          type: 'resolution',
          title: `Complaint Resolved: #${c.shortId}`,
          desc: `${c.title} — marked resolved.`,
          time: formatRelativeTime(c.updatedAt || c.date),
        }
      }
      if (c.priority === 'Urgent' && IN_PROGRESS_STATUSES.includes(c.status)) {
        return {
          id: c.id,
          type: 'urgent',
          title: `Urgent Ticket Logged: #${c.shortId}`,
          desc: `${c.title} — awaiting dispatch.`,
          time: formatRelativeTime(c.date),
        }
      }
      if (c.assignedTech) {
        return {
          id: c.id,
          type: 'dispatch',
          title: `Work Order Dispatched for #${c.shortId}`,
          desc: `${c.assignedTech} assigned to ${c.title}.`,
          time: formatRelativeTime(c.updatedAt || c.date),
        }
      }
      return {
        id: c.id,
        type: 'submission',
        title: `Complaint Logged: #${c.shortId}`,
        desc: `${c.title} — submitted by ${c.studentName}.`,
        time: formatRelativeTime(c.date),
      }
    })
  }, [displayComplaints])

  // Open Assign Modal for a ticket
  const handleOpenAssignModal = (ticket) => {
    if (!ticket) return
    setSelectedTicket(ticket)
    setChosenTechId(technicians.length > 0 ? technicians[0]._id || technicians[0].id : '')
    setAssignModalOpen(true)
  }

  // Confirm technician assignment through the real API, then reload.
  const handleConfirmAssignment = async () => {
    if (!selectedTicket || !chosenTechId) return
    setIsAssigning(true)
    try {
      await assignTechnician(selectedTicket.id, chosenTechId)
      const res = await getAllComplaints()
      const list = Array.isArray(res?.complaints) ? res.complaints : []
      setComplaints(list.map(normalizeComplaintForUI).filter(Boolean))
      const tech = technicians.find((t) => (t._id || t.id) === chosenTechId)
      setAssignModalOpen(false)
      setToastMessage({
        type: 'success',
        text: `Technician ${tech?.fullName || 'selected'} successfully dispatched to ticket #${shortComplaintId(selectedTicket.id)}!`,
      })
      setTimeout(() => setToastMessage(null), 4000)
    } catch (err) {
      setToastMessage({
        type: 'error',
        text: err?.message || 'Could not assign the technician. Please try again.',
      })
      setTimeout(() => setToastMessage(null), 4000)
    } finally {
      setIsAssigning(false)
    }
  }

  // Report export is not wired to a backend endpoint yet — say so honestly.
  const handleExportReport = () => {
    setToastMessage({
      type: 'info',
      text: 'Report export is not available yet.',
    })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Priority color helper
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

  // Status color helper
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Pending':
        return 'badge-status badge-status--pending'
      case 'Approved':
      case 'Assigned':
      case 'In Progress':
        return 'badge-status badge-status--progress'
      case 'Resolved':
        return 'badge-status badge-status--resolved'
      default:
        return 'badge-status badge-status--rejected'
    }
  }

  const trendMax = Math.max(1, ...monthlyTrend.map((m) => Math.max(m.logged, m.resolved)))
  const trendRangeLabel =
    monthlyTrend.length > 0
      ? `${monthlyTrend[0].label} – ${monthlyTrend[monthlyTrend.length - 1].label} ${new Date().getFullYear()}`
      : ''

  return (
    <div className="admin-layout">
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
            <span className="sidebar-logo__icon" style={{ background: '#0284c7' }}>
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
            className="sidebar-nav__item sidebar-nav__item--active"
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
              style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
            >{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Content Container
          ==================================================================== */}
      <div className="admin-main">
        {/* Top Header Bar */}
        <header className="admin-header-bar">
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
                <span>Welcome, {firstName}</span>
                <span className="admin-portal-badge">Live Operations</span>
              </h1>
              <p>Campus maintenance command center • System health and real-time technician dispatch.</p>
            </div>
          </div>

          <div className="admin-header-controls">
            {/* Date filter dropdown */}
            <select
              className="date-filter-select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              aria-label="Filter date range"
            >
              <option value="Today">Today (Real-time)</option>
              <option value="This Week">This Week</option>
              <option value="This Month">This Month</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="All Academic Year">All Academic Year</option>
            </select>

            <button
              type="button"
              className="admin-btn-action"
              title="Load demo students, technicians, managers and complaints for testing"
              onClick={async () => {
                if (!window.confirm('Load demo data? 15 students, 12 technicians, 6 managers and 20 complaints will be added for testing.')) return
                try {
                  const r = await seedDemoData()
                  setToastMessage({ type: 'success', text: r?.message || 'Demo data loaded.' })
                  setTimeout(() => window.location.reload(), 1200)
                } catch (e) {
                  setToastMessage({ type: 'error', text: e?.message || 'Could not load demo data.' })
                }
              }}
            >
              <span>Load Demo Data</span>
            </button>

            <button
              type="button"
              className="admin-btn-action"
              title="Remove only demo data; real accounts stay"
              onClick={async () => {
                if (!window.confirm('Remove demo data? Only demo accounts and their complaints will be deleted. Your admin and real accounts stay.')) return
                try {
                  const r = await removeDemoData()
                  setToastMessage({ type: 'success', text: r?.message || 'Demo data removed.' })
                  setTimeout(() => window.location.reload(), 1200)
                } catch (e) {
                  setToastMessage({ type: 'error', text: e?.message || 'Could not remove demo data.' })
                }
              }}
            >
              <span>Remove Demo Data</span>
            </button>

            {/* Quick Export Button */}
            <button
              type="button"
              className="admin-btn-action"
              onClick={handleExportReport}
              title="Export operational summary"
            >
              <Download size={15} />
              <span>Export Report</span>
            </button>

            {/* Notifications Icon */}
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                setToastMessage({
                  type: 'info',
                  text:
                    kpis.urgentUnassigned > 0
                      ? `${kpis.urgentUnassigned} urgent ticket${kpis.urgentUnassigned === 1 ? '' : 's'} awaiting assignment.`
                      : 'No urgent tickets awaiting assignment.',
                })
              }
              aria-label="Admin alerts"
            >
              <Bell size={18} />
              {kpis.urgentUnassigned > 0 && (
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
              )}
            </button>

            {/* Admin Profile Dropdown */}
            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
              >
                <div
                  className="profile-avatar-thumb"
                  style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                >
                  {userInitials}
                </div>
                <span className="profile-menu-name">{displayName}</span>
                <ChevronDown size={14} color="#64748b" />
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
                    <span>Admin Overview</span>
                  </Link>
                  <Link
                    to="/admin/settings"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Settings size={15} />
                    <span>Portal Settings</span>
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

        {/* ================================================================
            Admin Dashboard Content
            ================================================================ */}
        <main className="admin-content">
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

          {isLoading ? (
            <div
              className="admin-table-card"
              style={{ padding: '4rem 1.5rem', textAlign: 'center' }}
              role="status"
              aria-live="polite"
            >
              <Clock size={32} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                Loading dashboard data…
              </p>
              <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                Fetching live complaints and system overview.
              </p>
            </div>
          ) : loadError ? (
            <div
              className="admin-table-card"
              style={{ padding: '4rem 1.5rem', textAlign: 'center' }}
              role="alert"
            >
              <AlertCircle size={32} style={{ color: '#dc2626', margin: '0 auto 0.75rem' }} />
              <p style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>
                Could not load dashboard data.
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
          {/* ================================================================
              1. Key Performance Indicator Cards (KPIs)
              ================================================================ */}
          <div className="admin-metrics-grid">
            {/* Total Complaints */}
            <div className="metric-card">
              <div className="metric-card__top">
                <div>
                  <span className="metric-card__label">Total Complaints</span>
                  <div className="metric-card__value">{kpis.total}</div>
                </div>
                <div className="metric-icon-wrap metric-icon--blue">
                  <FileText size={22} />
                </div>
              </div>
              <div className="metric-card__bottom">
                <span className="metric-pill-up">
                  <TrendingUp size={13} />
                  {kpis.resolutionRate}%
                </span>
                <span>resolved overall</span>
              </div>
            </div>

            {/* Pending */}
            <div className="metric-card">
              <div className="metric-card__top">
                <div>
                  <span className="metric-card__label">Pending Review</span>
                  <div className="metric-card__value" style={{ color: '#d97706' }}>
                    {kpis.pending}
                  </div>
                </div>
                <div className="metric-icon-wrap metric-icon--amber">
                  <Clock size={22} />
                </div>
              </div>
              <div className="metric-card__bottom">
                <span className="metric-pill-pending">{kpis.urgentUnassigned} urgent tickets</span>
                <span>requiring technician dispatch</span>
              </div>
            </div>

            {/* In Progress */}
            <div className="metric-card">
              <div className="metric-card__top">
                <div>
                  <span className="metric-card__label">In Progress</span>
                  <div className="metric-card__value" style={{ color: '#2563eb' }}>
                    {kpis.inProgress}
                  </div>
                </div>
                <div className="metric-icon-wrap metric-icon--indigo">
                  <Wrench size={22} />
                </div>
              </div>
              <div className="metric-card__bottom">
                <span style={{ color: '#2563eb', fontWeight: 700 }}>{kpis.totalTechnicians} Technicians</span>
                <span>registered on campus</span>
              </div>
            </div>

            {/* Resolved */}
            <div className="metric-card">
              <div className="metric-card__top">
                <div>
                  <span className="metric-card__label">Resolved</span>
                  <div className="metric-card__value" style={{ color: '#059669' }}>
                    {kpis.resolved}
                  </div>
                </div>
                <div className="metric-icon-wrap metric-icon--emerald">
                  <CheckCircle2 size={22} />
                </div>
              </div>
              <div className="metric-card__bottom">
                <span className="metric-pill-up">
                  <Check size={13} strokeWidth={3} />
                  {kpis.resolutionRate}%
                </span>
                <span>
                  {kpis.averageResolutionTimeHours != null
                    ? `avg. resolution ${kpis.averageResolutionTimeHours} hrs`
                    : 'resolution rate'}
                </span>
              </div>
            </div>
          </div>

          {/* ================================================================
              2. Quick Action Tiles
              ================================================================ */}
          <div className="admin-quick-actions-bar">
            <button
              type="button"
              className="quick-action-tile"
              onClick={() => {
                const unassignedTicket =
                  displayComplaints.find((c) => !c.assignedTech) || null
                if (unassignedTicket) {
                  handleOpenAssignModal(unassignedTicket)
                } else {
                  setToastMessage({
                    type: 'info',
                    text:
                      displayComplaints.length === 0
                        ? 'No complaints yet — nothing to assign.'
                        : 'All complaints already have a technician assigned.',
                  })
                  setTimeout(() => setToastMessage(null), 3500)
                }
              }}
            >
              <div className="quick-action-icon">
                <UserCheck size={20} />
              </div>
              <div>
                <span className="quick-action-title">Assign Technician</span>
                <span className="quick-action-sub">Dispatch to unassigned tickets</span>
              </div>
            </button>

            <Link
              to="/admin/users"
              className="quick-action-tile"
            >
              <div className="quick-action-icon">
                <Users size={20} />
              </div>
              <div>
                <span className="quick-action-title">Manage Users</span>
                <span className="quick-action-sub">Student & staff directory</span>
              </div>
            </Link>

            <Link
              to="/admin/technicians"
              className="quick-action-tile"
            >
              <div className="quick-action-icon">
                <HardHat size={20} />
              </div>
              <div>
                <span className="quick-action-title">Technician Roster</span>
                <span className="quick-action-sub">View on-duty work orders</span>
              </div>
            </Link>

            <button
              type="button"
              className="quick-action-tile"
              onClick={handleExportReport}
            >
              <div className="quick-action-icon">
                <FileSpreadsheet size={20} />
              </div>
              <div>
                <span className="quick-action-title">Generate Report</span>
                <span className="quick-action-sub">Download monthly analytics</span>
              </div>
            </button>
          </div>

          {/* ================================================================
              3. Visual Analytics & Charts Section
              ================================================================ */}
          <div className="admin-analytics-grid">
            {/* Left Column: Complaint Trends Bar Chart */}
            <div className="analytics-card">
              <div className="analytics-card__header">
                <h3 className="analytics-card__title">
                  <TrendingUp size={18} style={{ color: 'var(--primary)' }} />
                  <span>Complaint Influx & Resolution Trends</span>
                </h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 }}>
                  {trendRangeLabel}
                </span>
              </div>

              <div className="analytics-card__body">
                <div className="chart-container">
                  <div className="chart-bars-wrap">
                    {monthlyTrend.map((item) => {
                      const loggedHeight = `${(item.logged / trendMax) * 100}%`
                      const resolvedHeight = `${(item.resolved / trendMax) * 100}%`

                      return (
                        <div key={item.label} className="chart-bar-col">
                          <div className="bar-tooltip">
                            {item.label}: {item.logged} logged, {item.resolved} resolved
                          </div>
                          <div className="chart-bar-group">
                            <div
                              className="bar-pill bar-pill--logged"
                              style={{ height: loggedHeight }}
                              title={`Logged: ${item.logged}`}
                            />
                            <div
                              className="bar-pill bar-pill--resolved"
                              style={{ height: resolvedHeight }}
                              title={`Resolved: ${item.resolved}`}
                            />
                          </div>
                          <span className="chart-bar-label">{item.label}</span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="chart-legend">
                    <div className="legend-item">
                      <span className="legend-dot" style={{ background: '#2563eb' }} />
                      <span>Complaints Logged</span>
                    </div>
                    <div className="legend-item">
                      <span className="legend-dot" style={{ background: '#059669' }} />
                      <span>Complaints Resolved</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Complaints by Category & Priority Distribution */}
            <div className="analytics-card">
              <div className="analytics-card__header">
                <h3 className="analytics-card__title">
                  <Building2 size={18} style={{ color: '#7c3aed' }} />
                  <span>Complaints by Category</span>
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Volume Share</span>
              </div>

              <div className="analytics-card__body">
                {categoryBreakdown.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--muted)', padding: '1rem 0' }}>
                    No complaints logged yet.
                  </p>
                ) : (
                  <div className="dept-bars-list">
                    {categoryBreakdown.map((dept) => (
                      <div key={dept.name} className="dept-bar-item">
                        <div className="dept-bar-meta">
                          <span className="dept-bar-name">{dept.name}</span>
                          <span className="dept-bar-stats">
                            {dept.count} tickets ({dept.percent}%)
                          </span>
                        </div>
                        <div className="dept-progress-track">
                          <div
                            className="dept-progress-fill"
                            style={{
                              width: `${dept.percent}%`,
                              background: dept.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Priority Distribution Segmented Bar */}
                <div className="priority-distribution-box">
                  <div className="priority-distribution-title">Priority Distribution</div>
                  <div className="priority-segmented-bar">
                    {PRIORITY_ORDER.map(({ key, color }) => {
                      const count = priorityCounts[key] || 0
                      const width = kpis.total > 0 ? (count / kpis.total) * 100 : 0
                      return (
                        <div
                          key={key}
                          className="p-segment"
                          style={{ width: `${width}%`, background: color }}
                          title={`${key}: ${width.toFixed(0)}%`}
                        />
                      )
                    })}
                  </div>

                  <div className="priority-legend-chips">
                    {PRIORITY_ORDER.map(({ key, color }) => {
                      const count = priorityCounts[key] || 0
                      const percent = kpis.total > 0 ? Math.round((count / kpis.total) * 100) : 0
                      return (
                        <div key={key} className="priority-chip">
                          <span className="priority-chip-name" style={{ color }}>
                            ● {key}
                          </span>
                          <span className="priority-chip-val">{percent}% ({count})</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================================
              4. Recent Complaints Table & System Activity
              ================================================================ */}
          <div className="admin-analytics-grid">
            {/* Table Container (7 cols) */}
            <div className="admin-table-card">
              <div className="table-toolbar">
                <div className="table-toolbar-left">
                  <div className="admin-search-wrap">
                    <Search size={16} className="admin-search-icon" />
                    <input
                      type="text"
                      className="admin-search-input"
                      placeholder="Search by ID, title, student, or room..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>

                <div className="table-toolbar-right">
                  <select
                    className="table-filter-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by Status"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Rejected">Rejected</option>
                  </select>

                  <select
                    className="table-filter-select"
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    aria-label="Filter by Priority"
                  >
                    <option value="All">All Priorities</option>
                    <option value="Urgent">Urgent</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Complaint & Location</th>
                      <th>Student</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Assigned Tech</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {complaints.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                          <AlertCircle size={28} style={{ color: '#94a3b8', margin: '0 auto 0.5rem' }} />
                          <p style={{ fontWeight: 600, color: 'var(--navy)' }}>
                            No complaints yet.
                          </p>
                          <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                            Complaints submitted by users will appear here.
                          </p>
                        </td>
                      </tr>
                    ) : filteredComplaints.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                          <AlertCircle size={28} style={{ color: '#94a3b8', margin: '0 auto 0.5rem' }} />
                          <p style={{ fontWeight: 600, color: 'var(--navy)' }}>
                            No complaints matching active filters.
                          </p>
                          <p style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                            Try adjusting your search terms or filter selections.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredComplaints.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <Link to="/admin/complaints" className="ticket-id-link" title={item.id}>
                              #{item.shortId}
                            </Link>
                          </td>
                          <td>
                            <span className="table-complaint-title">{item.title}</span>
                            <span className="table-complaint-loc">{item.location}</span>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                              {item.studentName}
                            </span>
                            <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--muted)' }}>
                              {item.department}
                            </span>
                          </td>
                          <td>
                            <span className={getPriorityBadgeClass(item.priority)}>
                              {item.priority}
                            </span>
                          </td>
                          <td>
                            <span className={getStatusBadgeClass(item.status)}>
                              {item.status}
                            </span>
                          </td>
                          <td>
                            {item.assignedTech ? (
                              <div className="tech-cell">
                                <div className="tech-avatar-mini">
                                  {item.assignedTech.slice(0, 2).toUpperCase()}
                                </div>
                                <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                                  {item.assignedTech}
                                </span>
                              </div>
                            ) : (
                              <span
                                style={{
                                  fontSize: '0.78rem',
                                  color: '#dc2626',
                                  fontWeight: 600,
                                  background: '#fef2f2',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '6px',
                                }}
                              >
                                Unassigned
                              </span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              {!item.assignedTech && (
                                <button
                                  type="button"
                                  className="btn-table-assign"
                                  onClick={() => handleOpenAssignModal(item)}
                                >
                                  Assign
                                </button>
                              )}
                              <Link
                                to="/admin/complaints"
                                className="btn-table-view"
                                title="View full complaint details"
                              >
                                <ExternalLink size={13} />
                                <span>Details</span>
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Column: Recent System Activity Timeline */}
            <div className="analytics-card">
              <div className="analytics-card__header">
                <h3 className="analytics-card__title">
                  <Clock size={18} style={{ color: 'var(--primary)' }} />
                  <span>Recent System Activity</span>
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Live Feed</span>
              </div>

              <div className="analytics-card__body">
                {activities.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--muted)', padding: '1rem 0' }}>
                    No recent activity yet.
                  </p>
                ) : (
                  <div className="admin-activity-list">
                    {activities.map((act) => {
                      let icon = <Wrench size={16} />
                      let iconBg = '#eff6ff'
                      let iconColor = '#2563eb'

                      if (act.type === 'resolution') {
                        icon = <CheckCircle2 size={16} />
                        iconBg = '#ecfdf5'
                        iconColor = '#059669'
                      } else if (act.type === 'urgent') {
                        icon = <AlertTriangle size={16} />
                        iconBg = '#fef2f2'
                        iconColor = '#dc2626'
                      } else if (act.type === 'dispatch') {
                        icon = <UserCheck size={16} />
                        iconBg = '#eff6ff'
                        iconColor = '#2563eb'
                      } else if (act.type === 'submission') {
                        icon = <FileText size={16} />
                        iconBg = '#f5f3ff'
                        iconColor = '#7c3aed'
                      }

                      return (
                        <div key={act.id} className="admin-activity-item">
                          <div
                            className="activity-icon-bubble"
                            style={{ background: iconBg, color: iconColor }}
                          >
                            {icon}
                          </div>
                          <div className="activity-body">
                            <span className="activity-title-line">{act.title}</span>
                            <span className="activity-desc">{act.desc}</span>
                            <span className="activity-time">{act.time}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
            </>
          )}
        </main>
      </div>

      {/* ====================================================================
          Quick Assign Technician Modal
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
              <h3>Dispatch Maintenance Technician</h3>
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
              {/* Ticket Preview Box */}
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">#{shortComplaintId(selectedTicket.id)}</span>
                <div className="modal-ticket-title">{selectedTicket.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginTop: '0.25rem' }}>
                  Location: {selectedTicket.location}
                </div>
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
                  Select Available Specialist
                </label>
                {technicians.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
                    No technicians registered yet. Add one from Manage Technicians first.
                  </p>
                ) : (
                  <div className="tech-select-list">
                    {technicians.map((tech) => {
                      const techId = tech._id || tech.id
                      return (
                        <div
                          key={techId}
                          className={`tech-select-option ${
                            chosenTechId === techId ? 'tech-select-option--active' : ''
                          }`}
                          onClick={() => setChosenTechId(techId)}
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
                              background: '#f1f5f9',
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
                    })}
                  </div>
                )}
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
                onClick={handleConfirmAssignment}
                disabled={isAssigning || !chosenTechId}
              >
                {isAssigning ? 'Dispatching…' : 'Confirm Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminDashboard

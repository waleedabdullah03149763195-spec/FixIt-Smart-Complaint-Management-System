import { logoutUser } from '../services/authService'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileText,
  Filter,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Phone,
  PlusCircle,
  Search,
  Settings,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react'
import './UserDashboard.css'
import { formatUserDate } from '../utils/formatDate'
import { useAuth } from '../context/AuthContext'
import {
  createComplaint,
  getMyComplaints,
  normalizeComplaintForUI,
} from '../services/complaintService'
import { getMyNotifications, markAllNotificationsAsRead } from '../services/notificationService'
import { BarChart, DonutChart, HorizontalBars } from '../components/Charts'
import { phoneError } from '../utils/validation'
import { getStoredUser } from '../services/apiClient'

// Short display label derived from the real complaint id (a UUID).
function ticketLabel(id) {
  if (!id) return ''
  return `CMP-${String(id).replace(/-/g, '').slice(0, 8).toUpperCase()}`
}

function formatRelativeTime(isoDate) {
  if (!isoDate) return ''
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`
  return formatUserDate(date.toISOString())
}

// Map the 4-step detail modal (Submitted, Review, In Progress, Resolved)
// onto a complaint's real status label.
function timelineStepFromStatus(status) {
  switch (status) {
    case 'Resolved':
      return 4
    case 'Assigned':
    case 'In Progress':
      return 3
    case 'Approved':
      return 2
    default:
      return 1
  }
}

const ACTIVITY_TYPE_META = {
  assigned: { type: 'assigned', title: 'Technician Assigned' },
  resolved: { type: 'resolved', title: 'Complaint Resolved' },
  updated: { type: 'updated', title: 'Status Updated' },
  feedback: { type: 'feedback', title: 'Feedback Received' },
  submitted: { type: 'updated', title: 'Complaint Submitted' },
}

// Build the activity feed from real notifications (and, when a complaint
// has no notification yet, from the complaint record itself).
function buildActivities(notifications, complaints) {
  const activities = []
  const seenComplaintIds = new Set()

  for (const note of notifications || []) {
    const relatedId = note.relatedComplaint?._id || note.relatedComplaint?.id || null
    if (relatedId) seenComplaintIds.add(relatedId)
    let kind = 'updated'
    if (note.type === 'complaint_assigned') kind = 'assigned'
    else if (note.type === 'feedback_received') kind = 'feedback'
    else if (note.type === 'status_updated' && note.relatedComplaint?.status === 'resolved') kind = 'resolved'
    else if (note.type === 'complaint_submitted') kind = 'submitted'
    const meta = ACTIVITY_TYPE_META[kind]
    activities.push({
      id: `note-${note.id || note._id}`,
      type: meta.type,
      title: meta.title,
      desc: note.message || note.title || '',
      time: formatRelativeTime(note.createdAt),
      sortKey: new Date(note.createdAt || 0).getTime(),
    })
  }

  for (const complaint of complaints || []) {
    if (seenComplaintIds.has(complaint.id)) continue
    activities.push({
      id: `complaint-${complaint.id}`,
      type: 'updated',
      title: 'Complaint Submitted',
      desc: `${ticketLabel(complaint.id)} (${complaint.title}) was submitted and is ${complaint.status.toLowerCase()}.`,
      time: formatRelativeTime(complaint.createdAt),
      sortKey: new Date(complaint.createdAt || 0).getTime(),
    })
  }

  return activities
    .sort((a, b) => b.sortKey - a.sortKey)
    .slice(0, 4)
}

function UserDashboard() {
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
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showAllComplaints, setShowAllComplaints] = useState(false)

  // Real data from the backend (no hardcoded complaints or notifications)
  const [complaints, setComplaints] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [selectedComplaint, setSelectedComplaint] = useState(null)
  const [submitModalOpen, setSubmitModalOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const fetchDashboardData = async () => {
    const [complaintsData, notificationsData] = await Promise.all([
      getMyComplaints(),
      getMyNotifications({ limit: 20 }),
    ])
    const normalized = (complaintsData?.complaints || [])
      .map(normalizeComplaintForUI)
      .filter(Boolean)
      .map((item) => ({
        ...item,
        ticketLabel: ticketLabel(item.id),
        timelineStep: timelineStepFromStatus(item.status),
        technician: item.technician
          ? `${item.technician.name} (${item.technician.role})`
          : 'Unassigned (Under Review)',
      }))
    return {
      complaints: normalized,
      notifications: notificationsData?.notifications || [],
    }
  }

  const loadDashboardData = async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const data = await fetchDashboardData()
      setComplaints(data.complaints)
      setNotifications(data.notifications)
    } catch (error) {
      setLoadError(
        error?.message || 'Could not load your complaints. Please try again.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let isMounted = true
    fetchDashboardData()
      .then((data) => {
        if (!isMounted) return
        setComplaints(data.complaints)
        setNotifications(data.notifications)
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setLoadError(
          error?.message || 'Could not load your complaints. Please try again.'
        )
        setIsLoading(false)
      })
    return () => {
      isMounted = false
    }
  }, [])

  // Submit Modal Form State
  const [newComplaint, setNewComplaint] = useState({
    title: '',
    department: 'Computer Science',
    location: '',
    priority: 'Medium',
    phone: getStoredUser()?.phone || '',
    description: '',
  })
  const [modalErrors, setModalErrors] = useState({})

  // Statistics computed from the user's real complaints
  const stats = {
    total: complaints.length,
    pending: complaints.filter((item) => item.status === 'Pending').length,
    inProgress: complaints.filter((item) =>
      ['Approved', 'Assigned', 'In Progress'].includes(item.status)
    ).length,
    resolved: complaints.filter((item) => item.status === 'Resolved').length,
  }

  // Chart data from the user's real complaints.
  const statusSegments = [
    { label: 'Pending', color: '#f59e0b', value: complaints.filter((i) => i.status === 'Pending').length },
    { label: 'Approved', color: '#38bdf8', value: complaints.filter((i) => i.status === 'Approved').length },
    { label: 'Assigned', color: '#2563eb', value: complaints.filter((i) => i.status === 'Assigned').length },
    { label: 'In Progress', color: '#1d4ed8', value: complaints.filter((i) => i.status === 'In Progress').length },
    { label: 'Resolved', color: '#059669', value: complaints.filter((i) => i.status === 'Resolved').length },
    { label: 'Rejected', color: '#dc2626', value: complaints.filter((i) => i.status === 'Rejected').length },
  ]
  const categoryBars = Object.entries(
    complaints.reduce((acc, item) => {
      const name = item.category || item.department || 'Uncategorized'
      acc[name] = (acc[name] || 0) + 1
      return acc
    }, {})
  )
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)
  const priorityBars = [
    { label: 'Urgent', color: '#dc2626' },
    { label: 'High', color: '#f59e0b' },
    { label: 'Medium', color: '#38bdf8' },
    { label: 'Low', color: '#5b6b82' },
  ].map((entry) => ({
    ...entry,
    value: complaints.filter((i) => i.priority === entry.label).length,
  }))

  const activities = buildActivities(notifications, complaints)
  const unreadNotifications = notifications.filter((item) => !item.isRead)
  const firstActiveComplaint =
    complaints.find((item) => item.status !== 'Resolved' && item.status !== 'Rejected') || null

  // Filter complaints list
  const filteredComplaints = complaints.filter((item) => {
    const matchesStatus =
      statusFilter === 'All' ? true : item.status.toLowerCase() === statusFilter.toLowerCase()

    const q = searchQuery.toLowerCase().trim()
    const matchesQuery =
      !q ||
      item.id.toLowerCase().includes(q) ||
      item.ticketLabel.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.department.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q)

    return matchesStatus && matchesQuery
  })

  const displayedComplaints = showAllComplaints
    ? filteredComplaints
    : filteredComplaints.slice(0, 5)

  const handleOpenSubmitModal = () => {
    setSubmitModalOpen(true)
    setSidebarOpen(false)
  }

  const handleCreateComplaint = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    const nextErrors = {}
    if (!newComplaint.title.trim()) nextErrors.title = 'Complaint title is required.'
    if (!newComplaint.location.trim())
      nextErrors.location = 'Building / location is required.'
    const phoneErr = phoneError(newComplaint.phone, { required: true })
    if (phoneErr) nextErrors.phone = phoneErr
    if (Object.keys(nextErrors).length > 0) {
      setModalErrors(nextErrors)
      const firstField = ['title', 'location', 'phone'].find((f) => nextErrors[f])
      setTimeout(() => {
        const el = document.getElementById(`complaint-${firstField === 'title' ? 'title' : firstField === 'location' ? 'loc' : 'phone'}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el?.focus({ preventScroll: true })
      }, 50)
      return
    }
    setModalErrors({})

    setIsSubmitting(true)
    try {
      const data = await createComplaint({
        title: newComplaint.title.trim(),
        description:
          newComplaint.description.trim() ||
          'Standard student maintenance report submitted via User Dashboard.',
        category: newComplaint.department,
        location: newComplaint.location.trim() || 'Main Campus Facility',
        priority: newComplaint.priority.toLowerCase(),
        phone: newComplaint.phone.trim(),
      })
      const created = normalizeComplaintForUI(data?.complaint)
      if (created) {
        setComplaints((prev) => [
          {
            ...created,
            ticketLabel: ticketLabel(created.id),
            timelineStep: timelineStepFromStatus(created.status),
            technician: created.technician
              ? `${created.technician.name} (${created.technician.role})`
              : 'Unassigned (Under Review)',
          },
          ...prev,
        ])
      }
      setSubmitModalOpen(false)
      setNewComplaint({
        title: '',
        department: 'Computer Science',
        location: '',
        priority: 'Medium',
        phone: getStoredUser()?.phone || '',
        description: '',
      })
      setToastMessage(
        `Complaint ${ticketLabel(created?.id)} submitted successfully! A technician will be assigned shortly.`
      )
      setTimeout(() => setToastMessage(null), 6000)
    } catch (error) {
      if (error?.errors && typeof error.errors === 'object') {
        setModalErrors(error.errors)
      }
      setToastMessage(
        error?.message || 'Could not submit the complaint. Please try again.'
      )
      setTimeout(() => setToastMessage(null), 6000)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClearNotifications = async () => {
    try {
      await markAllNotificationsAsRead()
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })))
    } catch (error) {
      setToastMessage(
        error?.message || 'Could not mark notifications as read. Please try again.'
      )
      setTimeout(() => setToastMessage(null), 6000)
    }
  }

  return (
    <div className="dashboard-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Left Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="User navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" aria-hidden="true">
              <Wrench size={18} strokeWidth={2.4} />
            </span>
            <span>FixIt</span>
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
            to="/user/dashboard"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/user/submit-complaint"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <PlusCircle size={18} />
            <span>Submit Complaint</span>
          </Link>

          <Link
            to="/user/complaints"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>My Complaints</span>
          </Link>

          <Link
            to="/user/notifications"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Bell size={18} />
            <span>Notifications</span>
            {unreadNotifications.length > 0 && (
              <span className="sidebar-badge">{unreadNotifications.length}</span>
            )}
          </Link>

          <Link
            to="/user/feedback"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <MessageSquare size={18} />
            <span>Feedback</span>
          </Link>

          <div className="sidebar-divider" />

          <Link
            to="/user/profile"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <User size={18} />
            <span>My Profile</span>
          </Link>

          <Link
            to="/user/settings"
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
            <div className="sidebar-avatar" aria-hidden="true">{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{user?.department ? `Student • ${user.department}` : 'Student'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Content Column
          ==================================================================== */}
      <div className="dashboard-main">
        {/* Top Header */}
        <header className="dashboard-header">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="header-greeting">
              <h1>Welcome back, {firstName}</h1>
              <p>Here&apos;s what&apos;s happening with your campus complaints today.</p>
            </div>
          </div>

          <div className="header-right">
            {/* Search Input */}
            <div className="header-search">
              <Search size={16} className="header-search__icon" aria-hidden="true" />
              <input
                type="text"
                placeholder="Search complaints, ID, department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search complaints"
              />
            </div>

            {/* Notification Icon */}
            <div className="header-actions">
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="header-icon-btn"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  aria-label="Toggle notifications"
                  aria-expanded={notificationsOpen}
                >
                  <Bell size={18} />
                  {unreadNotifications.length > 0 && (
                    <span className="header-notification-dot" aria-hidden="true" />
                  )}
                </button>

                {/* Notifications Popover */}
                {notificationsOpen && (
                  <div className="notifications-popover" role="dialog" aria-label="Notifications">
                    <div className="notifications-header">
                      <h4>Notifications ({unreadNotifications.length} unread)</h4>
                      {unreadNotifications.length > 0 && (
                        <button
                          type="button"
                          className="notifications-clear"
                          onClick={handleClearNotifications}
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <p style={{ fontSize: '0.82rem', color: '#5b6b82', padding: '0.5rem 0' }}>
                        No new notifications.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <div key={item.id} className="notification-item">
                          <div className="notification-item__icon">
                            <Sparkles size={14} />
                          </div>
                          <div className="notification-item__content">
                            <p>
                              <strong>{item.title}</strong>
                              {item.message ? ` — ${item.message}` : ''}
                            </p>
                            <span>{formatRelativeTime(item.createdAt)}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Profile Dropdown */}
              <div className="profile-menu-container">
                <button
                  type="button"
                  className="profile-menu-trigger"
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  aria-label="Toggle profile menu"
                  aria-expanded={profileDropdownOpen}
                >
                  <div className="profile-avatar">{userInitials}</div>
                  <span className="profile-name">{displayName}</span>
                  <ChevronDown
                    size={15}
                    className={`profile-dropdown-arrow ${
                      profileDropdownOpen ? 'profile-dropdown-arrow--open' : ''
                    }`}
                  />
                </button>

                {profileDropdownOpen && (
                  <div className="profile-dropdown" role="menu">
                    <div className="profile-dropdown__header">
                      <p className="profile-dropdown__name">{displayName}</p>
                      <p className="profile-dropdown__email">{user?.email || ''}</p>
                    </div>
                    <Link
                      to="/user/profile"
                      className="profile-dropdown__item"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <User size={15} />
                      <span>My Profile</span>
                    </Link>
                    <Link
                      to="/user/settings"
                      className="profile-dropdown__item"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <Settings size={15} />
                      <span>Settings</span>
                    </Link>
                    <button
                      type="button"
                      className="profile-dropdown__item"
                      onClick={() => {
                        setToastMessage('Helpdesk support hotline: +1 (800) 555-FIXIT')
                        setProfileDropdownOpen(false)
                      }}
                    >
                      <HelpCircle size={15} />
                      <span>Help & Support</span>
                    </button>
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
          </div>
        </header>

        {/* Dashboard Body */}
        <main className="dashboard-content">
          {/* Toast Alert */}
          {toastMessage && (
            <div className="dashboard-toast" role="status" aria-live="polite">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} />
                <span>{toastMessage}</span>
              </div>
              <button
                type="button"
                className="dashboard-toast-close"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Loading / Error States */}
          {isLoading && (
            <div className="section-card" role="status" aria-live="polite">
              <p style={{ padding: '1rem', color: '#5b6b82' }}>
                Loading your complaints and notifications…
              </p>
            </div>
          )}

          {!isLoading && loadError && (
            <div
              className="section-card"
              role="alert"
              style={{ borderColor: '#fecaca', background: '#fef2f2' }}
            >
              <p style={{ padding: '0.25rem 1rem', color: '#b91c1c' }}>{loadError}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ margin: '0 1rem 1rem' }}
                onClick={loadDashboardData}
              >
                Try Again
              </button>
            </div>
          )}

          {!isLoading && !loadError && (
            <>
          {/* ================================================================
              Four Statistics Cards (computed from your real complaints)
              ================================================================ */}
          <section className="stats-grid" aria-label="Complaint Statistics">
            <div className="stat-card stat-card--total">
              <div className="stat-info">
                <span className="stat-label">Total Complaints</span>
                <span className="stat-value">{stats.total}</span>
                <span className="stat-context">
                  <Activity size={13} />
                  <span>All-time campus reports</span>
                </span>
              </div>
              <div className="stat-icon-wrap" aria-hidden="true">
                <FileText size={22} />
              </div>
            </div>

            <div className="stat-card stat-card--pending">
              <div className="stat-info">
                <span className="stat-label">Pending</span>
                <span className="stat-value">{stats.pending}</span>
                <span className="stat-context">
                  <Clock size={13} />
                  <span>Awaiting administrative review</span>
                </span>
              </div>
              <div className="stat-icon-wrap" aria-hidden="true">
                <Clock size={22} />
              </div>
            </div>

            <div className="stat-card stat-card--progress">
              <div className="stat-info">
                <span className="stat-label">In Progress</span>
                <span className="stat-value">{stats.inProgress}</span>
                <span className="stat-context">
                  <Wrench size={13} />
                  <span>Active with technicians</span>
                </span>
              </div>
              <div className="stat-icon-wrap" aria-hidden="true">
                <Wrench size={22} />
              </div>
            </div>

            <div className="stat-card stat-card--resolved">
              <div className="stat-info">
                <span className="stat-label">Resolved</span>
                <span className="stat-value">{stats.resolved}</span>
                <span className="stat-context">
                  <CheckCircle2 size={13} />
                  <span>Verified & completed</span>
                </span>
              </div>
              <div className="stat-icon-wrap" aria-hidden="true">
                <CheckCircle2 size={22} />
              </div>
            </div>
          </section>

          {/* Charts from my real complaints */}
          <div className="fx-charts-grid">
            <div className="fx-chart-card">
              <div className="fx-chart-card__header">
                <h2 className="fx-chart-card__title">My Complaints by Status</h2>
                <span className="fx-chart-card__sub">{stats.total} total</span>
              </div>
              <DonutChart
                title="My complaints by status"
                data={statusSegments}
                centerLabel="Complaints"
                emptyText="You have not submitted any complaints yet."
              />
            </div>
            <div className="fx-chart-card">
              <div className="fx-chart-card__header">
                <h2 className="fx-chart-card__title">My Complaints by Category</h2>
                <span className="fx-chart-card__sub">Top categories</span>
              </div>
              <HorizontalBars
                title="My complaints by category"
                data={categoryBars}
                emptyText="You have not submitted any complaints yet."
              />
            </div>
            <div className="fx-chart-card fx-chart-card--wide">
              <div className="fx-chart-card__header">
                <h2 className="fx-chart-card__title">My Complaints by Priority</h2>
                <span className="fx-chart-card__sub">Urgent to low</span>
              </div>
              <BarChart
                title="My complaints by priority"
                data={priorityBars}
                emptyText="You have not submitted any complaints yet."
              />
            </div>
          </div>

          {/* ================================================================
              Quick Action Cards
              ================================================================ */}
          <section className="quick-actions-section" aria-label="Quick Actions">
            <div className="quick-card quick-card--primary">
              <div className="quick-card__top">
                <div className="quick-card__icon" aria-hidden="true">
                  <PlusCircle size={22} />
                </div>
                <div className="quick-card__text">
                  <h3>Submit New Complaint</h3>
                  <p>
                    Experience an electrical, plumbing, or facility fault? Lodge a request in under
                    60 seconds with location tagging.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <Link
                  to="/user/submit-complaint"
                  className="quick-card__btn"
                >
                  <span>Report an Issue</span>
                  <ArrowRight size={15} />
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{
                    background: 'rgba(255, 255, 255, 0.18)',
                    color: '#ffffff',
                    borderColor: 'rgba(255, 255, 255, 0.28)',
                    fontSize: '0.82rem',
                    padding: '0.5rem 0.85rem',
                  }}
                  onClick={handleOpenSubmitModal}
                >
                  Quick Log
                </button>
              </div>
            </div>

            <div className="quick-card">
              <div className="quick-card__top">
                <div className="quick-card__icon" aria-hidden="true">
                  <Search size={20} />
                </div>
                <div className="quick-card__text">
                  <h3>Track Active Ticket</h3>
                  <p>
                    Follow up on technician dispatch, estimated inspection times, and completion
                    status.
                  </p>
                </div>
              </div>
              {firstActiveComplaint && (
                <button
                  type="button"
                  className="action-view-btn"
                  style={{ width: 'fit-content' }}
                  onClick={() => {
                    setSelectedComplaint(firstActiveComplaint)
                  }}
                >
                  <span>Inspect Active {firstActiveComplaint.ticketLabel}</span>
                  <ArrowRight size={14} />
                </button>
              )}
            </div>

            <div className="quick-card">
              <div className="quick-card__top">
                <div className="quick-card__icon" aria-hidden="true">
                  <Phone size={20} />
                </div>
                <div className="quick-card__text">
                  <h3>Facility Emergency Desk</h3>
                  <p>
                    Severe water pipe burst or power outage? Call campus maintenance hotline directly
                    for rapid response.
                  </p>
                </div>
              </div>
              <a
                href="tel:+18005553494"
                className="action-view-btn"
                style={{ width: 'fit-content' }}
              >
                <span>Call Hotline (Ext 404)</span>
              </a>
            </div>
          </section>

          {/* ================================================================
              Main Split Grid: Recent Complaints Table & Activity Timeline
              ================================================================ */}
          <div className="dashboard-split-grid">
            {/* Recent Complaints Card */}
            <div className="section-card">
              <div className="section-card__header">
                <div className="section-card__title-wrap">
                  <h2>Recent Complaints</h2>
                  <span className="section-card__badge">{filteredComplaints.length} Total</span>
                </div>

                <div className="section-card__actions">
                  {/* Status Filter Pills */}
                  <div className="filter-pills" role="tablist" aria-label="Filter complaints">
                    {['All', 'Pending', 'In Progress', 'Resolved'].map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className={`filter-pill ${
                          statusFilter === tab ? 'filter-pill--active' : ''
                        }`}
                        onClick={() => setStatusFilter(tab)}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  {/* View All Button */}
                  <button
                    type="button"
                    className="view-all-btn"
                    onClick={() => setShowAllComplaints((prev) => !prev)}
                  >
                    <span>{showAllComplaints ? 'Show Less' : 'View All'}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="table-responsive">
                <table className="complaints-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Title & Location</th>
                      <th>Department</th>
                      <th>Date</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedComplaints.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="table-empty-state">
                          <Filter size={28} />
                          <p>
                            {complaints.length === 0
                              ? 'You have not submitted any complaints yet.'
                              : 'No complaints match the filter or search criteria.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedComplaints.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <span className="ticket-id">{item.ticketLabel}</span>
                          </td>
                          <td className="ticket-title-cell">
                            <strong className="ticket-title" title={item.title}>
                              {item.title}
                            </strong>
                            <span className="ticket-location">
                              <MapPin size={12} />
                              <span>{item.location}</span>
                            </span>
                          </td>
                          <td>
                            <span className="ticket-dept">{item.department}</span>
                          </td>
                          <td>
                            <span className="ticket-date">{item.displayDate}</span>
                          </td>
                          <td>
                            <span
                              className={`priority-badge priority-badge--${item.priority.toLowerCase()}`}
                            >
                              <span className="priority-dot" aria-hidden="true" />
                              <span>{item.priority}</span>
                            </span>
                          </td>
                          <td>
                            <span
                              className={`status-badge status-badge--${
                                item.status === 'In Progress'
                                  ? 'progress'
                                  : item.status.toLowerCase()
                              }`}
                            >
                              {item.status === 'Resolved' && <CheckCircle2 size={13} />}
                              {item.status === 'In Progress' && <Wrench size={13} />}
                              {item.status === 'Pending' && <Clock size={13} />}
                              <span>{item.status}</span>
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="action-view-btn"
                              onClick={() => setSelectedComplaint(item)}
                              aria-label={`View details for ${item.ticketLabel}`}
                            >
                              <Eye size={14} />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Activity Timeline Card */}
            <div className="section-card">
              <div className="section-card__header">
                <div className="section-card__title-wrap">
                  <h2>Recent Activity</h2>
                </div>
                <span className="sidebar-badge" style={{ background: '#38bdf8' }}>
                  Live
                </span>
              </div>

              <div className="activity-timeline">
                {activities.length === 0 ? (
                  <p style={{ fontSize: '0.85rem', color: '#5b6b82' }}>
                    No recent activity yet. Activity from your complaints and notifications will appear here.
                  </p>
                ) : (
                  activities.map((act) => (
                    <div key={act.id} className="activity-item">
                      <div
                        className={`activity-icon-wrap activity-icon-wrap--${act.type}`}
                        aria-hidden="true"
                      >
                        {act.type === 'assigned' && <Wrench size={16} />}
                        {act.type === 'resolved' && <CheckCircle2 size={16} />}
                        {act.type === 'updated' && <Activity size={16} />}
                        {act.type === 'feedback' && <MessageSquare size={16} />}
                      </div>
                      <div className="activity-content">
                        <p className="activity-title">{act.title}</p>
                        <p className="activity-desc">{act.desc}</p>
                        <time className="activity-time">{act.time}</time>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
            </>
          )}
        </main>
      </div>

      {/* ====================================================================
          "View Complaint" Detail Modal
          ==================================================================== */}
      {selectedComplaint && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedComplaint(null)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="ticket-id" style={{ fontSize: '0.92rem' }}>
                  {selectedComplaint.ticketLabel}
                </span>
                <h3 style={{ marginTop: '0.2rem' }}>Ticket Inspection</h3>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedComplaint(null)}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-detail-badges">
                <span
                  className={`status-badge status-badge--${
                    selectedComplaint.status === 'In Progress'
                      ? 'progress'
                      : selectedComplaint.status.toLowerCase()
                  }`}
                >
                  <span>{selectedComplaint.status}</span>
                </span>
                <span
                  className={`priority-badge priority-badge--${selectedComplaint.priority.toLowerCase()}`}
                >
                  <span className="priority-dot" />
                  <span>{selectedComplaint.priority} Priority</span>
                </span>
              </div>

              <h4 className="modal-complaint-title">{selectedComplaint.title}</h4>

              {/* Progress Steps */}
              <div className="modal-timeline-steps">
                {['Submitted', 'Review', 'In Progress', 'Resolved'].map((step, idx) => {
                  const isCurrent = idx + 1 <= selectedComplaint.timelineStep
                  return (
                    <div
                      key={step}
                      className={`modal-step ${isCurrent ? 'modal-step--active' : ''}`}
                    >
                      <div className="modal-step__circle">{idx + 1}</div>
                      <span className="modal-step__label">{step}</span>
                    </div>
                  )
                })}
              </div>

              <div className="modal-detail-grid">
                <div className="modal-detail-item">
                  <span>Department</span>
                  <strong>{selectedComplaint.department}</strong>
                </div>
                <div className="modal-detail-item">
                  <span>Location</span>
                  <strong>{selectedComplaint.location}</strong>
                </div>
                <div className="modal-detail-item">
                  <span>Submitted Date</span>
                  <strong>{selectedComplaint.displayDate}</strong>
                </div>
                <div className="modal-detail-item">
                  <span>Assigned Technician</span>
                  <strong>{selectedComplaint.technician}</strong>
                </div>
              </div>

              <div>
                <p className="modal-section-title">Issue Description</p>
                <div className="modal-desc-box">{selectedComplaint.description}</div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedComplaint(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          "Submit Complaint" Quick Action Modal
          ==================================================================== */}
      {submitModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setSubmitModalOpen(false)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Submit a Campus Complaint</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSubmitModalOpen(false)}
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateComplaint} noValidate>
              <div className="modal-body">
                <div className="modal-form-group">
                  <label htmlFor="complaint-title">Issue Title *</label>
                  <input
                    id="complaint-title"
                    type="text"
                    aria-invalid={Boolean(modalErrors.title)}
                    placeholder="e.g. Broken Water Tap in Restroom"
                    value={newComplaint.title}
                    onChange={(e) =>
                      setNewComplaint({ ...newComplaint, title: e.target.value })
                    }
                  />
                  {modalErrors.title && (
                    <p className="submit-field-error">{modalErrors.title}</p>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                  <div className="modal-form-group">
                    <label htmlFor="complaint-dept">Department</label>
                    <select
                      id="complaint-dept"
                      value={newComplaint.department}
                      onChange={(e) =>
                        setNewComplaint({ ...newComplaint, department: e.target.value })
                      }
                    >
                      <option value="Computer Science">Computer Science</option>
                      <option value="Electrical Engineering">Electrical Engineering</option>
                      <option value="Mechanical Engineering">Mechanical Engineering</option>
                      <option value="Civil Facilities">Civil Facilities</option>
                      <option value="Hostel & Residential">Hostel & Residential</option>
                      <option value="Campus Administration">Campus Administration</option>
                    </select>
                  </div>

                  <div className="modal-form-group">
                    <label htmlFor="complaint-priority">Priority</label>
                    <select
                      id="complaint-priority"
                      value={newComplaint.priority}
                      onChange={(e) =>
                        setNewComplaint({ ...newComplaint, priority: e.target.value })
                      }
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </div>
                </div>

                <div className="modal-form-group">
                  <label htmlFor="complaint-loc">Location / Room Number *</label>
                  <input
                    id="complaint-loc"
                    type="text"
                    aria-invalid={Boolean(modalErrors.location)}
                    placeholder="e.g. Science Block C, Room 204"
                    value={newComplaint.location}
                    onChange={(e) =>
                      setNewComplaint({ ...newComplaint, location: e.target.value })
                    }
                  />
                  {modalErrors.location && (
                    <p className="submit-field-error">{modalErrors.location}</p>
                  )}
                </div>

                <div className="modal-form-group">
                  <label htmlFor="complaint-phone">Contact Phone Number *</label>
                  <input
                    id="complaint-phone"
                    type="tel"
                    placeholder="e.g. 03001234567"
                    aria-invalid={Boolean(modalErrors.phone)}
                    value={newComplaint.phone}
                    onChange={(e) =>
                      setNewComplaint({ ...newComplaint, phone: e.target.value })
                    }
                  />
                  {modalErrors.phone && (
                    <p className="submit-field-error">{modalErrors.phone}</p>
                  )}
                </div>

                <div className="modal-form-group">
                  <label htmlFor="complaint-desc">Description & Fault Details</label>
                  <textarea
                    id="complaint-desc"
                    placeholder="Provide details about the issue to help technicians prepare tools..."
                    value={newComplaint.description}
                    onChange={(e) =>
                      setNewComplaint({ ...newComplaint, description: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSubmitModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Submitting…' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default UserDashboard

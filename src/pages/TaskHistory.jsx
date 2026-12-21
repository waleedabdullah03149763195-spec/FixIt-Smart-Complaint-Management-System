import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  RotateCcw,
  Search,
  Wrench,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { getMyTasks } from '../services/taskService'
import './TaskHistory.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Real task-history helpers
//
// GET /api/tasks/my returns the technician's assigned complaints. History
// events are derived from those real tasks using only the timestamps the API
// returns (createdAt / updatedAt) — no event time is invented. A task with
// no usable timestamps is still shown, with the data that exists.
// updated_at is refreshed on every UPDATE, so for a resolved task the last
// update is the time it was resolved.
// ============================================================================

const capitalize = (value) =>
  typeof value === 'string' && value.length > 0
    ? value.charAt(0).toUpperCase() + value.slice(1)
    : ''

const formatStatusLabel = (status) => {
  if (typeof status !== 'string' || !status) return 'Unknown'
  if (status === 'in-progress') return 'In Progress'
  return capitalize(status)
}

const formatDisplayDate = (iso) => {
  if (!iso) return 'Date not recorded'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Date not recorded'
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const formatTime = (iso) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

const toDateKey = (iso) => {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().split('T')[0]
}

const daysAgoKey = (days) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().split('T')[0]
}

const deriveHistoryEvents = (tasks) => {
  const events = []

  tasks.forEach((task) => {
    const id = task._id || task.id || ''
    const title = task.title || 'Untitled Task'
    const department = task.category || 'General'
    const status = formatStatusLabel(task.status)
    const reporter =
      task.createdBy && typeof task.createdBy === 'object'
        ? task.createdBy.fullName || 'Unknown reporter'
        : 'Unknown reporter'
    const location = task.location || 'an unknown location'

    if (task.createdAt) {
      events.push({
        id: `HIST-${id}-created`,
        taskId: id,
        title,
        department,
        date: toDateKey(task.createdAt),
        displayDate: formatDisplayDate(task.createdAt),
        time: formatTime(task.createdAt),
        sortKey: task.createdAt,
        actionType: 'Complaint Submitted',
        status,
        description: `Complaint submitted by ${reporter} at ${location}.`,
      })
    }

    if (task.updatedAt && task.updatedAt !== task.createdAt) {
      const isResolved =
        typeof task.status === 'string' && task.status.toLowerCase() === 'resolved'
      events.push({
        id: `HIST-${id}-updated`,
        taskId: id,
        title,
        department,
        date: toDateKey(task.updatedAt),
        displayDate: formatDisplayDate(task.updatedAt),
        time: formatTime(task.updatedAt),
        sortKey: task.updatedAt,
        actionType: isResolved ? 'Task Completed' : 'Status Updated',
        status,
        description: isResolved
          ? 'Task marked as resolved.'
          : `Latest recorded update; status is now ${status}.`,
      })
    }

    if (!task.createdAt && !task.updatedAt) {
      events.push({
        id: `HIST-${id}-notimestamp`,
        taskId: id,
        title,
        department,
        date: '',
        displayDate: 'Date not recorded',
        time: '',
        sortKey: '',
        actionType: 'Status Updated',
        status,
        description: `Current status: ${status}. No timestamps recorded for this task.`,
      })
    }
  })

  return events.sort((a, b) => (b.sortKey || '').localeCompare(a.sortKey || ''))
}

const ACTIVITY_TYPES = [
  'All',
  'Complaint Submitted',
  'Status Updated',
  'Task Completed',
]

function TaskHistory() {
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
  const userStaffId = user?.staffId || user?.studentStaffId || ''
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const [tasks, setTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [activityFilter, setActivityFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Fetch the technician's real tasks and derive the history from them.
  useEffect(() => {
    let cancelled = false

    const fetchTasks = async () => {
      setIsLoading(true)
      setError('')
      try {
        const result = await getMyTasks()
        const tasksList = Array.isArray(result?.tasks) ? result.tasks : []
        if (!cancelled) setTasks(tasksList)
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Failed to load task history.')
          setTasks([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    fetchTasks()
    return () => {
      cancelled = true
    }
  }, [])

  const historyEvents = useMemo(() => deriveHistoryEvents(tasks), [tasks])

  // Summary Metrics
  const stats = useMemo(() => {
    const totalActivities = historyEvents.length
    const completedEventsCount = historyEvents.filter(
      (e) => e.actionType === 'Task Completed'
    ).length
    const statusUpdatesCount = historyEvents.filter(
      (e) => e.actionType === 'Status Updated'
    ).length
    const openTasksCount = tasks.filter(
      (t) => typeof t?.status === 'string' && t.status.toLowerCase() !== 'resolved'
    ).length

    return {
      totalActivities,
      completedEventsCount,
      statusUpdatesCount,
      openTasksCount,
    }
  }, [historyEvents, tasks])

  // Filtered Chronological Events
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return historyEvents.filter((item) => {
      const matchesQuery =
        !q ||
        item.taskId.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)

      const matchesActivity =
        activityFilter === 'All' || item.actionType === activityFilter

      let matchesDate = true
      if (dateFilter === 'today') {
        matchesDate = item.date !== '' && item.date === daysAgoKey(0)
      } else if (dateFilter === '7d') {
        matchesDate = item.date !== '' && item.date >= daysAgoKey(7)
      } else if (dateFilter === '30d') {
        matchesDate = item.date !== '' && item.date >= daysAgoKey(30)
      }

      return matchesQuery && matchesActivity && matchesDate
    })
  }, [historyEvents, searchQuery, activityFilter, dateFilter])

  const hasActiveFilters =
    searchQuery.trim() !== '' || activityFilter !== 'All' || dateFilter !== 'All'

  const handleResetFilters = () => {
    setSearchQuery('')
    setActivityFilter('All')
    setDateFilter('All')
  }

  const getEventStyleMeta = (actionType) => {
    switch (actionType) {
      case 'Complaint Submitted':
        return {
          nodeClass: 'node--assigned',
          badgeClass: 'action-type-badge action-badge--assigned',
          icon: <Bell size={15} />,
        }
      case 'Status Updated':
        return {
          nodeClass: 'node--status',
          badgeClass: 'action-type-badge action-badge--status',
          icon: <RefreshCw size={15} />,
        }
      default:
        return {
          nodeClass: 'node--completed',
          badgeClass: 'action-type-badge action-badge--completed',
          icon: <CheckCircle2 size={15} />,
        }
    }
  }

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Pending':
        return 'badge-status badge-status--pending'
      case 'In Progress':
        return 'badge-status badge-status--progress'
      case 'Resolved':
        return 'badge-status badge-status--resolved'
      default:
        return 'badge-status'
    }
  }

  return (
    <div className="task-history-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Technician Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Technician navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#059669' }}>
              <Wrench size={19} strokeWidth={2.4} />
            </span>
            <span>
              FixIt <span className="tech-portal-badge">Tech</span>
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
            to="/technician/dashboard"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/technician/tasks"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardList size={18} />
            <span>Assigned Tasks</span>
          </Link>

          <Link
            to="/technician/completed-tasks"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardCheck size={18} />
            <span>Completed Tasks</span>
          </Link>

          <Link
            to="/technician/history"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <History size={18} />
            <span>Task History</span>
          </Link>

          <Link
            to="/technician/settings"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <span>Settings</span>
          </Link>

          <div className="sidebar-divider" />

          <Link to="/login" className="sidebar-nav__item" onClick={() => { logoutUser(); setSidebarOpen(false) }}>
            <LogOut size={18} />
            <span>Logout</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div
              className="sidebar-avatar"
              style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
            >
              {userInitials}
            </div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{userStaffId || 'Technician'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Task History Workspace
          ==================================================================== */}
      <div className="task-history-main">
        {/* Top Header Bar */}
        <header className="tech-header-bar">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="tech-greeting">
              <h1>
                <span>Task Activity History</span>
                <span className="tech-portal-badge">{stats.totalActivities} Events</span>
              </h1>
              <p>
                Chronological log of complaint submissions, status changes, and
                completions.
              </p>
            </div>
          </div>

          <div className="tech-header-controls">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast(
                  'info',
                  `Showing ${filteredEvents.length} chronological technician activity log event(s).`
                )
              }
              aria-label="Notifications"
            >
              <Bell size={18} />
            </button>

            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
              >
                <div
                  className="profile-avatar-thumb"
                  style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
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
                    to="/technician/dashboard"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <LayoutDashboard size={15} />
                    <span>Technician Dashboard</span>
                  </Link>
                  <Link
                    to="/technician/tasks"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <ClipboardList size={15} />
                    <span>Assigned Tasks</span>
                  </Link>
                  <Link
                    to="/technician/completed-tasks"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <ClipboardCheck size={15} />
                    <span>Completed Tasks</span>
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

        <main className="task-history-content">
          {/* Toast Feedback */}
          {toastMessage && (
            <div
              className={`admin-toast admin-toast--${toastMessage.type}`}
              role="status"
              aria-live="polite"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} />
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
              1. Summary Cards
              ================================================================ */}
          <section className="history-stats-grid" aria-label="Task history summary cards">
            <div className="history-stat-card">
              <div className="history-stat-top">
                <div>
                  <span className="history-stat-label">Total Activities</span>
                  <div className="history-stat-val">{stats.totalActivities}</div>
                </div>
                <div className="history-stat-icon metric-icon--blue">
                  <History size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Logged across recent campus shifts</div>
            </div>

            <div className="history-stat-card">
              <div className="history-stat-top">
                <div>
                  <span className="history-stat-label">Completed Tasks</span>
                  <div className="history-stat-val" style={{ color: '#059669' }}>
                    {stats.completedEventsCount}
                  </div>
                </div>
                <div className="history-stat-icon metric-icon--emerald">
                  <CheckCircle2 size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Verified completions recorded</div>
            </div>

            <div className="history-stat-card">
              <div className="history-stat-top">
                <div>
                  <span className="history-stat-label">Status Updates</span>
                  <div className="history-stat-val" style={{ color: '#1e7fe0' }}>
                    {stats.statusUpdatesCount}
                  </div>
                </div>
                <div className="history-stat-icon metric-icon--indigo">
                  <RefreshCw size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Recorded status changes</div>
            </div>

            <div className="history-stat-card">
              <div className="history-stat-top">
                <div>
                  <span className="history-stat-label">Open Tasks</span>
                  <div className="history-stat-val" style={{ color: '#d97706' }}>
                    {stats.openTasksCount}
                  </div>
                </div>
                <div className="history-stat-icon metric-icon--amber">
                  <ClipboardList size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Assigned tasks not yet resolved</div>
            </div>
          </section>

          {/* ================================================================
              2. Search & Filter Toolbar
              ================================================================ */}
          <section className="history-toolbar-card" aria-label="Search and filter activity history">
            <div className="history-toolbar-left">
              <div className="admin-search-wrap">
                <Search size={16} className="admin-search-icon" />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Search by Task ID or title..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="history-toolbar-right">
              <select
                className="table-filter-select"
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value)}
                aria-label="Filter by activity type"
              >
                {ACTIVITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type === 'All' ? 'All Activity Types' : type}
                  </option>
                ))}
              </select>

              <select
                className="table-filter-select"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by activity date"
              >
                <option value="All">All Dates</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn-clear-filters"
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={14} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </section>

          {/* ================================================================
              3. Chronological Timeline Feed & Empty State
              ================================================================ */}
          <section className="history-timeline-panel" aria-label="Chronological task timeline">
            <div className="history-timeline-header">
              <h2>
                <Clock size={18} style={{ color: '#2563eb' }} />
                <span>Chronological Activity Timeline</span>
              </h2>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)' }}>
                Showing {filteredEvents.length} of {historyEvents.length} events
              </span>
            </div>

            {isLoading ? (
              <div className="feedback-empty-state" role="status" aria-live="polite">
                <div className="feedback-empty-icon">
                  <Loader2 size={26} className="loading-spinner-icon" />
                </div>
                <h3>Loading Task History</h3>
                <p>Fetching your assigned tasks from the server…</p>
              </div>
            ) : error ? (
              <div className="feedback-empty-state" role="alert">
                <div className="feedback-empty-icon">
                  <AlertCircle size={26} />
                </div>
                <h3>Could Not Load Task History</h3>
                <p>{error}</p>
                <button
                  type="button"
                  className="btn-tech-primary"
                  onClick={() => window.location.reload()}
                >
                  <RotateCcw size={15} />
                  <span>Retry</span>
                </button>
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <History size={26} />
                </div>
                <h3>
                  {historyEvents.length === 0
                    ? 'No Activity History Yet'
                    : 'No Activity History Found'}
                </h3>
                <p>
                  {historyEvents.length === 0
                    ? 'No tasks have been assigned to you yet. Activity will appear here once you receive work orders.'
                    : 'No technician activity records matched your current search or activity/date filters. Clear active filters to inspect your full timeline.'}
                </p>
                {historyEvents.length > 0 && (
                  <button
                    type="button"
                    className="btn-tech-primary"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw size={15} />
                    <span>Clear Filters</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="history-timeline-body">
                <div className="timeline-feed-list">
                  {filteredEvents.map((event) => {
                    const meta = getEventStyleMeta(event.actionType)

                    return (
                      <article key={event.id} className="timeline-event-row">
                        <div className={`timeline-event-node ${meta.nodeClass}`} aria-hidden="true">
                          {meta.icon}
                        </div>

                        <div className="timeline-event-card">
                          <div className="timeline-event-main">
                            <div className="timeline-event-badges">
                              <span className="task-id-chip">{event.taskId}</span>
                              <span className={meta.badgeClass}>{event.actionType}</span>
                              <span className={getStatusBadgeClass(event.status)}>
                                {event.status}
                              </span>
                            </div>

                            <h3 className="timeline-event-title">{event.title}</h3>
                            <p className="timeline-event-desc">{event.description}</p>

                            <div className="timeline-event-meta">
                              <span>
                                <Calendar size={13} />
                                {event.displayDate}
                              </span>
                              {event.time && (
                                <span>
                                  <Clock size={13} />
                                  {event.time}
                                </span>
                              )}
                              <span>
                                <Building2 size={13} />
                                {event.department}
                              </span>
                            </div>
                          </div>

                          <div className="timeline-event-aside">
                            <Link
                              to={`/technician/tasks/${event.taskId}`}
                              className="btn-table-view"
                            >
                              <ExternalLink size={14} />
                              <span>View Task Details</span>
                            </Link>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  )
}

export default TaskHistory

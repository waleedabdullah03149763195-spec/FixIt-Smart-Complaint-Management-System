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
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PlayCircle,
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
// Mock Chronological Technician Task History Dataset
// ============================================================================

const INITIAL_HISTORY_EVENTS = [
  {
    id: 'HIST-012',
    taskId: 'CMP-1046',
    title: 'Emergency Exit Corridor Signage Unlit',
    department: 'Electrical & Power Systems',
    date: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    time: '10:40 AM',
    actionType: 'Task Assigned',
    status: 'Pending',
    description:
      'Work order assigned by Admin Eleanor Vance for Hostel Block A 2nd Floor emergency exit lighting fixtures.',
  },
  {
    id: 'HIST-011',
    taskId: 'CMP-1052',
    title: 'Main Distribution Panel Tripping in Science Lab',
    department: 'Electrical & Power Systems',
    date: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    time: '09:15 AM',
    actionType: 'Task Assigned',
    status: 'Pending',
    description:
      'Urgent safety dispatch assigned with lock-out / tag-out instructions for Basement Panel 2.',
  },
  {
    id: 'HIST-010',
    taskId: 'CMP-1048',
    title: 'Faulty AC Cooling Compressor in Computer Lab 3',
    department: 'Electrical & Power Systems',
    date: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    time: '09:05 AM',
    actionType: 'Notes Added',
    status: 'In Progress',
    description:
      'Logged field diagnostic note: Confirmed failing 45/5 µF dual-run capacitor on rooftop condenser unit #3B.',
  },
  {
    id: 'HIST-009',
    taskId: 'CMP-1048',
    title: 'Faulty AC Cooling Compressor in Computer Lab 3',
    department: 'Electrical & Power Systems',
    date: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    time: '08:45 AM',
    actionType: 'Task Started',
    status: 'In Progress',
    description:
      'Commenced on-site inspection in Academic Complex Room 302 and rooftop condenser bay.',
  },
  {
    id: 'HIST-008',
    taskId: 'CMP-1043',
    title: 'Projector Ceiling Power Outlet Loose',
    department: 'IT Support',
    date: '2026-11-30',
    displayDate: 'Nov 30, 2026',
    time: '03:40 PM',
    actionType: 'Status Updated',
    status: 'In Progress',
    description:
      'Updated task status from Pending to In Progress after coordinating ceiling lift access with AV team.',
  },
  {
    id: 'HIST-007',
    taskId: 'CMP-1044',
    title: 'HVAC Thermostat Calibration Error in Seminar 201',
    department: 'General Maintenance',
    date: '2026-11-30',
    displayDate: 'Nov 30, 2026',
    time: '01:10 PM',
    actionType: 'Task Assigned',
    status: 'Pending',
    description:
      'Assigned preventive zone controller calibration request for Humanities Wing Room 201.',
  },
  {
    id: 'HIST-006',
    taskId: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    department: 'Electrical & Power Systems',
    date: '2026-11-28',
    displayDate: 'Nov 28, 2026',
    time: '01:30 PM',
    actionType: 'Task Completed',
    status: 'Completed',
    description:
      'Marked repair completed after replacing 3 LED ballast drivers and verifying flicker-free lighting.',
  },
  {
    id: 'HIST-005',
    taskId: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    department: 'Electrical & Power Systems',
    date: '2026-11-28',
    displayDate: 'Nov 28, 2026',
    time: '11:25 AM',
    actionType: 'Task Started',
    status: 'In Progress',
    description:
      'Started branch circuit inspection in Central Library 1st Floor Reading Bay C.',
  },
  {
    id: 'HIST-004',
    taskId: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    department: 'Electrical & Power Systems',
    date: '2026-11-26',
    displayDate: 'Nov 26, 2026',
    time: '05:10 PM',
    actionType: 'Task Completed',
    status: 'Completed',
    description:
      'Completed GFCI duplex replacement and passed thermal load and ground impedance checks.',
  },
  {
    id: 'HIST-003',
    taskId: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    department: 'Electrical & Power Systems',
    date: '2026-11-26',
    displayDate: 'Nov 26, 2026',
    time: '04:15 PM',
    actionType: 'Notes Added',
    status: 'In Progress',
    description:
      'Recorded safety advisory for lab TA regarding maximum branch circuit load on bench #4.',
  },
  {
    id: 'HIST-002',
    taskId: 'CMP-1025',
    title: 'Backup Generator Transfer Switch Routine Test',
    department: 'Electrical & Power Systems',
    date: '2026-11-22',
    displayDate: 'Nov 22, 2026',
    time: '10:15 AM',
    actionType: 'Task Completed',
    status: 'Completed',
    description:
      'Closed scheduled ATS test with 4.2-second switchover latency verified nominal.',
  },
  {
    id: 'HIST-001',
    taskId: 'CMP-1007',
    title: 'Parking Lot South Light Pole Photocell Failure',
    department: 'Electrical & Power Systems',
    date: '2026-10-29',
    displayDate: 'Oct 29, 2026',
    time: '04:50 PM',
    actionType: 'Status Updated',
    status: 'Completed',
    description:
      'Final status transitioned to Completed following bucket-truck photocell replacement on mast #7.',
  },
]

const ACTIVITY_TYPES = [
  'All',
  'Task Assigned',
  'Task Started',
  'Status Updated',
  'Notes Added',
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

  const [historyEvents] = useState(INITIAL_HISTORY_EVENTS)
  const [searchQuery, setSearchQuery] = useState('')
  const [activityFilter, setActivityFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Summary Metrics
  const stats = useMemo(() => {
    const totalActivities = historyEvents.length
    const completedEventsCount = historyEvents.filter(
      (e) => e.actionType === 'Task Completed'
    ).length
    const notesLoggedCount = historyEvents.filter(
      (e) => e.actionType === 'Notes Added'
    ).length
    const statusUpdatesCount = historyEvents.filter(
      (e) => e.actionType === 'Status Updated' || e.actionType === 'Task Started'
    ).length

    return {
      totalActivities,
      completedEventsCount,
      notesLoggedCount,
      statusUpdatesCount,
    }
  }, [historyEvents])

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
        matchesDate = item.date === '2026-12-01'
      } else if (dateFilter === '7d') {
        matchesDate = item.date >= '2026-11-24'
      } else if (dateFilter === 'nov') {
        matchesDate = item.date.startsWith('2026-11')
      } else if (dateFilter === 'oct') {
        matchesDate = item.date.startsWith('2026-10')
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
      case 'Task Assigned':
        return {
          nodeClass: 'node--assigned',
          badgeClass: 'action-type-badge action-badge--assigned',
          icon: <Bell size={15} />,
        }
      case 'Task Started':
        return {
          nodeClass: 'node--started',
          badgeClass: 'action-type-badge action-badge--started',
          icon: <PlayCircle size={15} />,
        }
      case 'Status Updated':
        return {
          nodeClass: 'node--status',
          badgeClass: 'action-type-badge action-badge--status',
          icon: <RefreshCw size={15} />,
        }
      case 'Notes Added':
        return {
          nodeClass: 'node--notes',
          badgeClass: 'action-type-badge action-badge--notes',
          icon: <MessageSquare size={15} />,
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
      case 'Completed':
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
            to="/technician/tasks/CMP-1052"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>Task Details</span>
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
                Chronological audit log of task dispatches, starts, status changes, notes, and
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
                <ChevronDown size={14} color="#64748b" />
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
                  <span className="history-stat-label">Starts & Status Changes</span>
                  <div className="history-stat-val" style={{ color: '#7c3aed' }}>
                    {stats.statusUpdatesCount}
                  </div>
                </div>
                <div className="history-stat-icon metric-icon--indigo">
                  <RefreshCw size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Active workflow transitions</div>
            </div>

            <div className="history-stat-card">
              <div className="history-stat-top">
                <div>
                  <span className="history-stat-label">Diagnostic Notes</span>
                  <div className="history-stat-val" style={{ color: '#d97706' }}>
                    {stats.notesLoggedCount}
                  </div>
                </div>
                <div className="history-stat-icon metric-icon--amber">
                  <MessageSquare size={21} />
                </div>
              </div>
              <div className="history-stat-foot">Field inspection remarks logged</div>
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
                <option value="today">Today (Dec 01)</option>
                <option value="7d">Last 7 Days</option>
                <option value="nov">November 2026</option>
                <option value="oct">October 2026</option>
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

            {filteredEvents.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <History size={26} />
                </div>
                <h3>No Activity History Found</h3>
                <p>
                  No technician activity records matched your current search or activity/date
                  filters. Clear active filters to inspect your full timeline.
                </p>
                <button
                  type="button"
                  className="btn-tech-primary"
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={15} />
                  <span>Clear Filters</span>
                </button>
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
                              <span>
                                <Clock size={13} />
                                {event.time}
                              </span>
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

import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  AlertCircle,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  Eye,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  Wrench,
  X,
  Loader2,
} from 'lucide-react'
import { getMyTasks } from '../services/taskService'
import './CompletedTasks.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Real completed-task helpers
//
// GET /api/tasks/my returns the technician's assigned complaints; the ones
// with status 'resolved' are the completed tasks. The API provides no
// turnaround hours, user ratings, resolution notes, or technician remarks,
// so this page only renders the fields the API actually returns.
// updated_at is refreshed on every UPDATE, so for a resolved task it is the
// time the task was last changed (i.e. resolved).
// ============================================================================

const capitalize = (value) =>
  typeof value === 'string' && value.length > 0
    ? value.charAt(0).toUpperCase() + value.slice(1)
    : ''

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

const normalizeCompletedTask = (apiTask) => ({
  id: apiTask._id || apiTask.id || '',
  title: apiTask.title || 'Untitled Task',
  department: apiTask.category || 'General',
  location: apiTask.location || 'Unknown location',
  description: apiTask.description || 'No description provided.',
  priority: capitalize(apiTask.priority) || 'Medium',
  completionDate: toDateKey(apiTask.updatedAt),
  displayCompletionDate: formatDisplayDate(apiTask.updatedAt),
})

function CompletedTasks() {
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

  const [completedTasks, setCompletedTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')
  const [sortOrder, setSortOrder] = useState('newest') // 'newest' | 'oldest'
  const [selectedTask, setSelectedTask] = useState(null)

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Fetch the technician's real tasks and keep only the resolved ones.
  useEffect(() => {
    let cancelled = false

    const fetchCompletedTasks = async () => {
      setIsLoading(true)
      setError('')
      try {
        const result = await getMyTasks()
        const tasksList = Array.isArray(result?.tasks) ? result.tasks : []
        if (!cancelled) {
          setCompletedTasks(
            tasksList
              .filter((t) => typeof t?.status === 'string' && t.status.toLowerCase() === 'resolved')
              .map(normalizeCompletedTask)
          )
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Failed to load completed tasks.')
          setCompletedTasks([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    fetchCompletedTasks()
    return () => {
      cancelled = true
    }
  }, [])

  // Department options derived from the real categories in the data.
  const departmentOptions = useMemo(() => {
    const departments = [...new Set(completedTasks.map((t) => t.department))].sort()
    return ['All', ...departments]
  }, [completedTasks])

  // Completion Statistics (only what the API provides)
  const stats = useMemo(() => {
    const totalCompleted = completedTasks.length
    const currentMonthKey = new Date().toISOString().slice(0, 7)
    const thisMonthCount = completedTasks.filter((t) =>
      t.completionDate.startsWith(currentMonthKey)
    ).length
    const thisWeekCount = completedTasks.filter(
      (t) => t.completionDate && t.completionDate >= daysAgoKey(7)
    ).length
    const last30DaysCount = completedTasks.filter(
      (t) => t.completionDate && t.completionDate >= daysAgoKey(30)
    ).length
    const currentMonthLabel = new Date().toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    })

    return {
      totalCompleted,
      thisMonthCount,
      thisWeekCount,
      last30DaysCount,
      currentMonthKey,
      currentMonthLabel,
    }
  }, [completedTasks])

  // Filtered & Sorted Records
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return completedTasks
      .filter((task) => {
        const matchesQuery =
          !q ||
          task.id.toLowerCase().includes(q) ||
          task.title.toLowerCase().includes(q) ||
          task.location.toLowerCase().includes(q)

        const matchesDept =
          departmentFilter === 'All' || task.department === departmentFilter

        let matchesDate = true
        if (dateFilter === '7d') {
          matchesDate = task.completionDate !== '' && task.completionDate >= daysAgoKey(7)
        } else if (dateFilter === '30d') {
          matchesDate = task.completionDate !== '' && task.completionDate >= daysAgoKey(30)
        } else if (dateFilter === 'month') {
          matchesDate = task.completionDate.startsWith(stats.currentMonthKey)
        }

        return matchesQuery && matchesDept && matchesDate
      })
      .sort((a, b) => {
        if (sortOrder === 'oldest') {
          return a.completionDate.localeCompare(b.completionDate)
        }
        return b.completionDate.localeCompare(a.completionDate)
      })
  }, [completedTasks, searchQuery, departmentFilter, dateFilter, sortOrder, stats.currentMonthKey])

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    departmentFilter !== 'All' ||
    dateFilter !== 'All' ||
    sortOrder !== 'newest'

  const handleResetFilters = () => {
    setSearchQuery('')
    setDepartmentFilter('All')
    setDateFilter('All')
    setSortOrder('newest')
  }

  const getPriorityClass = (priority) => {
    switch (priority) {
      case 'Urgent':
        return 'priority-indicator priority-indicator--urgent'
      case 'High':
        return 'priority-indicator priority-indicator--high'
      case 'Medium':
        return 'priority-indicator priority-indicator--medium'
      default:
        return 'priority-indicator priority-indicator--low'
    }
  }

  return (
    <div className="completed-tasks-layout">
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
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardCheck size={18} />
            <span>Completed Tasks</span>
          </Link>

          <Link
            to="/technician/history"
            className="sidebar-nav__item"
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
          Main Completed Tasks Workspace
          ==================================================================== */}
      <div className="completed-tasks-main">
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
                <span>Completed Tasks Archive</span>
                <span className="tech-portal-badge">{stats.totalCompleted} Closed</span>
              </h1>
              <p>
                Review your resolved maintenance tickets.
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
                  `You have completed ${stats.totalCompleted} task(s).`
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

        <main className="completed-tasks-content">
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
              1. Completion Statistics Strip
              ================================================================ */}
          <section className="completed-stats-grid" aria-label="Completion statistics">
            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">Total Completed</span>
                  <div className="completed-stat-val">{stats.totalCompleted}</div>
                </div>
                <div className="completed-stat-icon metric-icon--emerald">
                  <CheckCircle2 size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">Verified closed work orders</div>
            </div>

            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">Completed This Month</span>
                  <div className="completed-stat-val" style={{ color: '#2563eb' }}>
                    {stats.thisMonthCount}
                  </div>
                </div>
                <div className="completed-stat-icon metric-icon--blue">
                  <Calendar size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">{stats.currentMonthLabel} output</div>
            </div>

            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">Completed This Week</span>
                  <div className="completed-stat-val" style={{ color: '#7c3aed' }}>
                    {stats.thisWeekCount}
                  </div>
                </div>
                <div className="completed-stat-icon metric-icon--indigo">
                  <Clock size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">Resolved in the last 7 days</div>
            </div>

            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">Completed Last 30 Days</span>
                  <div className="completed-stat-val" style={{ color: '#d97706' }}>
                    {stats.last30DaysCount}
                  </div>
                </div>
                <div className="completed-stat-icon metric-icon--amber">
                  <Calendar size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">Resolved in the last 30 days</div>
            </div>
          </section>

          {/* ================================================================
              2. Search, Filters & Sort Toolbar
              ================================================================ */}
          <section className="completed-toolbar-card" aria-label="Search and filter completed tasks">
            <div className="completed-toolbar-left">
              <div className="admin-search-wrap">
                <Search size={16} className="admin-search-icon" />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Search completed tasks by ID or title..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="completed-toolbar-right">
              <select
                className="table-filter-select"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filter by department"
              >
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept === 'All' ? 'All Departments' : dept}
                  </option>
                ))}
              </select>

              <select
                className="table-filter-select"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by completion date"
              >
                <option value="All">All Completion Dates</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="month">This Month</option>
              </select>

              <select
                className="table-filter-select"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                aria-label="Sort by completion date"
              >
                <option value="newest">Sort: Newest Completed</option>
                <option value="oldest">Sort: Oldest Completed</option>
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
              3. Completed Tasks Table + Responsive Mobile Cards + Empty State
              ================================================================ */}
          <section className="completed-table-card" aria-label="Completed maintenance tasks">
            {isLoading ? (
              <div className="feedback-empty-state" role="status" aria-live="polite">
                <div className="feedback-empty-icon">
                  <Loader2 size={26} className="loading-spinner-icon" />
                </div>
                <h3>Loading Completed Tasks</h3>
                <p>Fetching your resolved work orders from the server…</p>
              </div>
            ) : error ? (
              <div className="feedback-empty-state" role="alert">
                <div className="feedback-empty-icon">
                  <AlertCircle size={26} />
                </div>
                <h3>Could Not Load Completed Tasks</h3>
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
            ) : filteredTasks.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <ClipboardCheck size={26} />
                </div>
                <h3>
                  {completedTasks.length === 0
                    ? 'No Completed Tasks Yet'
                    : 'No Completed Tasks Match'}
                </h3>
                <p>
                  {completedTasks.length === 0
                    ? 'You have not resolved any assigned tasks yet. Completed work orders will appear here.'
                    : 'No resolved work orders matched your current search or department/date filters. Reset filters to view your full completion log.'}
                </p>
                {completedTasks.length > 0 && (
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
              <>
                {/* Desktop Table */}
                <div className="admin-table-container completed-desktop-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Task ID</th>
                        <th>Title & Location</th>
                        <th>Department</th>
                        <th>Priority</th>
                        <th>Completion Date</th>
                        <th>Description</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTasks.map((task) => (
                        <tr key={task.id}>
                          <td>
                            <span className="task-id-chip">{task.id}</span>
                          </td>

                          <td>
                            <span className="table-complaint-title">{task.title}</span>
                            <span className="table-complaint-loc">
                              <MapPin
                                size={12}
                                style={{ verticalAlign: 'middle', marginRight: 3 }}
                              />
                              {task.location}
                            </span>
                          </td>

                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}>
                              <Building2 size={14} color="#64748b" />
                              {task.department}
                            </span>
                          </td>

                          <td>
                            <span className={getPriorityClass(task.priority)}>
                              {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                              {task.priority}
                            </span>
                          </td>

                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.83rem' }}>
                            <strong>{task.displayCompletionDate}</strong>
                          </td>

                          <td>
                            <p className="resolution-summary-snippet" title={task.description}>
                              {task.description}
                            </p>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="btn-table-view"
                              onClick={() => setSelectedTask(task)}
                            >
                              <Eye size={14} />
                              <span>View Details</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Responsive Mobile Cards */}
                <div className="completed-mobile-cards">
                  {filteredTasks.map((task) => (
                    <div key={task.id} className="completed-mobile-card">
                      <div className="completed-mobile-head">
                        <span className="task-id-chip">{task.id}</span>
                        <span className="badge-status badge-status--resolved">Completed</span>
                      </div>

                      <strong style={{ color: 'var(--navy)', fontSize: '0.96rem' }}>
                        {task.title}
                      </strong>

                      <div className="completed-mobile-meta">
                        <span>
                          Dept: <strong>{task.department}</strong>
                        </span>
                        <span>
                          Closed: <strong>{task.displayCompletionDate}</strong>
                        </span>
                        <span style={{ gridColumn: '1 / -1' }}>
                          Location: <strong>{task.location}</strong>
                        </span>
                      </div>

                      <p className="resolution-summary-snippet">{task.description}</p>

                      <div className="completed-mobile-footer">
                        <span className={getPriorityClass(task.priority)}>{task.priority}</span>
                        <button
                          type="button"
                          className="btn-table-view"
                          onClick={() => setSelectedTask(task)}
                        >
                          <Eye size={14} />
                          <span>View Details</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </main>
      </div>

      {/* ====================================================================
          Completed Task Details Modal
          ==================================================================== */}
      {selectedTask && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedTask(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="completedDetailTitle"
        >
          <div className="feedback-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="completedDetailTitle">Completed Task • {selectedTask.id}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  Closed on {selectedTask.displayCompletionDate}
                </span>
              </div>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setSelectedTask(null)}
                aria-label="Close completed task details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-ticket-preview">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className="task-id-chip">{selectedTask.id}</span>
                  <span className={getPriorityClass(selectedTask.priority)}>
                    {selectedTask.priority} Priority
                  </span>
                  <span className="badge-status badge-status--resolved">Completed</span>
                </div>
                <div className="modal-ticket-title" style={{ marginTop: '0.5rem', fontSize: '1rem' }}>
                  {selectedTask.title}
                </div>
              </div>

              <div className="user-details-grid">
                <div className="user-detail-tile">
                  <label>Department</label>
                  <span>{selectedTask.department}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Location</label>
                  <span>{selectedTask.location}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Completion Date</label>
                  <span>{selectedTask.displayCompletionDate}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Priority</label>
                  <span className={getPriorityClass(selectedTask.priority)}>
                    {selectedTask.priority} Priority
                  </span>
                </div>
              </div>

              <div className="resolution-notes-card">
                <span className="resolution-notes-label">Description</span>
                <p className="resolution-notes-body">{selectedTask.description}</p>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-report-outline"
                onClick={() => setSelectedTask(null)}
              >
                Close
              </button>

              <Link
                to={`/technician/tasks/${selectedTask.id}`}
                className="btn-tech-primary"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} />
                <span>Open Full Task Page</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CompletedTasks

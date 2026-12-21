import { logoutUser } from '../services/authService'
import { useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  PlayCircle,
  User,
  Wrench,
  X,
} from 'lucide-react'
import { getTaskById, updateTaskStatus } from '../services/taskService'
import './TaskDetails.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Real task data helpers
//
// Tasks come from GET /api/tasks/:id. The API returns lowercase status /
// priority values (e.g. 'in-progress', 'high'), ISO timestamps, the reporter's
// details under `createdBy`, and the assignee under `assignedTechnician`.
// There are no images, admin instructions, technician notes, or work-summary
// fields in the API, so this page only renders what the API provides.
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

const formatDateTime = (iso) => {
  if (!iso) return 'Not available'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Not available'
  return `${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })} • ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
}

// Normalize one API task into the shape this page renders.
const normalizeTask = (apiTask) => {
  const reporter = apiTask.createdBy && typeof apiTask.createdBy === 'object'
    ? apiTask.createdBy
    : null
  const technician =
    apiTask.assignedTechnician && typeof apiTask.assignedTechnician === 'object'
      ? apiTask.assignedTechnician
      : null
  const rawStatus =
    typeof apiTask.status === 'string' ? apiTask.status.toLowerCase() : ''

  return {
    id: apiTask._id || apiTask.id || '',
    title: apiTask.title || 'Untitled Task',
    description: apiTask.description || 'No description provided.',
    priority: capitalize(apiTask.priority) || 'Medium',
    rawStatus,
    status: formatStatusLabel(apiTask.status),
    department: apiTask.category || 'General',
    location: apiTask.location || 'Unknown location',
    createdAt: apiTask.createdAt || null,
    updatedAt: apiTask.updatedAt || null,
    displayAssignedDate: formatDateTime(apiTask.createdAt),
    displayUpdatedDate: formatDateTime(apiTask.updatedAt),
    assignedTechnicianName: technician?.fullName || 'Not assigned',
    contact: {
      name: reporter?.fullName || 'Unknown reporter',
      role: reporter
        ? `${capitalize(reporter.role) || 'User'}${reporter.studentStaffId ? ` (ID: ${reporter.studentStaffId})` : ''}`
        : 'Reporter',
      email: reporter?.email || 'Not provided',
      phone: apiTask.reporterPhone || reporter?.phone || 'Not provided',
    },
  }
}

// Build the activity timeline from the real fields the API returns. No events
// are invented: only the complaint's creation and its most recent update
// (when it differs from creation) are shown.
const buildTimeline = (task) => {
  const events = []

  if (task.createdAt) {
    events.push({
      id: 'tl-created',
      title: `Complaint Submitted by ${task.contact.name}`,
      desc: `Logged in ${task.department} — ${task.location}.`,
      time: task.displayAssignedDate,
      tone: 'info',
    })
  }

  if (
    task.updatedAt &&
    task.updatedAt !== task.createdAt
  ) {
    events.push({
      id: 'tl-updated',
      title: `Task Updated — ${task.status}`,
      desc: 'Most recent change recorded for this task.',
      time: task.displayUpdatedDate,
      tone: task.rawStatus === 'resolved' ? 'success' : 'warn',
    })
  }

  return events
}

function TaskDetails() {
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
  const { id } = useParams()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const [task, setTask] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)

  const [confirmModalOpen, setConfirmModalOpen] = useState(false)

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4500)
  }

  // Fetch the real task from GET /api/tasks/:id
  useEffect(() => {
    let cancelled = false

    const fetchTask = async () => {
      setIsLoading(true)
      setLoadError('')
      try {
        const result = await getTaskById(id)
        if (!cancelled) {
          if (result?.task) {
            setTask(normalizeTask(result.task))
          } else {
            setLoadError('The server returned an unexpected response.')
            setTask(null)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err?.message || 'Failed to load task details.')
          setTask(null)
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    fetchTask()
    return () => {
      cancelled = true
    }
  }, [id])

  // The backend only allows: assigned -> in-progress, in-progress -> resolved.
  const canStart = task?.rawStatus === 'assigned'
  const canComplete = task?.rawStatus === 'in-progress'

  const handleStatusUpdate = async (nextStatus, successMessage) => {
    if (!task || isUpdating) return
    setIsUpdating(true)
    try {
      const result = await updateTaskStatus(task.id, nextStatus)
      if (result?.task) {
        setTask(normalizeTask(result.task))
      }
      showToast('success', successMessage)
    } catch (err) {
      showToast('error', err?.message || 'Failed to update task status.')
    } finally {
      setIsUpdating(false)
    }
  }

  const handleStartTask = () => {
    handleStatusUpdate('in-progress', `Task ${task.id} started — status updated to "In Progress".`)
  }

  const handleConfirmCompletion = () => {
    setConfirmModalOpen(false)
    handleStatusUpdate('resolved', `Task ${task.id} successfully marked as Completed!`)
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="task-details-layout">
        <div className="task-details-main">
          <div className="task-details-content">
            <div className="task-not-found-card" role="status" aria-live="polite">
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  background: '#eff6ff',
                  color: '#2563eb',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <Loader2 size={32} className="loading-spinner-icon" />
              </div>
              <h2>Loading Task Details</h2>
              <p>Fetching the assigned task from the server…</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Error / not-found state
  if (loadError || !task) {
    return (
      <div className="task-details-layout">
        <div className="task-details-main">
          <div className="task-details-content">
            <div className="task-not-found-card" role="alert">
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  background: '#fef2f2',
                  color: '#dc2626',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <AlertCircle size={32} />
              </div>
              <h2>Task Record Not Found</h2>
              <p>
                We could not load the assigned maintenance task matching ID{' '}
                <strong>{id || 'Unknown'}</strong>.{' '}
                {loadError || 'Please verify the task ID or return to your Assigned Tasks queue.'}
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <Link to="/technician/tasks" className="btn-tech-primary" style={{ textDecoration: 'none' }}>
                  <ArrowLeft size={16} />
                  <span>Back to Assigned Tasks</span>
                </Link>
                <Link to="/technician/dashboard" className="btn-back-tasks">
                  <span>Technician Dashboard</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const timeline = buildTimeline(task)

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

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Pending':
        return 'badge-status badge-status--pending'
      case 'In Progress':
        return 'badge-status badge-status--progress'
      case 'Resolved':
        return 'badge-status badge-status--resolved'
      default:
        return 'badge-status badge-status--rejected'
    }
  }

  return (
    <div className="task-details-layout">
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
            to={`/technician/tasks/${task.id}`}
            className="sidebar-nav__item sidebar-nav__item--active"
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
            className="sidebar-nav__item"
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
          Main Task Details Workspace
          ==================================================================== */}
      <div className="task-details-main">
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
                <span>Task Inspection • {task.id}</span>
                <span className="tech-portal-badge">{task.status}</span>
              </h1>
              <p>
                {task.location} • {task.department}
              </p>
            </div>
          </div>

          <div className="tech-header-controls">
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

        <main className="task-details-content">
          {/* Top Navigation & Primary Workflow Actions */}
          <div className="task-top-nav-row">
            <Link to="/technician/tasks" className="btn-back-tasks">
              <ArrowLeft size={16} />
              <span>Back to Assigned Tasks</span>
            </Link>

            <div className="task-top-actions">
              {canStart && (
                <button
                  type="button"
                  className="btn-tech-primary"
                  onClick={handleStartTask}
                  disabled={isUpdating}
                >
                  <PlayCircle size={16} />
                  <span>Start Task</span>
                </button>
              )}

              {canComplete && (
                <button
                  type="button"
                  className="btn-complete-task"
                  onClick={() => setConfirmModalOpen(true)}
                  disabled={isUpdating}
                >
                  <CheckCircle2 size={16} />
                  <span>Mark Task as Completed</span>
                </button>
              )}
            </div>
          </div>

          {/* Toast Success / Feedback Message */}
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

          {/* Hero Card: Title, Priority, Status Selector */}
          <section className="task-hero-card" aria-label="Task summary header">
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="task-hero-badges">
                <span className="task-id-chip">{task.id}</span>
                <span className={getPriorityClass(task.priority)}>
                  {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                  {task.priority} Priority
                </span>
                <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
              </div>

              <h2 className="task-hero-title">{task.title}</h2>

              <div className="task-hero-meta-row">
                <span>
                  <Building2 size={14} />
                  {task.department}
                </span>
                <span>
                  <MapPin size={14} />
                  {task.location}
                </span>
                <span>
                  <Calendar size={14} />
                  Submitted: {task.displayAssignedDate}
                </span>
              </div>
            </div>

            <div className="task-hero-status-control">
              <label>Current Status</label>
              <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                Assigned to {task.assignedTechnicianName}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                Last updated: {task.displayUpdatedDate}
              </span>
            </div>
          </section>

          {/* Main 2-Column Workspace */}
          <div className="task-details-grid">
            {/* ==============================================================
                Left Column: Description & Location
                ============================================================== */}
            <div className="task-column-stack">
              {/* Complaint Description */}
              <section className="task-card" aria-label="Complaint description">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <FileText size={17} color="#2563eb" />
                    <span>Complaint Description</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <p style={{ fontSize: '0.94rem', lineHeight: 1.65, color: 'var(--navy)' }}>
                    {task.description}
                  </p>

                  <div className="task-info-grid">
                    <div className="task-info-tile">
                      <label>Category</label>
                      <span>{task.department}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Submitted On</label>
                      <span>{task.displayAssignedDate}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Location</label>
                      <span>{task.location}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Assigned Technician</label>
                      <span>{task.assignedTechnicianName}</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* ==============================================================
                Right Column: Reporter Contact & Activity Timeline
                ============================================================== */}
            <div className="task-column-stack">
              {/* User Contact Information */}
              <section className="task-card" aria-label="User contact information">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <User size={17} color="#1e7fe0" />
                    <span>Reporter Contact Information</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <div className="task-info-tile">
                    <label>Submitted By</label>
                    <span>{task.contact.name}</span>
                    <small style={{ color: 'var(--muted)', fontSize: '0.78rem' }}>
                      {task.contact.role}
                    </small>
                  </div>

                  <div className="task-info-tile">
                    <label>Email Address</label>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Mail size={14} color="#2563eb" />
                      {task.contact.email}
                    </span>
                  </div>

                  <div className="task-info-tile">
                    <label>Phone Number</label>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Phone size={14} color="#059669" />
                      {task.contact.phone}
                    </span>
                  </div>
                </div>
              </section>


              <section className="task-card" aria-label="Task activity timeline">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <Clock size={17} color="#059669" />
                    <span>Task Activity Timeline</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  {timeline.length === 0 ? (
                    <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
                      No timeline events recorded for this task yet.
                    </p>
                  ) : (
                    <div className="admin-activity-list">
                      {timeline.map((ev) => {
                      const iconBg =
                        ev.tone === 'success'
                          ? '#ecfdf5'
                          : ev.tone === 'warn'
                            ? '#fffbeb'
                            : '#eff6ff'
                      const iconColor =
                        ev.tone === 'success'
                          ? '#059669'
                          : ev.tone === 'warn'
                            ? '#d97706'
                            : '#2563eb'

                      return (
                        <div key={ev.id} className="admin-activity-item">
                          <div
                            className="activity-icon-bubble"
                            style={{ background: iconBg, color: iconColor }}
                          >
                            {ev.tone === 'success' ? (
                              <CheckCircle2 size={15} />
                            ) : (
                              <Wrench size={15} />
                            )}
                          </div>
                          <div className="activity-body">
                            <span className="activity-title-line">{ev.title}</span>
                            <span className="activity-desc">{ev.desc}</span>
                            <span className="activity-time">{ev.time}</span>
                          </div>
                        </div>
                      )
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      {/* ====================================================================
          Mark Task as Completed Confirmation Modal
          ==================================================================== */}
      {confirmModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setConfirmModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="completeConfirmTitle"
        >
          <div className="assign-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="completeConfirmTitle">Confirm Task Completion</h3>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setConfirmModalOpen(false)}
                aria-label="Close confirmation dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">{task.id}</span>
                <div className="modal-ticket-title">{task.title}</div>
              </div>

              <div className="task-info-tile">
                <label>Current Status</label>
                <span>{task.status}</span>
              </div>

              <div className="task-info-tile">
                <label>New Status</label>
                <span>Resolved</span>
              </div>

              <p style={{ fontSize: '0.88rem', color: 'var(--muted)', lineHeight: 1.55 }}>
                This will update the task status on the server and notify the reporter.
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-report-outline"
                onClick={() => setConfirmModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-complete-task"
                onClick={handleConfirmCompletion}
                disabled={isUpdating}
              >
                <CheckCircle2 size={15} />
                <span>Confirm & Mark Completed</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TaskDetails

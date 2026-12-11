import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PlayCircle,
  RotateCcw,
  Search,
  User,
  Wrench,
  X,
  Loader2,
} from 'lucide-react'
import { getMyTasks, updateTaskStatus } from '../services/taskService'
import './AssignedTasks.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Mock Technician & Assigned Tasks Dataset
// ============================================================================

const INITIAL_ASSIGNED_TASKS = [
  {
    id: 'CMP-1052',
    title: 'Main Distribution Panel Tripping in Science Lab',
    department: 'Electrical',
    location: 'Science Complex Block C, Basement Panel 2',
    assignedDate: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    priority: 'Urgent',
    status: 'Pending',
    reporterName: 'Jordan Lee',
    reporterPhone: '+1 (555) 401-2219',
    description:
      'Breaker #4 trips immediately whenever fume hoods and bench outlets draw concurrent load. Needs thermal inspection and relay replacement.',
  },
  {
    id: 'CMP-1048',
    title: 'Faulty AC Cooling Compressor in Computer Lab 3',
    department: 'Electrical',
    location: 'Academic Complex, Room 302',
    assignedDate: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    priority: 'High',
    status: 'In Progress',
    reporterName: 'Alex Morgan',
    reporterPhone: '+1 (555) 401-8842',
    description:
      'Room temperature reached 29°C during morning lab. Outdoor condenser fan stalls 5 minutes after compressor start.',
  },
  {
    id: 'CMP-1046',
    title: 'Emergency Exit Corridor Signage Unlit',
    department: 'Electrical',
    location: 'Hostel Block A, 2nd Floor North Corridor',
    assignedDate: '2026-12-01',
    displayDate: 'Dec 01, 2026',
    priority: 'High',
    status: 'Pending',
    reporterName: 'Sophia Patel',
    reporterPhone: '+1 (555) 392-1180',
    description:
      'Two illuminated exit fixtures near the north stairwell lost mains voltage and backup battery LED blinks amber.',
  },
  {
    id: 'CMP-1044',
    title: 'HVAC Thermostat Calibration Error in Seminar 201',
    department: 'General Maintenance',
    location: 'Humanities Wing, Room 201',
    assignedDate: '2026-11-30',
    displayDate: 'Nov 30, 2026',
    priority: 'Medium',
    status: 'Pending',
    reporterName: 'Prof. Elena Gomez',
    reporterPhone: '+1 (555) 290-3312',
    description:
      'Wall thermostat reads 18°C regardless of room temperature, leaving dampers continuously closed.',
  },
  {
    id: 'CMP-1043',
    title: 'Projector Ceiling Power Outlet Loose',
    department: 'IT Support',
    location: 'Lecture Hall B, Auditorium Ceiling Mount',
    assignedDate: '2026-11-30',
    displayDate: 'Nov 30, 2026',
    priority: 'Medium',
    status: 'In Progress',
    reporterName: 'Dr. Liam Chen',
    reporterPhone: '+1 (555) 881-0432',
    description:
      'Ceiling duplex receptacle drops power intermittently when motorized projection screen retracts.',
  },
  {
    id: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    department: 'Electrical',
    location: 'Central Library, 1st Floor Study Wing',
    assignedDate: '2026-11-28',
    displayDate: 'Nov 28, 2026',
    priority: 'Low',
    status: 'Completed',
    reporterName: 'Chloe Bennett',
    reporterPhone: '+1 (555) 774-5509',
    description:
      'Replaced three worn LED drivers and rewired flickering ceiling fixtures quietly during off-peak hours.',
  },
  {
    id: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    department: 'Electrical',
    location: 'Chemistry Block, Lab 202',
    assignedDate: '2026-11-26',
    displayDate: 'Nov 26, 2026',
    priority: 'High',
    status: 'Completed',
    reporterName: 'Priya Patel',
    reporterPhone: '+1 (555) 619-9043',
    description:
      'Isolated shorted GFCI duplex outlet, installed new industrial-grade receptacle, and verified ground continuity.',
  },
  {
    id: 'CMP-1025',
    title: 'Backup Generator Transfer Switch Routine Test',
    department: 'Electrical',
    location: 'Utility Plant Annex, Generator Bay 1',
    assignedDate: '2026-11-22',
    displayDate: 'Nov 22, 2026',
    priority: 'Medium',
    status: 'Completed',
    reporterName: 'Facility Operations',
    reporterPhone: 'Ext. 4100',
    description:
      'Completed scheduled monthly automatic transfer switch test under simulated load.',
  },
]

const PRIORITY_WEIGHT = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
}

function AssignedTasks() {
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
  const [availability, setAvailability] = useState('Available')
  const [toastMessage, setToastMessage] = useState(null)

  const [tasks, setTasks] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('All') // 'All' | 'Pending' | 'In Progress' | 'Completed'
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest') // 'newest' | 'oldest' | 'priority-desc' | 'priority-asc'

  const [selectedTask, setSelectedTask] = useState(null)

  // Fetch tasks from backend API
  useEffect(() => {
    const fetchTasks = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await getMyTasks()
        const tasksList = Array.isArray(response?.tasks) ? response.tasks : []
        
        const mappedTasks = tasksList.map(task => ({
          id: task._id || task.id || `TASK-${Math.random().toString(36).substr(2, 6)}`,
          title: task.title || 'Untitled Task',
          category: task.category || 'General',
          department: task.department || 'General',
          location: task.location || 'Unknown Location',
          assignedDate: task.createdAt ? new Date(task.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          displayDate: task.createdAt ? new Date(task.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown',
          priority: task.priority ? task.priority.charAt(0).toUpperCase() + task.priority.slice(1) : 'Medium',
          status: task.status ? task.status.charAt(0).toUpperCase() + task.status.slice(1).replace('-', ' ') : 'Pending',
          reporterName: task.createdBy?.fullName || 'Unknown Reporter',
          reporterPhone: task.createdBy?.phone || 'Not provided',
          description: task.description || 'No description provided',
        }))
        
        setTasks(mappedTasks)
      } catch (err) {
        setError(err.message || 'Failed to load tasks. Please try again.')
        setTasks([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchTasks()
  }, [])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4000)
  }

  const tabCounts = useMemo(() => {
    return {
      All: tasks.length,
      Pending: tasks.filter((t) => t.status.toLowerCase() === 'pending').length,
      'In Progress': tasks.filter((t) => 
        t.status.toLowerCase().includes('progress') || 
        t.status.toLowerCase() === 'assigned' ||
        t.status.toLowerCase() === 'in-progress'
      ).length,
      Completed: tasks.filter((t) => 
        t.status.toLowerCase() === 'resolved' || 
        t.status.toLowerCase() === 'completed'
      ).length,
    }
  }, [tasks])

  const hasActiveFilters =
    activeTab !== 'All' ||
    searchQuery.trim() !== '' ||
    statusFilter !== 'All' ||
    priorityFilter !== 'All' ||
    dateFilter !== 'All' ||
    sortBy !== 'newest'

  const handleResetFilters = () => {
    setActiveTab('All')
    setSearchQuery('')
    setStatusFilter('All')
    setPriorityFilter('All')
    setDateFilter('All')
    setSortBy('newest')
  }

  // Filtered and Sorted Task List
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return tasks
      .filter((task) => {
        const matchesTab = activeTab === 'All' || task.status === activeTab
        const matchesStatus = statusFilter === 'All' || task.status === statusFilter
        const matchesPriority = priorityFilter === 'All' || task.priority === priorityFilter
        const matchesQuery =
          !q ||
          task.id.toLowerCase().includes(q) ||
          task.title.toLowerCase().includes(q) ||
          task.location.toLowerCase().includes(q)

        let matchesDate = true
        if (dateFilter === 'today') {
          matchesDate = task.assignedDate === '2026-12-01'
        } else if (dateFilter === '7d') {
          matchesDate = task.assignedDate >= '2026-11-24'
        } else if (dateFilter === 'nov') {
          matchesDate = task.assignedDate.startsWith('2026-11')
        }

        return matchesTab && matchesStatus && matchesPriority && matchesQuery && matchesDate
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') {
          return a.assignedDate.localeCompare(b.assignedDate)
        }
        if (sortBy === 'priority-desc') {
          return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0)
        }
        if (sortBy === 'priority-asc') {
          return (PRIORITY_WEIGHT[a.priority] || 0) - (PRIORITY_WEIGHT[b.priority] || 0)
        }
        return b.assignedDate.localeCompare(a.assignedDate)
      })
  }, [tasks, activeTab, statusFilter, priorityFilter, searchQuery, dateFilter, sortBy])

  // Demo Status Update
  const handleStatusChange = (taskId, newStatus) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    )
    if (selectedTask && selectedTask.id === taskId) {
      setSelectedTask((prev) => ({ ...prev, status: newStatus }))
    }
    showToast('success', `Task ${taskId} status updated to "${newStatus}" (demo mode).`)
  }

  // Tab switch keeps status dropdown coherent
  const handleSelectTab = (tabName) => {
    setActiveTab(tabName)
    setStatusFilter('All')
  }

  const handleToggleAvailability = () => {
    const nextMap = {
      Available: 'Busy',
      Busy: 'Unavailable',
      Unavailable: 'Available',
    }
    const next = nextMap[availability]
    setAvailability(next)
    showToast('success', `Availability status changed to "${next}".`)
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

  const availabilityClass =
    availability === 'Available'
      ? 'availability-toggle-pill--available'
      : availability === 'Busy'
        ? 'availability-toggle-pill--busy'
        : 'availability-toggle-pill--unavailable'

  const availabilityDotClass =
    availability === 'Available'
      ? 'availability-dot--available'
      : availability === 'Busy'
        ? 'availability-dot--busy'
        : 'availability-dot--unavailable'

  return (
    <div className="assigned-tasks-layout">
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
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardList size={18} />
            <span>Assigned Tasks</span>
            <span className="sidebar-badge" style={{ background: '#2563eb' }}>
              {tabCounts.Pending + tabCounts['In Progress']}
            </span>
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
              <span className="sidebar-user__role">
                {userStaffId ? `${userStaffId} • ${availability}` : availability}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Assigned Tasks Workspace
          ==================================================================== */}
      <div className="assigned-tasks-main">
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
                <span>Assigned Tasks</span>
                <span className="tech-portal-badge">{tasks.length} Work Orders</span>
              </h1>
              <p>
                Manage field assignments, start pending tickets, and update repair progress.
              </p>
            </div>
          </div>

          <div className="tech-header-controls">
            <button
              type="button"
              className={`availability-toggle-pill ${availabilityClass}`}
              onClick={handleToggleAvailability}
              title="Click to cycle availability status"
            >
              <span className={`availability-dot ${availabilityDotClass}`} />
              <span>Status: {availability}</span>
            </button>

            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast(
                  'info',
                  `${tabCounts.Pending} pending tasks awaiting start in your queue.`
                )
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

        <main className="assigned-tasks-content">
          {/* Toast Alert */}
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
              1. Status Tabs Strip
              ================================================================ */}
          <div className="assigned-tabs-strip">
            <div className="assigned-status-tabs" role="tablist" aria-label="Task status tabs">
              {['All', 'Pending', 'In Progress', 'Completed'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={`assigned-tab-btn ${
                    activeTab === tab ? 'assigned-tab-btn--active' : ''
                  }`}
                  onClick={() => handleSelectTab(tab)}
                >
                  <span>{tab}</span>
                  <span className="assigned-tab-count">{tabCounts[tab]}</span>
                </button>
              ))}
            </div>

            <span style={{ fontSize: '0.82rem', color: 'var(--muted)', fontWeight: 600 }}>
              Showing {filteredTasks.length} of {tasks.length} assigned tasks
            </span>
          </div>

          {/* ================================================================
              2. Search, Filters & Sort Toolbar
              ================================================================ */}
          <section className="assigned-toolbar-card" aria-label="Search and filter assigned tasks">
            <div className="assigned-toolbar-left">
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

            <div className="assigned-toolbar-right">
              <select
                className="table-filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>

              <select
                className="table-filter-select"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
              >
                <option value="All">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                className="table-filter-select"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by assigned date"
              >
                <option value="All">All Dates</option>
                <option value="today">Today (Dec 01)</option>
                <option value="7d">Last 7 Days</option>
                <option value="nov">November 2026</option>
              </select>

              <select
                className="table-filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort tasks"
              >
                <option value="newest">Sort: Newest Date</option>
                <option value="oldest">Sort: Oldest Date</option>
                <option value="priority-desc">Sort: Highest Priority</option>
                <option value="priority-asc">Sort: Lowest Priority</option>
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
              3. Tasks Directory (Desktop Table + Responsive Mobile Cards + Empty State)
              ================================================================ */}
          <section className="assigned-table-card" aria-label="Assigned tasks list">
            {filteredTasks.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <ClipboardList size={26} />
                </div>
                <h3>No Assigned Tasks Found</h3>
                <p>
                  {tasks.length === 0
                    ? 'You currently have no assigned tasks in your queue.'
                    : 'No assigned tasks matched your current search or filter combination.'}
                </p>
                {hasActiveFilters && (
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
                <div className="admin-table-container assigned-desktop-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Task ID</th>
                        <th>Title & Location</th>
                        <th>Department</th>
                        <th>Assigned Date</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Actions</th>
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

                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.83rem' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              <Calendar size={13} color="#64748b" />
                              {task.displayDate}
                            </span>
                          </td>

                          <td>
                            <span className={getPriorityClass(task.priority)}>
                              {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                              {task.priority}
                            </span>
                          </td>

                          <td>
                            <span className={getStatusBadgeClass(task.status)}>
                              {task.status}
                            </span>
                          </td>

                          <td>
                            <div className="assigned-actions-row">
                              <Link
                                to={`/technician/tasks/${task.id}`}
                                className="btn-table-view"
                              >
                                <Eye size={14} />
                                <span>Details</span>
                              </Link>

                              {task.status === 'Pending' && (
                                <button
                                  type="button"
                                  className="btn-start-task"
                                  onClick={() => handleStatusChange(task.id, 'In Progress')}
                                >
                                  <PlayCircle size={14} />
                                  <span>Start Task</span>
                                </button>
                              )}

                              <select
                                className="status-update-select"
                                value={task.status}
                                onChange={(e) => handleStatusChange(task.id, e.target.value)}
                                aria-label={`Update status for ${task.id}`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                              </select>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Responsive Mobile Cards */}
                <div className="assigned-mobile-cards">
                  {filteredTasks.map((task) => (
                    <div key={task.id} className="assigned-mobile-card">
                      <div className="assigned-mobile-card__top">
                        <span className="task-id-chip">{task.id}</span>
                        <span className={getStatusBadgeClass(task.status)}>
                          {task.status}
                        </span>
                      </div>

                      <strong style={{ color: 'var(--navy)', fontSize: '0.96rem' }}>
                        {task.title}
                      </strong>

                      <div className="assigned-mobile-card__meta">
                        <span>
                          Dept: <strong>{task.department}</strong>
                        </span>
                        <span>
                          Date: <strong>{task.displayDate}</strong>
                        </span>
                        <span style={{ gridColumn: '1 / -1' }}>
                          Location: <strong>{task.location}</strong>
                        </span>
                      </div>

                      <div>
                        <span className={getPriorityClass(task.priority)}>
                          {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                          {task.priority} Priority
                        </span>
                      </div>

                      <div className="assigned-mobile-card__footer">
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <Link
                            to={`/technician/tasks/${task.id}`}
                            className="btn-table-view"
                          >
                            <Eye size={14} />
                            <span>View</span>
                          </Link>

                          {task.status === 'Pending' && (
                            <button
                              type="button"
                              className="btn-start-task"
                              onClick={() => handleStatusChange(task.id, 'In Progress')}
                            >
                              <PlayCircle size={14} />
                              <span>Start Task</span>
                            </button>
                          )}
                        </div>

                        <select
                          className="status-update-select"
                          value={task.status}
                          onChange={(e) => handleStatusChange(task.id, e.target.value)}
                          aria-label={`Update status for ${task.id}`}
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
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
          Task Details & Demo Status Update Modal
          ==================================================================== */}
      {selectedTask && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedTask(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="assignedTaskModalTitle"
        >
          <div className="feedback-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="assignedTaskModalTitle">Task Details • {selectedTask.id}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  Assigned on {selectedTask.displayDate}
                </span>
              </div>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setSelectedTask(null)}
                aria-label="Close task details"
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
                  <span className={getStatusBadgeClass(selectedTask.status)}>
                    {selectedTask.status}
                  </span>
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
                  <label>Reported By</label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <User size={13} />
                    {selectedTask.reporterName}
                  </span>
                </div>
                <div className="user-detail-tile">
                  <label>Reporter Contact</label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={13} />
                    {selectedTask.reporterPhone}
                  </span>
                </div>
              </div>

              <div className="feedback-quote-box">
                <span className="feedback-quote-label">Task Description</span>
                <p className="feedback-quote-text">{selectedTask.description}</p>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                {selectedTask.status === 'Pending' && (
                  <button
                    type="button"
                    className="btn-start-task"
                    style={{ padding: '0.52rem 0.95rem', fontSize: '0.84rem' }}
                    onClick={() => handleStatusChange(selectedTask.id, 'In Progress')}
                  >
                    <PlayCircle size={15} />
                    <span>Start Task</span>
                  </button>
                )}

                <select
                  className="status-update-select"
                  style={{ padding: '0.5rem 0.8rem', fontSize: '0.84rem' }}
                  value={selectedTask.status}
                  onChange={(e) => handleStatusChange(selectedTask.id, e.target.value)}
                  aria-label="Update task status"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AssignedTasks

import { logoutUser } from '../services/authService'
import { useMemo, useRef, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  HardHat,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PlayCircle,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react'
import { getMyTasks, updateTaskStatus } from '../services/taskService'
import './TechnicianDashboard.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Mock Technician Profile & Assigned Tasks Data
// ============================================================================

const INITIAL_TECH_TASKS = [
  {
    id: 'CMP-1052',
    title: 'Main Distribution Panel Tripping in Science Lab',
    category: 'Electrical',
    location: 'Science Complex Block C, Basement Panel 2',
    reporterName: 'Jordan Lee',
    reporterPhone: '+1 (555) 401-2219',
    priority: 'Urgent',
    status: 'Pending',
    assignedDate: '2026-12-01',
    displayTime: 'Today, 09:15 AM',
    isToday: true,
    dueBy: 'Today, 01:00 PM',
    description:
      'Circuit breaker #4 trips immediately whenever fume hoods and lab benches operate simultaneously. Suspect faulty load relay or breaker module.',
  },
  {
    id: 'CMP-1048',
    title: 'Faulty AC Cooling Compressor in Computer Lab 3',
    category: 'HVAC & Cooling',
    location: 'Academic Complex, Room 302',
    reporterName: 'Alex Morgan',
    reporterPhone: '+1 (555) 401-8842',
    priority: 'High',
    status: 'In Progress',
    assignedDate: '2026-12-01',
    displayTime: 'Today, 08:30 AM',
    isToday: true,
    dueBy: 'Today, 04:30 PM',
    description:
      'Ambient room temperature rose to 29°C during morning lab session. Thermostat responds, but outdoor condenser fan stalls after 5 minutes.',
  },
  {
    id: 'CMP-1046',
    title: 'Emergency Exit Corridor Signage Unlit',
    category: 'Electrical',
    location: 'Hostel Block A, 2nd Floor North Corridor',
    reporterName: 'Sophia Patel',
    reporterPhone: '+1 (555) 392-1180',
    priority: 'High',
    status: 'Pending',
    assignedDate: '2026-12-01',
    displayTime: 'Today, 10:40 AM',
    isToday: true,
    dueBy: 'Today, 06:00 PM',
    description:
      'Two illuminated emergency exit signs near the stairwell have lost power and backup battery indicator LED is blinking amber.',
  },
  {
    id: 'CMP-1043',
    title: 'Projector Ceiling Power Outlet Loose',
    category: 'Electrical',
    location: 'Lecture Hall B, Auditorium Ceiling Mount',
    reporterName: 'Dr. Liam Chen',
    reporterPhone: '+1 (555) 881-0432',
    priority: 'Medium',
    status: 'In Progress',
    assignedDate: '2026-11-30',
    displayTime: 'Nov 30, 02:20 PM',
    isToday: false,
    dueBy: 'Tomorrow, 11:00 AM',
    description:
      'Ceiling receptacle disconnects power intermittently when motorized projector screen descends.',
  },
  {
    id: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    category: 'Electrical',
    location: 'Central Library, 1st Floor Study Wing',
    reporterName: 'Chloe Bennett',
    reporterPhone: '+1 (555) 774-5509',
    priority: 'Low',
    status: 'Completed',
    assignedDate: '2026-11-28',
    displayTime: 'Nov 28, 11:10 AM',
    isToday: false,
    dueBy: 'Completed',
    description:
      'Replaced three aging LED drivers and secured ceiling ballast housing without interrupting quiet study hours.',
  },
  {
    id: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    category: 'Electrical',
    location: 'Chemistry Block, Lab 202',
    reporterName: 'Priya Patel',
    reporterPhone: '+1 (555) 619-9043',
    priority: 'High',
    status: 'Completed',
    assignedDate: '2026-11-26',
    displayTime: 'Nov 26, 03:45 PM',
    isToday: false,
    dueBy: 'Completed',
    description:
      'Isolated short-circuited GFCI outlet, replaced burnt terminal block, and verified ground continuity.',
  },
  {
    id: 'CMP-1025',
    title: 'Backup Generator Transfer Switch Routine Test',
    category: 'Power Systems',
    location: 'Utility Plant Annex, Generator Bay 1',
    reporterName: 'Facility Operations',
    reporterPhone: 'Ext. 4100',
    priority: 'Medium',
    status: 'Completed',
    assignedDate: '2026-11-23',
    displayTime: 'Nov 23, 09:00 AM',
    isToday: false,
    dueBy: 'Completed',
    description:
      'Conducted monthly load-transfer test; automatic switchover completed in 4.2 seconds.',
  },
]

const INITIAL_ACTIVITY_TIMELINE = [
  {
    id: 'act-1',
    type: 'assigned',
    title: 'Urgent Task Dispatched: CMP-1052',
    desc: 'Main Distribution Panel Tripping assigned by Admin Eleanor Vance.',
    time: 'Today, 09:15 AM',
  },
  {
    id: 'act-2',
    type: 'progress',
    title: 'Started Inspection on CMP-1048',
    desc: 'Checked HVAC condenser relay in Computer Lab 3; replacement capacitor requested.',
    time: 'Today, 08:45 AM',
  },
  {
    id: 'act-3',
    type: 'completed',
    title: 'Task Completed: CMP-1039',
    desc: 'Central Library LED tubes replaced and verified; user rated 5/5 stars.',
    time: 'Nov 28, 01:30 PM',
  },
  {
    id: 'act-4',
    type: 'completed',
    title: 'Safety Repair Closed: CMP-1032',
    desc: 'Chemistry Lab 202 GFCI outlet replaced and passed thermal load check.',
    time: 'Nov 26, 05:10 PM',
  },
]

function TechnicianDashboard() {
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
  const userStaffId = user?.staffId || user?.studentStaffId || ''
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [availability, setAvailability] = useState('Available') // 'Available' | 'Busy' | 'Unavailable'
  const [toastMessage, setToastMessage] = useState(null)

  const [tasks, setTasks] = useState(INITIAL_TECH_TASKS)
  const [activities, setActivities] = useState(INITIAL_ACTIVITY_TIMELINE)
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTask, setSelectedTask] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  const assignedSectionRef = useRef(null)
  const activitySectionRef = useRef(null)

  // Fetch technician tasks
  useEffect(() => {
    const fetchTasks = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await getMyTasks()
        const tasksList = Array.isArray(response?.tasks) ? response.tasks : []
        
        // Map backend task data to UI format
        const mappedTasks = tasksList.map(task => ({
          id: task._id || task.id || `CMP-${Math.random().toString(36).substr(2, 4)}`,
          title: task.title || 'Untitled Task',
          category: task.category || 'General',
          location: task.location || 'Unknown Location',
          reporterName: task.createdBy?.fullName || 'Unknown Reporter',
          reporterPhone: task.createdBy?.phone || 'Not provided',
          priority: task.priority ? task.priority.charAt(0).toUpperCase() + task.priority.slice(1) : 'Medium',
          status: task.status ? task.status.charAt(0).toUpperCase() + task.status.slice(1).replace('-', ' ') : 'Pending',
          assignedDate: task.createdAt ? new Date(task.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          displayTime: task.createdAt ? new Date(task.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Unknown',
          isToday: task.createdAt ? new Date(task.createdAt).toDateString() === new Date().toDateString() : false,
          dueBy: 'Today, 04:30 PM', // Default - would need backend due date field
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

  // Computed KPI Counters
  const metrics = useMemo(() => {
    const totalAssigned = tasks.length
    const pendingCount = tasks.filter((t) => t.status.toLowerCase() === 'pending' || t.status === 'Pending').length
    const inProgressCount = tasks.filter((t) => 
      t.status.toLowerCase().includes('progress') || 
      t.status === 'In Progress' || 
      t.status.toLowerCase() === 'in-progress' ||
      t.status.toLowerCase() === 'assigned'
    ).length
    const completedCount = tasks.filter((t) => t.status.toLowerCase() === 'resolved' || t.status === 'Completed' || t.status === 'Resolved').length
    const todaysTasks = tasks.filter((t) => t.isToday)

    return {
      totalAssigned,
      pendingCount,
      inProgressCount,
      completedCount,
      todaysCount: todaysTasks.length,
      todaysTasks,
    }
  }, [tasks])

  // Filtered Assigned Tasks Table
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tasks.filter((task) => {
      // Map backend statuses to UI statuses for filtering
      const taskStatus = task.status.toLowerCase()
      let matchesStatus = true
      if (statusFilter !== 'All') {
        const filterStatus = statusFilter.toLowerCase()
        if (filterStatus === 'pending') matchesStatus = taskStatus === 'pending'
        else if (filterStatus === 'in progress') matchesStatus = taskStatus.includes('progress') || taskStatus === 'in-progress' || taskStatus === 'assigned'
        else if (filterStatus === 'completed') matchesStatus = taskStatus === 'resolved' || taskStatus === 'completed'
        else matchesStatus = taskStatus === filterStatus
      }
      
      const matchesQuery =
        !q ||
        task.id.toLowerCase().includes(q) ||
        task.title.toLowerCase().includes(q) ||
        task.location.toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [tasks, statusFilter, searchQuery])

  // Demo Availability Toggle
  const handleToggleAvailability = () => {
    const nextMap = {
      Available: 'Busy',
      Busy: 'Unavailable',
      Unavailable: 'Available',
    }
    const nextStatus = nextMap[availability]
    setAvailability(nextStatus)
    showToast(
      'success',
      `Technician availability updated to "${nextStatus}" (demo mode).`
    )
  }

  // Update task status using real API
  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      // Map UI status to backend status
      const backendStatusMap = {
        'Pending': 'pending',
        'In Progress': 'in-progress',
        'Completed': 'resolved',
        'Assigned': 'assigned'
      }
      
      const backendStatus = backendStatusMap[newStatus] || newStatus.toLowerCase()
      
      // Check allowed transitions based on backend rules
      const currentTask = tasks.find(t => t.id === taskId)
      if (!currentTask) return
      
      const currentStatus = currentTask.status.toLowerCase()
      
      // Check if transition is allowed (from API docs: assigned -> in-progress, in-progress -> resolved, in-progress -> assigned)
      const allowedTransitions = {
        'assigned': ['in-progress'],
        'in-progress': ['resolved', 'assigned'],
        'pending': ['in-progress'] // Assuming pending can go to in-progress
      }
      
      const currentBackendStatus = currentStatus.replace(' ', '-')
      const allowedNextStatuses = allowedTransitions[currentBackendStatus] || []
      
      if (!allowedNextStatuses.includes(backendStatus) && backendStatus !== currentBackendStatus) {
        showToast('error', `Status transition from ${currentTask.status} to ${newStatus} is not allowed.`)
        return
      }
      
      // Update via API
      await updateTaskStatus(taskId, backendStatus)
      
      // Update local state
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
      )
      if (selectedTask && selectedTask.id === taskId) {
        setSelectedTask((prev) => ({ ...prev, status: newStatus }))
      }

      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: newStatus === 'Completed' ? 'completed' : 'progress',
          title: `Status Updated (${taskId}) → ${newStatus}`,
          desc: `${displayName} updated task ${taskId} to ${newStatus}.`,
          time: 'Just now',
        },
        ...prev,
      ])

      showToast('success', `Task ${taskId} marked as ${newStatus}.`)
    } catch (err) {
      showToast('error', err.message || `Failed to update task status.`)
    }
  }

  // Sidebar interactions
  const handleSidebarAction = (navKey) => {
    setActiveNav(navKey)
    setSidebarOpen(false)

    if (navKey === 'Assigned Tasks') {
      setStatusFilter('All')
      assignedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (navKey === 'Completed Tasks') {
      setStatusFilter('Completed')
      assignedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (navKey === 'Task Details') {
      setSelectedTask(tasks[0])
    } else if (navKey === 'Task History') {
      activitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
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
    <div className="tech-layout">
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
            className={`sidebar-nav__item ${
              activeNav === 'Dashboard' ? 'sidebar-nav__item--active' : ''
            }`}
            onClick={() => handleSidebarAction('Dashboard')}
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
            <span className="sidebar-badge" style={{ background: '#2563eb' }}>
              {metrics.pendingCount + metrics.inProgressCount}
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
          Main Technician Workspace
          ==================================================================== */}
      <div className="tech-main">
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
                <span>Welcome back, {displayName}</span>
                <span className="tech-portal-badge">{userStaffId || 'Technician'}</span>
              </h1>
              <p>
                {user?.department || 'Technician'}
              </p>
            </div>
          </div>

          <div className="tech-header-controls">
            {/* Availability Status Demo Toggle */}
            <button
              type="button"
              className={`availability-toggle-pill ${availabilityClass}`}
              onClick={handleToggleAvailability}
              title="Click to cycle availability status (Available / Busy / Unavailable)"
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
                  `You have ${metrics.todaysCount} tasks scheduled for today (${metrics.pendingCount} pending pickup).`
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
                    to="/technician/tasks"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <ClipboardList size={15} />
                    <span>Assigned Tasks</span>
                  </Link>
                  <button
                    type="button"
                    className="profile-dropdown__item"
                    onClick={() => {
                      handleToggleAvailability()
                      setProfileDropdownOpen(false)
                    }}
                  >
                    <HardHat size={15} />
                    <span>Toggle Availability ({availability})</span>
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
        </header>

        <main className="tech-content">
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
              1. Technician Welcome Banner & Quick Controls
              ================================================================ */}
          <section className="tech-welcome-banner" aria-label="Technician shift overview">
            <div className="tech-welcome-left">
              <h2>Good Day, {firstName}! Ready for Campus Dispatch.</h2>
              <p>
                You currently have <strong>{metrics.todaysCount} tasks</strong> scheduled for
                today, including{' '}
                <strong>
                  {tasks.filter((t) => t.priority === 'Urgent' && t.status !== 'Completed').length}{' '}
                  urgent repair
                </strong>{' '}
                requiring immediate attention.
              </p>
            </div>

            <div className="tech-welcome-actions">
              <button
                type="button"
                className="btn-banner-light"
                onClick={handleToggleAvailability}
              >
                <span className={`availability-dot ${availabilityDotClass}`} />
                <span>Availability: {availability}</span>
              </button>

              <Link
                to="/technician/tasks"
                className="btn-banner-solid"
              >
                <span>Go to Assigned Tasks</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </section>

          {/* ================================================================
              2. KPI Summary Cards
              ================================================================ */}
          <section className="tech-metrics-grid" aria-label="Task summary metrics">
            {/* Total Assigned Tasks */}
            <div className="tech-metric-card">
              <div className="tech-metric-top">
                <div>
                  <span className="tech-metric-label">Total Assigned</span>
                  <div className="tech-metric-value">{metrics.totalAssigned}</div>
                </div>
                <div className="tech-metric-icon metric-icon--blue">
                  <ClipboardList size={20} />
                </div>
              </div>
              <div className="tech-metric-sub">All active & recent work orders</div>
            </div>

            {/* Pending Tasks */}
            <div className="tech-metric-card">
              <div className="tech-metric-top">
                <div>
                  <span className="tech-metric-label">Pending Tasks</span>
                  <div className="tech-metric-value" style={{ color: '#d97706' }}>
                    {metrics.pendingCount}
                  </div>
                </div>
                <div className="tech-metric-icon metric-icon--amber">
                  <Clock size={20} />
                </div>
              </div>
              <div className="tech-metric-sub">Awaiting initial inspection</div>
            </div>

            {/* In Progress Tasks */}
            <div className="tech-metric-card">
              <div className="tech-metric-top">
                <div>
                  <span className="tech-metric-label">In Progress</span>
                  <div className="tech-metric-value" style={{ color: '#2563eb' }}>
                    {metrics.inProgressCount}
                  </div>
                </div>
                <div className="tech-metric-icon metric-icon--indigo">
                  <Wrench size={20} />
                </div>
              </div>
              <div className="tech-metric-sub">Active repairs underway</div>
            </div>

            {/* Completed Tasks */}
            <div className="tech-metric-card">
              <div className="tech-metric-top">
                <div>
                  <span className="tech-metric-label">Completed Tasks</span>
                  <div className="tech-metric-value" style={{ color: '#059669' }}>
                    {metrics.completedCount}
                  </div>
                </div>
                <div className="tech-metric-icon metric-icon--emerald">
                  <CheckCircle2 size={20} />
                </div>
              </div>
              <div className="tech-metric-sub">Verified closed work orders</div>
            </div>

            {/* Today's Tasks */}
            <div className="tech-metric-card">
              <div className="tech-metric-top">
                <div>
                  <span className="tech-metric-label">Today’s Tasks</span>
                  <div className="tech-metric-value" style={{ color: '#7c3aed' }}>
                    {metrics.todaysCount}
                  </div>
                </div>
                <div
                  className="tech-metric-icon"
                  style={{ background: '#f5f3ff', color: '#7c3aed' }}
                >
                  <CalendarClock size={20} />
                </div>
              </div>
              <div className="tech-metric-sub">Scheduled for today’s shift</div>
            </div>
          </section>

          {/* ================================================================
              3. Today's Tasks Queue + Recent Activity Timeline
              ================================================================ */}
          <section className="tech-two-col-grid" aria-label="Today's queue and activity timeline">
            {/* Today's Tasks */}
            <div className="tech-panel-card">
              <div className="tech-panel-header">
                <h2 className="tech-panel-title">
                  <CalendarClock size={18} style={{ color: '#2563eb' }} />
                  <span>Today’s Priority Queue</span>
                </h2>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)' }}>
                  {metrics.todaysTasks.length} Tasks Due Today
                </span>
              </div>

              <div className="tech-panel-body">
                <div className="todays-tasks-list">
                  {metrics.todaysTasks.map((task) => (
                    <div key={task.id} className="today-task-card">
                      <div className="today-task-left">
                        <div className="today-task-top-row">
                          <span className="task-id-chip">{task.id}</span>
                          <span className={getPriorityClass(task.priority)}>
                            {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                            {task.priority}
                          </span>
                          <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
                        </div>
                        <span className="today-task-title">{task.title}</span>
                        <div className="today-task-meta">
                          <span>
                            <MapPin size={12} />
                            {task.location}
                          </span>
                          <span>
                            <Clock size={12} />
                            Due: {task.dueBy}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-table-view"
                        onClick={() => setSelectedTask(task)}
                        style={{ flexShrink: 0 }}
                      >
                        <Eye size={14} />
                        <span>View Task</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Recent Activity Timeline */}
            <div className="tech-panel-card" ref={activitySectionRef}>
              <div className="tech-panel-header">
                <h2 className="tech-panel-title">
                  <History size={18} style={{ color: '#059669' }} />
                  <span>Recent Activity Timeline</span>
                </h2>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--muted)' }}>
                  Shift Log
                </span>
              </div>

              <div className="tech-panel-body">
                <div className="admin-activity-list">
                  {activities.slice(0, 5).map((act) => {
                    const iconBg =
                      act.type === 'completed'
                        ? '#ecfdf5'
                        : act.type === 'progress'
                          ? '#eff6ff'
                          : '#fffbeb'
                    const iconColor =
                      act.type === 'completed'
                        ? '#059669'
                        : act.type === 'progress'
                          ? '#2563eb'
                          : '#d97706'

                    return (
                      <div key={act.id} className="admin-activity-item">
                        <div
                          className="activity-icon-bubble"
                          style={{ background: iconBg, color: iconColor }}
                        >
                          {act.type === 'completed' ? (
                            <CheckCircle2 size={16} />
                          ) : act.type === 'progress' ? (
                            <Wrench size={16} />
                          ) : (
                            <Bell size={16} />
                          )}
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
              </div>
            </div>
          </section>

          {/* ================================================================
              4. Recent Assigned Tasks Table
              ================================================================ */}
          <section
            className="admin-table-card"
            ref={assignedSectionRef}
            aria-label="Recent assigned tasks"
          >
            <div className="tech-panel-header">
              <h2 className="tech-panel-title">
                <ClipboardList size={18} style={{ color: '#2563eb' }} />
                <span>Recent Assigned Tasks</span>
              </h2>

              <div className="tech-filter-tabs" role="tablist" aria-label="Filter tasks by status">
                {['All', 'Pending', 'In Progress', 'Completed'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab}
                    className={`tech-filter-tab ${
                      statusFilter === tab ? 'tech-filter-tab--active' : ''
                    }`}
                    onClick={() => setStatusFilter(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="tech-tasks-toolbar">
              <div className="table-toolbar-left">
                <div className="admin-search-wrap">
                  <Search size={16} className="admin-search-icon" />
                  <input
                    type="text"
                    className="admin-search-input"
                    placeholder="Search assigned tasks by ID, title, or campus location..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <span style={{ fontSize: '0.82rem', color: 'var(--muted)', fontWeight: 600 }}>
                Showing {filteredTasks.length} of {tasks.length} tasks
              </span>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="feedback-empty-state">
                <h3>No Matching Tasks</h3>
                <p>No assigned work orders match your current filter or search query.</p>
                <button
                  type="button"
                  className="btn-tech-primary"
                  onClick={() => {
                    setStatusFilter('All')
                    setSearchQuery('')
                  }}
                >
                  Show All Assigned Tasks
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="admin-table-container tech-desktop-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Task ID</th>
                        <th>Complaint & Location</th>
                        <th>Category</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Assigned / Due</th>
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
                            <span className="table-complaint-loc">{task.location}</span>
                          </td>
                          <td>{task.category}</td>
                          <td>
                            <span className={getPriorityClass(task.priority)}>
                              {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                              {task.priority}
                            </span>
                          </td>
                          <td>
                            <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
                          </td>
                          <td>
                            <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600 }}>
                              {task.displayTime}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>
                              {task.dueBy}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn-table-assign"
                              onClick={() => setSelectedTask(task)}
                            >
                              <Eye size={14} />
                              <span>View Task</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="tech-mobile-list">
                  {filteredTasks.map((task) => (
                    <div key={task.id} className="tech-mobile-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="task-id-chip">{task.id}</span>
                        <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
                      </div>
                      <strong style={{ color: 'var(--navy)', fontSize: '0.94rem' }}>
                        {task.title}
                      </strong>
                      <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                        {task.location}
                      </span>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className={getPriorityClass(task.priority)}>{task.priority}</span>
                        <button
                          type="button"
                          className="btn-table-assign"
                          onClick={() => setSelectedTask(task)}
                        >
                          <Eye size={14} />
                          <span>View Task</span>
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
          View Task Details Modal (Demo Preview & Status Quick-Actions)
          ==================================================================== */}
      {selectedTask && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedTask(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="techTaskModalTitle"
        >
          <div className="feedback-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="techTaskModalTitle">
                  Task Details • {selectedTask.id}
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  Assigned {selectedTask.displayTime}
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
                  <label>Campus Location</label>
                  <span>{selectedTask.location}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Category</label>
                  <span>{selectedTask.category}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Reporter</label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <User size={13} />
                    {selectedTask.reporterName}
                  </span>
                </div>
                <div className="user-detail-tile">
                  <label>Contact / Target Due</label>
                  <span>
                    {selectedTask.reporterPhone} • {selectedTask.dueBy}
                  </span>
                </div>
              </div>

              <div className="feedback-quote-box">
                <span className="feedback-quote-label">Issue Description</span>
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

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Link
                  to={`/technician/tasks/${selectedTask.id}`}
                  className="btn-table-view"
                  style={{ padding: '0.52rem 0.85rem' }}
                >
                  <FileText size={14} />
                  <span>Full Task Details</span>
                </Link>

                {selectedTask.status === 'Pending' && (
                  <button
                    type="button"
                    className="btn-tech-primary"
                    onClick={() => handleUpdateTaskStatus(selectedTask.id, 'In Progress')}
                  >
                    <PlayCircle size={15} />
                    <span>Start Task</span>
                  </button>
                )}

                {selectedTask.status !== 'Completed' && (
                  <button
                    type="button"
                    className="btn-tech-primary"
                    style={{ background: '#059669' }}
                    onClick={() => handleUpdateTaskStatus(selectedTask.id, 'Completed')}
                  >
                    <CheckCircle2 size={15} />
                    <span>Mark Completed</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TechnicianDashboard

import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  AlertCircle,
  Award,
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
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  Star,
  StickyNote,
  Wrench,
  X,
  Loader2,
} from 'lucide-react'
import { getMyTasks } from '../services/taskService'
import './CompletedTasks.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Mock Completed Maintenance Tasks Data (Frontend State Only)
// ============================================================================

const INITIAL_COMPLETED_TASKS = [
  {
    id: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    department: 'Electrical',
    location: 'Central Library, 1st Floor Study Wing',
    completionDate: '2026-11-28',
    displayCompletionDate: 'Nov 28, 2026',
    priority: 'Low',
    turnaroundHours: 2.3,
    rating: 5,
    hasFullRoute: true,
    resolutionSummary:
      'Replaced three aging T8 LED drivers and secured overhead aluminum troffer clips.',
    resolutionNotes:
      'Isolated Bay C lighting branch circuit, swapped out 3 defective 18W drivers, and inspected terminal wiring blocks for loose crimps.',
    technicianRemarks:
      'Verified steady flicker-free illumination for 20 minutes without disturbing students studying for exams.',
  },
  {
    id: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    department: 'Electrical',
    location: 'Chemistry Block, Organic Lab 202',
    completionDate: '2026-11-26',
    displayCompletionDate: 'Nov 26, 2026',
    priority: 'High',
    turnaroundHours: 1.5,
    rating: 5,
    hasFullRoute: true,
    resolutionSummary:
      'Replaced scorched terminal block and installed hospital-grade 20A GFCI duplex outlet.',
    resolutionNotes:
      'Isolated sub-breaker #9, trimmed heat-damaged wire ends back to clean copper, mounted 20A GFCI outlet, and tested trip threshold at 5mA.',
    technicianRemarks:
      'Advised lab TA not to daisy-chain high-wattage heating mantles onto a single duplex receptacle.',
  },
  {
    id: 'CMP-1025',
    title: 'Backup Generator Transfer Switch Routine Test',
    department: 'Electrical',
    location: 'Utility Plant Annex, Generator Bay 1',
    completionDate: '2026-11-22',
    displayCompletionDate: 'Nov 22, 2026',
    priority: 'Medium',
    turnaroundHours: 1.2,
    rating: 5,
    hasFullRoute: true,
    resolutionSummary:
      'Completed scheduled monthly automatic transfer switch load verification test.',
    resolutionNotes:
      'Simulated grid loss on primary feeder; ATS transferred load to generator bus in 4.2 seconds with stable 480V phase balance.',
    technicianRemarks:
      'Battery bank float voltage (27.4V) and diesel coolant levels verified within specification.',
  },
  {
    id: 'CMP-1018',
    title: 'HVAC Air Handler Belt Replacement in Lecture Hall A',
    department: 'HVAC & Cooling',
    location: 'Main Academic Block, Mechanical Mezzanine',
    completionDate: '2026-11-18',
    displayCompletionDate: 'Nov 18, 2026',
    priority: 'High',
    turnaroundHours: 3.1,
    rating: 4,
    hasFullRoute: false,
    resolutionSummary:
      'Replaced frayed A-44 blower drive belt and realigned motor pulley tension.',
    resolutionNotes:
      'Locked out air handling unit AHU-2, removed worn V-belt showing sidewall cracking, installed matched twin-belt set, and laser-aligned sheaves.',
    technicianRemarks:
      'Audible squealing eliminated; airflow velocity at auditorium diffusers restored to nominal CFM.',
  },
  {
    id: 'CMP-1014',
    title: 'Projector Motorized Screen Power Relay Jammed',
    department: 'IT Support',
    location: 'Engineering Auditorium, Ceiling Recess',
    completionDate: '2026-11-14',
    displayCompletionDate: 'Nov 14, 2026',
    priority: 'Medium',
    turnaroundHours: 2.0,
    rating: 5,
    hasFullRoute: false,
    resolutionSummary:
      'Replaced stuck 24V wall-switch relay module and recalibrated lower screen stop limit.',
    resolutionNotes:
      'Used mobile scaffold to access ceiling junction box; swapped corroded relay contact board and adjusted down-limit micro-switch.',
    technicianRemarks:
      'Tested 5 full raise/lower cycles with AV support staff present.',
  },
  {
    id: 'CMP-1007',
    title: 'Parking Lot South Light Pole Photocell Failure',
    department: 'Electrical',
    location: 'South Campus Student Parking Zone B',
    completionDate: '2026-10-29',
    displayCompletionDate: 'Oct 29, 2026',
    priority: 'Medium',
    turnaroundHours: 2.8,
    rating: 4,
    hasFullRoute: false,
    resolutionSummary:
      'Installed new dusk-to-dawn twist-lock photocell sensor on lighting mast #7.',
    resolutionNotes:
      'Bucket-truck access to pole top housing; replaced moisture-damaged photocontrol relay and checked mast fuse holder.',
    technicianRemarks:
      'Verified automatic fixture ignition by covering photocell sensor; all 4 flood lamps operational.',
  },
  {
    id: 'CMP-1003',
    title: 'Chiller Pump Vibration & Relay Reset in Hostel B',
    department: 'HVAC & Cooling',
    location: 'Hostel Block B, Basement Chiller Room',
    completionDate: '2026-10-19',
    displayCompletionDate: 'Oct 19, 2026',
    priority: 'Urgent',
    turnaroundHours: 4.5,
    rating: 5,
    hasFullRoute: false,
    resolutionSummary:
      'Replaced worn flexible pump coupling insert and reset thermal overload contactor.',
    resolutionNotes:
      'Shutdown chilled-water loop circulation pump P-2, replaced deteriorated elastomer spider coupling, and tightened anchor bolts.',
    technicianRemarks:
      'Vibration amplitude dropped by 75%; advised periodic bearing lubrication next quarter.',
  },
]

const DEPARTMENT_OPTIONS = ['All', 'Electrical', 'HVAC & Cooling', 'IT Support']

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
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')
  const [sortOrder, setSortOrder] = useState('newest') // 'newest' | 'oldest'
  const [selectedTask, setSelectedTask] = useState(null)

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Completion Statistics
  const stats = useMemo(() => {
    const totalCompleted = completedTasks.length
    const thisMonthCount = completedTasks.filter((t) =>
      t.completionDate.startsWith('2026-11')
    ).length
    const avgHours =
      totalCompleted > 0
        ? (
            completedTasks.reduce((sum, t) => sum + t.turnaroundHours, 0) / totalCompleted
          ).toFixed(1)
        : '0.0'
    const avgRating =
      totalCompleted > 0
        ? (completedTasks.reduce((sum, t) => sum + t.rating, 0) / totalCompleted).toFixed(1)
        : '0.0'

    return { totalCompleted, thisMonthCount, avgHours, avgRating }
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
          matchesDate = task.completionDate >= '2026-11-22'
        } else if (dateFilter === '30d') {
          matchesDate = task.completionDate >= '2026-10-29'
        } else if (dateFilter === 'nov') {
          matchesDate = task.completionDate.startsWith('2026-11')
        } else if (dateFilter === 'oct') {
          matchesDate = task.completionDate.startsWith('2026-10')
        }

        return matchesQuery && matchesDept && matchesDate
      })
      .sort((a, b) => {
        if (sortOrder === 'oldest') {
          return a.completionDate.localeCompare(b.completionDate)
        }
        return b.completionDate.localeCompare(a.completionDate)
      })
  }, [completedTasks, searchQuery, departmentFilter, dateFilter, sortOrder])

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
            to="/technician/tasks/CMP-1039"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>Task Details</span>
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
                Review resolved maintenance tickets, resolution summaries, and supervisor remarks.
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
                  `Your average feedback score across completed repairs is ${stats.avgRating}/5.0.`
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
              <div className="completed-stat-foot">November 2026 sprint output</div>
            </div>

            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">Avg Turnaround</span>
                  <div className="completed-stat-val" style={{ color: '#7c3aed' }}>
                    {stats.avgHours}h
                  </div>
                </div>
                <div className="completed-stat-icon metric-icon--indigo">
                  <Clock size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">From task start to verification</div>
            </div>

            <div className="completed-stat-card">
              <div className="completed-stat-top">
                <div>
                  <span className="completed-stat-label">User Rating</span>
                  <div className="completed-stat-val" style={{ color: '#d97706' }}>
                    {stats.avgRating} / 5
                  </div>
                </div>
                <div className="completed-stat-icon metric-icon--amber">
                  <Award size={21} />
                </div>
              </div>
              <div className="completed-stat-foot">Campus satisfaction average</div>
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
                {DEPARTMENT_OPTIONS.map((dept) => (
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
                <option value="nov">November 2026</option>
                <option value="oct">October 2026</option>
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
            {filteredTasks.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <ClipboardCheck size={26} />
                </div>
                <h3>No Completed Tasks Match</h3>
                <p>
                  No resolved work orders matched your current search or department/date filters.
                  Reset filters to view your full completion log.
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
                        <th>Resolution Summary</th>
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
                            <span style={{ display: 'block', fontSize: '0.73rem', color: 'var(--muted)' }}>
                              {task.turnaroundHours}h turnaround
                            </span>
                          </td>

                          <td>
                            <p className="resolution-summary-snippet" title={task.resolutionSummary}>
                              {task.resolutionSummary}
                            </p>
                            <span className="remarks-pill-badge">
                              <StickyNote size={11} />
                              Notes & Remarks Included
                            </span>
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

                      <p className="resolution-summary-snippet">{task.resolutionSummary}</p>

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
          Completed Task Details, Resolution Notes & Remarks Modal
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
                  Closed on {selectedTask.displayCompletionDate} • {selectedTask.turnaroundHours}h
                  turnaround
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
                  <label>User Rating</label>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    {selectedTask.rating}.0 / 5.0
                  </span>
                </div>
              </div>

              <div className="resolution-notes-card">
                <span className="resolution-notes-label">Resolution Summary & Notes</span>
                <p className="resolution-notes-body" style={{ fontWeight: 600 }}>
                  {selectedTask.resolutionSummary}
                </p>
                <p className="resolution-notes-body">{selectedTask.resolutionNotes}</p>
              </div>

              <div className="feedback-quote-box">
                <span className="feedback-quote-label">Technician Completion Remarks</span>
                <p className="feedback-quote-text">{selectedTask.technicianRemarks}</p>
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

              {selectedTask.hasFullRoute && (
                <Link
                  to={`/technician/tasks/${selectedTask.id}`}
                  className="btn-tech-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={14} />
                  <span>Open Full Task Page</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CompletedTasks

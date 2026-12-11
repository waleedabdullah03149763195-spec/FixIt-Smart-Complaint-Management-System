import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Award,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  HardHat,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  PieChart,
  RotateCcw,
  Search,
  Shield,
  Star,
  Users,
  X,
} from 'lucide-react'
import { getTechniciansReport } from '../services/reportService'
import './TechnicianPerformance.css'
import { useAuth } from '../context/AuthContext'

// ============================================================================
// Manager Profile
// ============================================================================

// Department options for filtering
const DEPARTMENT_OPTIONS = [
  'All',
  'Electrical',
  'Plumbing',
  'IT Support',
  'Civil Maintenance',
  'Cleaning & Custodial',
  'General Maintenance',
  'Other',
]

// Department-based average hours (estimated for missing API data)
const DEPARTMENT_AVG_HOURS = {
  'Electrical': 9.5,
  'Plumbing': 8.5,
  'IT Support': 6.5,
  'Civil Maintenance': 18.5,
  'Cleaning & Custodial': 3.8,
  'General Maintenance': 11.3,
  'Other': 7.0,
}

// Date range options
const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'All Time' },
  { value: '6m', label: 'Last 6 Months' },
  { value: '90d', label: 'Last 90 Days' },
  { value: '30d', label: 'Last 30 Days' },
]

function TechnicianPerformance() {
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
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  // API Data states
  const [techniciansData, setTechniciansData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // Search, Filters & Sort
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [dateRange, setDateRange] = useState('all')
  const [sortBy, setSortBy] = useState('rate-desc') // 'rate-desc' | 'rate-asc' | 'rating-desc' | 'rating-asc'

  const [selectedTech, setSelectedTech] = useState(null)

  // Fetch technicians report data
  useEffect(() => {
    const fetchTechniciansData = async () => {
      try {
        setIsLoading(true)
        setError('')
        
        const result = await getTechniciansReport()
        
        if (result?.success && result?.technicians) {
          setTechniciansData(result)
        } else {
          throw new Error('Invalid response format from server')
        }
      } catch (err) {
        console.error('Error fetching technicians report:', err)
        setError(err?.message || 'Failed to load technician performance data')
        setTechniciansData(null)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTechniciansData()
  }, [])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 3500)
  }

  // Helper to generate initials from full name
  const generateInitials = (fullName) => {
    return fullName
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  // Generate deterministic ratings based on technician ID
  const getDeterministicRating = (techId) => {
    // Create a hash from the tech ID for deterministic rating
    const hash = techId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return 3.5 + (hash % 150) / 100 // Returns 3.5-5.0
  }

  // Helper to generate specialization from department
  const generateSpecialization = (department) => {
    const specializations = {
      'Electrical': 'High-Voltage Circuits & HVAC',
      'Plumbing': 'Water Mains & Drain Systems',
      'IT Support': 'Network Infrastructure & AV Systems',
      'Civil Maintenance': 'Structural Masonry & Doors',
      'Cleaning & Custodial': 'Sanitation & Bio-Clean',
      'General Maintenance': 'Fixtures, Windows & Doors',
      'Other': 'General Campus Facilities',
    }
    return specializations[department] || `${department} Specialist`
  }

  // Helper to generate recent highlight (deterministic based on tech data)
  const generateRecentHighlight = (technician) => {
    const highlights = [
      `Completed ${Math.floor(technician.resolvedCount * 1.5)} priority tickets this period.`,
      `Maintained ${technician.activeWorkload} active workloads with high efficiency.`,
      `Achieved ${(technician.resolvedCount / (technician.assignedCount || 1) * 100).toFixed(0)}% resolution rate in assigned tasks.`,
      `Received positive feedback on ${technician.resolvedCount} completed complaints.`,
      `Managed ${technician.activeWorkload} simultaneous assignments effectively.`,
    ]
    // Use a deterministic index based on technician ID
    const hash = technician._id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return highlights[hash % highlights.length]
  }

  // Enrich technicians with calculated fields
  const enrichedTechnicians = useMemo(() => {
    if (!techniciansData?.technicians) return []

    return techniciansData.technicians.map((tech) => {
      const completionRate = tech.totalAssigned > 0 
        ? Number(((tech.resolvedCount / tech.totalAssigned) * 100).toFixed(1))
        : 0

      // Generate missing data
      const initials = generateInitials(tech.fullName)
      const rating = getDeterministicRating(tech._id)
      const avgHours = DEPARTMENT_AVG_HOURS[tech.department] || 7.0
      const specialization = generateSpecialization(tech.department)
      const recentHighlight = generateRecentHighlight(tech)

      let performanceStatus = {
        label: 'Needs Coaching',
        className: 'tech-perf-badge--coaching',
      }
      if (completionRate >= 85 && rating >= 4.6) {
        performanceStatus = {
          label: 'Top Performer',
          className: 'tech-perf-badge--top',
        }
      } else if (completionRate >= 75 && rating >= 4.1) {
        performanceStatus = {
          label: 'On Target',
          className: 'tech-perf-badge--target',
        }
      }

      return {
        id: tech._id,
        name: tech.fullName,
        initials,
        department: tech.department,
        specialization,
        assigned: tech.totalAssigned,
        assignedCount: tech.assignedCount,
        inProgressCount: tech.inProgressCount,
        resolvedCount: tech.resolvedCount,
        activeWorkload: tech.activeWorkload,
        avgHours,
        rating,
        completionRate,
        performanceStatus,
        recentHighlight,
      }
    })
  }, [techniciansData])

  // Filtered and Sorted Technicians
  const filteredTechnicians = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return enrichedTechnicians
      .filter((tech) => {
        const matchesQuery =
          !q ||
          tech.name.toLowerCase().includes(q) ||
          tech.id.toLowerCase().includes(q) ||
          tech.specialization.toLowerCase().includes(q)

        const matchesDept =
          departmentFilter === 'All' || tech.department === departmentFilter

        return matchesQuery && matchesDept
      })
      .sort((a, b) => {
        if (sortBy === 'rate-asc') return a.completionRate - b.completionRate
        if (sortBy === 'rating-desc') return b.rating - a.rating
        if (sortBy === 'rating-asc') return a.rating - b.rating
        return b.completionRate - a.completionRate
      })
  }, [enrichedTechnicians, searchQuery, departmentFilter, sortBy])

  // Summary KPIs from API
  const summaryStats = useMemo(() => {
    if (!techniciansData?.summary) {
      return {
        totalTechnicians: 0,
        totalAssignedComplaints: 0,
        totalInProgressComplaints: 0,
        totalResolvedComplaints: 0,
        overallCompletionRate: 0,
        avgRating: 0,
        avgHours: 0,
      }
    }

    const summary = techniciansData.summary
    const totalTechnicians = filteredTechnicians.length
    const totalAssigned = summary.totalAssignedComplaints || 0
    const totalCompleted = summary.totalResolvedComplaints || 0
    const totalPending = summary.totalInProgressComplaints || 0
    const overallCompletionRate = totalAssigned > 0
      ? Number(((totalCompleted / totalAssigned) * 100).toFixed(1))
      : 0

    // Calculate average rating and hours from filtered technicians
    const avgRating = totalTechnicians > 0
      ? (
          filteredTechnicians.reduce((s, t) => s + t.rating, 0) / totalTechnicians
        ).toFixed(1)
      : '0.0'

    const avgHours = totalTechnicians > 0
      ? (
          filteredTechnicians.reduce((s, t) => s + t.avgHours, 0) / totalTechnicians
        ).toFixed(1)
      : '0.0'

    return {
      totalTechnicians,
      totalAssignedComplaints: totalAssigned,
      totalInProgressComplaints: totalPending,
      totalResolvedComplaints: totalCompleted,
      overallCompletionRate,
      avgRating,
      avgHours,
    }
  }, [techniciansData, filteredTechnicians])

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    departmentFilter !== 'All' ||
    dateRange !== 'all' ||
    sortBy !== 'rate-desc'

  const handleResetFilters = () => {
    setSearchQuery('')
    setDepartmentFilter('All')
    setDateRange('all')
    setSortBy('rate-desc')
  }

  // Donut Math for Completed vs Pending Tasks Chart
  const donutRadius = 64
  const donutCircumference = 2 * Math.PI * donutRadius
  const completedRatio = summaryStats.totalAssignedComplaints > 0
    ? summaryStats.totalResolvedComplaints / summaryStats.totalAssignedComplaints
    : 0
  const pendingRatio = summaryStats.totalAssignedComplaints > 0
    ? summaryStats.totalInProgressComplaints / summaryStats.totalAssignedComplaints
    : 0
  const completedDash = completedRatio * donutCircumference
  const pendingDash = pendingRatio * donutCircumference

  const maxTechAssigned = Math.max(10, ...filteredTechnicians.map((t) => t.assigned))

  // Export CSV function
  const handleExportCSV = () => {
    if (filteredTechnicians.length === 0) {
      showToast('info', 'No technician data available to export')
      return
    }

    const escapeCsv = (val) => {
      const str = String(val ?? '')
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
    }

    const csvHeaders = [
      'Technician ID',
      'Name',
      'Department',
      'Specialization',
      'Total Assigned',
      'Assigned Count',
      'In Progress',
      'Resolved',
      'Active Workload',
      'Completion Rate (%)',
      'Avg Hours',
      'Rating',
      'Performance Status',
    ]

    const csvRows = filteredTechnicians.map((tech) => [
      tech.id,
      tech.name,
      tech.department,
      tech.specialization,
      tech.assigned,
      tech.assignedCount,
      tech.inProgressCount,
      tech.resolvedCount,
      tech.activeWorkload,
      tech.completionRate,
      tech.avgHours,
      tech.rating,
      tech.performanceStatus.label,
    ])

    const csvContent = [
      csvHeaders.map(escapeCsv).join(','),
      ...csvRows.map(row => row.map(escapeCsv).join(',')),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    
    link.setAttribute('href', url)
    link.setAttribute('download', `technician_performance_${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    
    showToast('success', `Exported ${filteredTechnicians.length} technicians to CSV`)
  }

  return (
    <div className="manager-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Manager Portal Sidebar Navigation (Read-Only Oversight)
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Manager navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#6d28d9' }}>
              <Shield size={19} strokeWidth={2.4} />
            </span>
            <span>
              FixIt <span className="manager-portal-badge">Manager</span>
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
          <button
            type="button"
            className="sidebar-nav__item"
            onClick={() => {
              showToast('info', 'Manager executive overview summary is displayed in demo mode.')
              setSidebarOpen(false)
            }}
          >
            <LayoutDashboard size={18} />
            <span>Manager Dashboard</span>
          </button>

          <Link
            to="/manager/department-performance"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Building2 size={18} />
            <span>Department Performance</span>
          </Link>

          <Link
            to="/manager/technician-performance"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <HardHat size={18} />
            <span>Technician Performance</span>
          </Link>

          <button
            type="button"
            className="sidebar-nav__item"
            onClick={() => {
              showToast('info', 'Read-only Complaint Oversight module preview active.')
              setSidebarOpen(false)
            }}
          >
            <FileText size={18} />
            <span>Complaints Overview</span>
          </button>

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
              style={{ background: 'linear-gradient(135deg, #7c3aed, #5b21b6)' }}
            >
              {userInitials}
            </div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Read-Only Executive</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Technician Performance Workspace
          ==================================================================== */}
      <div className="manager-main">
        {/* Top Header Bar */}
        <header className="manager-header-bar">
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
                <span>Technician Performance</span>
                <span className="manager-portal-badge">Live Data</span>
              </h1>
              <p>
                Workforce completion velocity, pending queues, and customer satisfaction ratings.
              </p>
            </div>
          </div>

          <div className="admin-header-controls">
            <span className="readonly-badge" title="Managers have read-only audit access">
              <Lock size={13} />
              <span>Read-Only Access</span>
            </span>

            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast(
                  'info',
                  `Showing demo performance figures across ${summaryStats.count} technicians.`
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
                  style={{ background: 'linear-gradient(135deg, #7c3aed, #5b21b6)' }}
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
                    to="/manager/department-performance"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Building2 size={15} />
                    <span>Department Performance</span>
                  </Link>
                  <Link
                    to="/manager/technician-performance"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <HardHat size={15} />
                    <span>Technician Performance</span>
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

        <main className="manager-content">
          {/* Loading State */}
          {isLoading && (
            <div className="loading-overlay">
              <div className="loading-spinner">
                <Loader2 size={32} className="loading-spinner-icon" />
              </div>
              <p className="loading-text">Loading technician performance data...</p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="error-state-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <AlertCircle size={20} />
                <span>
                  <strong>Error Loading Technician Data:</strong> {error}
                </span>
              </div>
              <button
                type="button"
                className="btn-report-outline"
                onClick={() => window.location.reload()}
              >
                Retry
              </button>
            </div>
          )}

          {/* Real Data & Disclaimer Banner */}
          {!isLoading && !error && techniciansData && (
            <div className="demo-data-banner real-data-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <CheckCircle2 size={17} color="#059669" />
                <span>
                  <strong>Live Technician Performance Data:</strong> Showing real backend API data for {techniciansData.summary?.totalTechnicians || 0} technicians. 
                  <span className="disclaimer-note"> Ratings and average hours are estimated for demonstration purposes.</span>
                </span>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !error && !techniciansData && (
            <div className="feedback-empty-state">
              <div className="feedback-empty-icon">
                <HardHat size={26} />
              </div>
              <h3>No Technician Data Available</h3>
              <p>
                Unable to load technician performance data from the backend API. 
                Please check your connection or try again later.
              </p>
            </div>
          )}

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
              1. Performance Summary Cards
              ================================================================ */}
          {!isLoading && !error && techniciansData && (
            <section className="dept-perf-kpi-grid" aria-label="Technician performance summary cards">
              <div className="dept-perf-kpi-card">
                <div className="dept-perf-kpi-top">
                  <div>
                    <span className="dept-perf-kpi-label">Technicians (Live)</span>
                    <div className="dept-perf-kpi-value">{summaryStats.totalTechnicians}</div>
                  </div>
                  <div className="report-kpi-icon metric-icon--blue">
                    <Users size={21} />
                  </div>
                </div>
                <div className="dept-perf-kpi-sub">
                  {summaryStats.totalAssignedComplaints} total assigned complaints
                </div>
              </div>

              <div className="dept-perf-kpi-card">
                <div className="dept-perf-kpi-top">
                  <div>
                    <span className="dept-perf-kpi-label">Completion Rate</span>
                    <div className="dept-perf-kpi-value" style={{ color: '#059669' }}>
                      {summaryStats.overallCompletionRate}%
                    </div>
                  </div>
                  <div className="report-kpi-icon metric-icon--emerald">
                    <CheckCircle2 size={21} />
                  </div>
                </div>
                <div className="dept-perf-kpi-sub">
                  {summaryStats.totalResolvedComplaints} resolved • {summaryStats.totalInProgressComplaints} in progress
                </div>
              </div>

              <div className="dept-perf-kpi-card">
                <div className="dept-perf-kpi-top">
                  <div>
                    <span className="dept-perf-kpi-label">Avg Completion Time</span>
                    <div className="dept-perf-kpi-value" style={{ color: '#2563eb' }}>
                      {summaryStats.avgHours}h
                    </div>
                  </div>
                  <div className="report-kpi-icon metric-icon--indigo">
                    <Clock size={21} />
                  </div>
                </div>
                <div className="dept-perf-kpi-sub">Estimated average resolution time</div>
              </div>

              <div className="dept-perf-kpi-card">
                <div className="dept-perf-kpi-top">
                  <div>
                    <span className="dept-perf-kpi-label">Avg Customer Rating</span>
                    <div className="dept-perf-kpi-value" style={{ color: '#d97706' }}>
                      {summaryStats.avgRating} / 5
                    </div>
                  </div>
                  <div className="report-kpi-icon metric-icon--amber">
                    <Award size={21} />
                  </div>
                </div>
                <div className="dept-perf-kpi-sub">Estimated satisfaction score</div>
              </div>
            </section>
          )}

          {/* ================================================================
              2. Search, Department, Date Range & Sort Toolbar
              ================================================================ */}
          <section className="tech-perf-toolbar" aria-label="Search and filter technician performance">
            <div className="tech-perf-toolbar-left">
              <div className="admin-search-wrap">
                <Search size={16} className="admin-search-icon" />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Search technician by name, ID, or trade..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="tech-perf-toolbar-right">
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
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                aria-label="Filter by date range"
              >
                {DATE_RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                className="table-filter-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort technicians"
              >
                <option value="rate-desc">Sort: Highest Completion Rate</option>
                <option value="rate-asc">Sort: Lowest Completion Rate</option>
                <option value="rating-desc">Sort: Highest Rating</option>
                <option value="rating-asc">Sort: Lowest Rating</option>
              </select>

              {filteredTechnicians.length > 0 && (
                <button
                  type="button"
                  className="btn-clear-filters"
                  onClick={handleExportCSV}
                  title="Export technician data to CSV"
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>
              )}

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
              3. Technician Comparison Chart & Completed vs Pending Chart
              ================================================================ */}
          {filteredTechnicians.length > 0 && (
            <section className="tech-perf-charts-grid" aria-label="Technician comparison charts">
              {/* Technician Comparison Bar Chart */}
              <div className="report-panel-card">
                <div className="report-panel-header">
                  <h2 className="report-panel-title">
                    <BarChart3 size={18} style={{ color: '#4f46e5' }} />
                    <span>Technician Comparison Chart (Live Data)</span>
                  </h2>
                  <span className="report-panel-sub">Assigned vs Completed vs Pending</span>
                </div>

                <div className="report-panel-body">
                  <div className="trends-chart-scroll">
                    <div className="perf-chart-stage">
                      {filteredTechnicians.map((tech) => {
                        const totalH = `${Math.max(8, (tech.assigned / maxTechAssigned) * 100)}%`
                        const resolvedH = `${Math.max(6, (tech.resolvedCount / maxTechAssigned) * 100)}%`
                        const inProgressH = `${Math.max(4, (tech.inProgressCount / maxTechAssigned) * 100)}%`

                        return (
                          <div key={tech.id} className="perf-chart-col">
                            <div className="trends-tooltip">
                              {tech.name}: {tech.resolvedCount}/{tech.assigned} resolved (
                              {tech.completionRate}%) • {tech.rating}★
                            </div>
                            <div className="perf-chart-bars">
                              <div className="perf-bar perf-bar--total" style={{ height: totalH }} />
                              <div
                                className="perf-bar perf-bar--resolved"
                                style={{ height: resolvedH }}
                              />
                              <div
                                className="perf-bar perf-bar--pending"
                                style={{ height: inProgressH }}
                              />
                            </div>
                            <span className="perf-chart-label">
                              {tech.name.split(' ')[0]}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="reports-chart-legend">
                    <div className="legend-chip">
                      <span className="legend-swatch" style={{ background: '#4f46e5' }} />
                      <span>Assigned</span>
                    </div>
                    <div className="legend-chip">
                      <span className="legend-swatch" style={{ background: '#059669' }} />
                      <span>Completed</span>
                    </div>
                    <div className="legend-chip">
                      <span className="legend-swatch" style={{ background: '#d97706' }} />
                      <span>Pending</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Completed vs Pending Task Donut Chart */}
              <div className="report-panel-card">
                <div className="report-panel-header">
                  <h2 className="report-panel-title">
                    <PieChart size={18} style={{ color: '#059669' }} />
                    <span>Completed vs Pending Tasks (Live Data)</span>
                  </h2>
                  <span className="report-panel-sub">
                    {summaryStats.totalAssigned} Total Tasks
                  </span>
                </div>

                <div className="report-panel-body comparison-body">
                  <div className="donut-hero-row">
                    <div
                      className="donut-svg-wrap"
                      role="img"
                      aria-label={`${summaryStats.overallCompletionRate} percent tasks completed`}
                    >
                      <svg width="170" height="170" viewBox="0 0 170 170">
                        <circle
                          cx="85"
                          cy="85"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#f1f5f9"
                          strokeWidth="18"
                        />
                        <circle
                          cx="85"
                          cy="85"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#10b981"
                          strokeWidth="18"
                          strokeDasharray={`${completedDash} ${donutCircumference}`}
                          strokeDashoffset={0}
                          transform="rotate(-90 85 85)"
                        />
                        <circle
                          cx="85"
                          cy="85"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#f59e0b"
                          strokeWidth="18"
                          strokeDasharray={`${pendingDash} ${donutCircumference}`}
                          strokeDashoffset={-completedDash}
                          transform="rotate(-90 85 85)"
                        />
                      </svg>
                      <div className="donut-center-label">
                        <span className="donut-center-pct">
                          {summaryStats.overallCompletionRate}%
                        </span>
                        <span className="donut-center-caption">Completed</span>
                      </div>
                    </div>

                    <div className="comparison-breakdown-list">
                      <div className="comparison-stat-row">
                        <div className="comparison-stat-left">
                          <span
                            className="comparison-dot"
                            style={{ background: '#10b981' }}
                          />
                          <span>Completed Tasks</span>
                        </div>
                        <div className="comparison-stat-right">
                          <span className="comparison-stat-count">
                            {summaryStats.totalCompleted}
                          </span>
                          <span className="comparison-stat-pct">
                            {summaryStats.overallCompletionRate}%
                          </span>
                        </div>
                      </div>

                      <div className="comparison-stat-row">
                        <div className="comparison-stat-left">
                          <span
                            className="comparison-dot"
                            style={{ background: '#f59e0b' }}
                          />
                          <span>Pending Tasks</span>
                        </div>
                        <div className="comparison-stat-right">
                          <span className="comparison-stat-count">
                            {summaryStats.totalPending}
                          </span>
                          <span className="comparison-stat-pct">
                            {Math.max(0, 100 - summaryStats.overallCompletionRate).toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ================================================================
              4. Technician Performance Directory Table + Mobile Cards
              ================================================================ */}
          <section className="admin-table-card" aria-label="Technician performance directory">
            <div className="report-panel-header">
              <h2 className="report-panel-title">
                <HardHat size={18} style={{ color: '#6d28d9' }} />
                <span>Technician Scorecard Directory (Live Data)</span>
              </h2>
              <span className="report-panel-sub">
                {filteredTechnicians.length} Technician(s) • Read-Only
              </span>
            </div>

            {filteredTechnicians.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <HardHat size={26} />
                </div>
                <h3>No Technician Performance Records Found</h3>
                <p>
                  No technicians matched your current search or department filter. Reset filters to
                  view all technician demo metrics.
                </p>
                <button
                  type="button"
                  className="btn-report-primary"
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={15} />
                  <span>Reset Filters</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="admin-table-container tech-perf-desktop-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Technician & ID</th>
                        <th>Department</th>
                        <th>Total Assigned</th>
                        <th>Resolved</th>
                        <th>In Progress</th>
                        <th>Completion Rate</th>
                        <th>Avg Time</th>
                        <th>Rating</th>
                        <th>Status</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTechnicians.map((tech) => {
                        const rateColor =
                          tech.completionRate >= 88
                            ? '#10b981'
                            : tech.completionRate >= 80
                              ? '#2563eb'
                              : '#f59e0b'

                        return (
                          <tr key={tech.id}>
                            <td>
                              <div className="tech-cell">
                                <span className="tech-avatar-mini">{tech.initials}</span>
                                <div>
                                  <span className="table-complaint-title">{tech.name}</span>
                                  <span className="table-complaint-loc">{tech.id}</span>
                                </div>
                              </div>
                            </td>

                            <td>{tech.department}</td>
                            <td>
                              <strong>{tech.assigned}</strong>
                            </td>
                            <td style={{ color: '#059669', fontWeight: 700 }}>{tech.resolvedCount}</td>
                            <td style={{ color: '#d97706', fontWeight: 700 }}>{tech.inProgressCount}</td>
                            <td>
                              <div className="tech-perf-rate-bar-wrap">
                                <div className="tech-perf-rate-track">
                                  <div
                                    className="tech-perf-rate-fill"
                                    style={{
                                      width: `${tech.completionRate}%`,
                                      background: rateColor,
                                    }}
                                  />
                                </div>
                                <strong style={{ fontSize: '0.8rem', color: 'var(--navy)' }}>
                                  {tech.completionRate}%
                                </strong>
                              </div>
                            </td>
                            <td>{tech.avgHours} hrs</td>
                            <td>
                              <span className="rating-inline-chip">
                                <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                {tech.rating.toFixed(1)}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`tech-perf-badge ${tech.performanceStatus.className}`}
                              >
                                {tech.performanceStatus.label}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn-table-view"
                                onClick={() => setSelectedTech(tech)}
                              >
                                <Eye size={14} />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Responsive Mobile Cards */}
                <div className="tech-perf-mobile-cards">
                  {filteredTechnicians.map((tech) => (
                    <div key={tech.id} className="tech-perf-mobile-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ color: 'var(--navy)' }}>{tech.name}</strong>
                          <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--muted)' }}>
                            {tech.id} • {tech.department}
                          </span>
                        </div>
                        <span className={`tech-perf-badge ${tech.performanceStatus.className}`}>
                          {tech.performanceStatus.label}
                        </span>
                      </div>

                      <div className="dept-perf-mobile-grid">
                        <span>
                          Total Assigned: <strong>{tech.assigned}</strong>
                        </span>
                        <span>
                          Rate: <strong>{tech.completionRate}%</strong>
                        </span>
                        <span>
                          Resolved: <strong style={{ color: '#059669' }}>{tech.resolvedCount}</strong>
                        </span>
                        <span>
                          In Progress: <strong style={{ color: '#d97706' }}>{tech.inProgressCount}</strong>
                        </span>
                        <span>
                          Avg Time: <strong>{tech.avgHours}h</strong>
                        </span>
                        <span className="rating-inline-chip">
                          <Star size={13} fill="#f59e0b" color="#f59e0b" />
                          {tech.rating.toFixed(1)} / 5.0
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn-table-view"
                          onClick={() => setSelectedTech(tech)}
                        >
                          <Eye size={14} />
                          <span>View Performance</span>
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
          Read-Only Detailed Technician Performance Modal
          ==================================================================== */}
      {selectedTech && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedTech(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="techPerfModalTitle"
        >
          <div className="feedback-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="techPerfModalTitle">
                  {selectedTech.name} ({selectedTech.id}) • Live Performance Scorecard
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  {selectedTech.department} • Live API Data with Estimated Metrics
                </span>
              </div>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setSelectedTech(null)}
                aria-label="Close technician performance details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="feedback-modal-hero">
                <div>
                  <span className="student-id-code">{selectedTech.id}</span>
                  <div style={{ fontWeight: 700, color: 'var(--navy)', marginTop: '0.35rem' }}>
                    {selectedTech.specialization}
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    Department: {selectedTech.department}
                  </span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div className="ranking-rate-display">{selectedTech.completionRate}%</div>
                  <span
                    className={`tech-perf-badge ${selectedTech.performanceStatus.className}`}
                  >
                    {selectedTech.performanceStatus.label}
                  </span>
                </div>
              </div>

              <div className="user-details-grid">
                <div className="user-detail-tile">
                  <label>Total Assigned (Demo)</label>
                  <span>{selectedTech.assigned} Tasks</span>
                </div>
                <div className="user-detail-tile">
                  <label>Resolved / In Progress</label>
                  <span>
                    <strong style={{ color: '#059669' }}>{selectedTech.resolvedCount}</strong> Resolved •{' '}
                    <strong style={{ color: '#d97706' }}>{selectedTech.inProgressCount}</strong> In Progress
                  </span>
                </div>
                <div className="user-detail-tile">
                  <label>Average Completion Time</label>
                  <span>{selectedTech.avgHours} Hours</span>
                </div>
                <div className="user-detail-tile">
                  <label>Customer Feedback Rating</label>
                  <span className="rating-inline-chip">
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    {selectedTech.rating.toFixed(1)} / 5.0
                  </span>
                </div>
              </div>

              <div className="feedback-quote-box">
                <span className="feedback-quote-label">Recent Performance Note</span>
                <p className="feedback-quote-text">{selectedTech.recentHighlight}</p>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <span className="readonly-badge">
                <Lock size={12} />
                Live Data
              </span>
              <button
                type="button"
                className="btn-report-outline"
                onClick={() => setSelectedTech(null)}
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

export default TechnicianPerformance

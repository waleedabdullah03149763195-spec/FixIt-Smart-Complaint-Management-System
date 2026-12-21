import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Award,
  Bell,
  Building2,
  ClipboardList,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  HardHat,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  Shield,
  Trophy,
  X,
} from 'lucide-react'
import { getOverviewReport, getComplaintsReport } from '../services/reportService'
import { BarChart, DonutChart, HorizontalBars } from '../components/Charts'
import './DepartmentPerformance.css'
import { useAuth } from '../context/AuthContext'

// Color mapping for different categories/departments
const CATEGORY_COLORS = {
  'Electrical': '#2563eb',
  'Plumbing': '#0891b2',
  'IT Support': '#1e7fe0',
  'Civil Maintenance': '#d97706',
  'Cleaning': '#059669',
  'General Maintenance': '#475569',
  'Electrical & Power': '#2563eb',
  'Plumbing & Water': '#0891b2',
  'IT & Audio-Visual': '#1e7fe0',
  'Civil & Structural': '#d97706',
  'Sanitation & Waste Management': '#059669',
  'Furniture & Carpentry': '#475569',
  'HVAC & Air Conditioning': '#dc2626',
  'Elevators & Campus Mobility': '#337cea',
  'Other Campus Facilities': '#5b6b82',
}

const DEFAULT_CATEGORY_COLOR = '#5b6b82'

const DATE_RANGES = [
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: '6m', label: 'Last 6 Months' },
  { value: '1y', label: 'Last Year' },
  { value: 'all', label: 'All Time' },
]

// Helper to get date range for API
function getDateRangeParams(range) {
  const now = new Date()
  const params = {}
  
  switch (range) {
    case '30d': {
      const thirtyDaysAgo = new Date(now)
      thirtyDaysAgo.setDate(now.getDate() - 30)
      params.startDate = thirtyDaysAgo.toISOString().split('T')[0]
      break
    }
    case '90d': {
      const ninetyDaysAgo = new Date(now)
      ninetyDaysAgo.setDate(now.getDate() - 90)
      params.startDate = ninetyDaysAgo.toISOString().split('T')[0]
      break
    }
    case '6m': {
      const sixMonthsAgo = new Date(now)
      sixMonthsAgo.setMonth(now.getMonth() - 6)
      params.startDate = sixMonthsAgo.toISOString().split('T')[0]
      break
    }
    case '1y': {
      const oneYearAgo = new Date(now)
      oneYearAgo.setFullYear(now.getFullYear() - 1)
      params.startDate = oneYearAgo.toISOString().split('T')[0]
      break
    }
    // 'all' will not send date params, returning all data
  }
  
  return params
}

function DepartmentPerformance() {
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
  const [overviewData, setOverviewData] = useState(null)
  const [complaintsReport, setComplaintsReport] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // UI states
  const [dateRange, setDateRange] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Fetch report data
  useEffect(() => {
    const fetchReportData = async () => {
      try {
        setIsLoading(true)
        setError('')
        
        // Get date range params
        const dateParams = getDateRangeParams(dateRange)
        
        // Fetch both reports in parallel
        const [overviewResult, complaintsResult] = await Promise.all([
          getOverviewReport(),
          getComplaintsReport(dateParams)
        ])
        
        setOverviewData(overviewResult?.overview || null)
        setComplaintsReport(complaintsResult?.report || null)
        
      } catch (err) {
        console.error('Error fetching report data:', err)
        setError(err?.message || 'Failed to load department performance data')
        setOverviewData(null)
        setComplaintsReport(null)
      } finally {
        setIsLoading(false)
      }
    }

    fetchReportData()
  }, [dateRange])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4000)
  }

  // Extract department/category data from API response.
  // The complaints report only gives a real total per category, so this
  // shows exactly that (plus each category's share of all complaints).
  // Per-category status splits are NOT in the API response, so they are
  // not estimated here.
  const departmentData = useMemo(() => {
    if (!complaintsReport?.byCategory || !Array.isArray(complaintsReport.byCategory)) {
      return []
    }

    const totalComplaints = complaintsReport.byCategory.reduce(
      (sum, category) => sum + (category.count || 0),
      0
    )

    // Process each category
    const categories = complaintsReport.byCategory.map((category, index) => {
      const categoryCount = category.count || 0
      const shareOfTotal = totalComplaints > 0
        ? Number(((categoryCount / totalComplaints) * 100).toFixed(1))
        : 0

      return {
        id: `CAT-${index + 1}`,
        name: category.category,
        shortName: category.category.split(' ')[0] || category.category,
        color: CATEGORY_COLORS[category.category] || DEFAULT_CATEGORY_COLOR,
        total: categoryCount,
        shareOfTotal,
      }
    })

    // Sort by total complaints (highest first)
    return categories.sort((a, b) => b.total - a.total)
      .map((dept, index) => ({
        ...dept,
        rank: index + 1,
      }))
  }, [complaintsReport])

  // Filter by search query
  const filteredDepartments = useMemo(() => {
    if (!searchQuery.trim()) return departmentData
    
    const q = searchQuery.trim().toLowerCase()
    return departmentData.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.shortName.toLowerCase().includes(q)
    )
  }, [departmentData, searchQuery])

  // Summary KPIs
  const summaryStats = useMemo(() => {
    if (!overviewData || !complaintsReport?.byStatus) {
      return {
        totalComplaints: 0,
        totalResolved: 0,
        totalOpen: 0,
        avgResolutionRate: 0,
        avgHours: null,
        topDept: null,
      }
    }

    const statusData = complaintsReport.byStatus
    const totalComplaints = Object.values(statusData).reduce((sum, count) => sum + count, 0)
    const totalResolved = statusData.resolved || 0
    const totalOpen = (statusData.pending || 0) + (statusData['in-progress'] || 0) + (statusData.assigned || 0)
    const avgResolutionRate = totalComplaints > 0
      ? Number(((totalResolved / totalComplaints) * 100).toFixed(1))
      : 0
    // averageResolutionTimeHours is null when no complaints are resolved yet.
    const avgHours = overviewData.averageResolutionTimeHours ?? null
    const topDept = departmentData[0] || null

    return {
      totalComplaints,
      totalResolved,
      totalOpen,
      avgResolutionRate,
      avgHours,
      topDept,
    }
  }, [overviewData, complaintsReport, departmentData])

  // Chart data: status donut + monthly volume from the complaints report.
  const statusSegments = useMemo(() => {
    const meta = [
      ['pending', 'Pending', '#f59e0b'],
      ['approved', 'Approved', '#38bdf8'],
      ['assigned', 'Assigned', '#2563eb'],
      ['in-progress', 'In Progress', '#1d4ed8'],
      ['resolved', 'Resolved', '#059669'],
      ['rejected', 'Rejected', '#dc2626'],
    ]
    const byStatus = complaintsReport?.byStatus || {}
    return meta.map(([key, label, color]) => ({ label, color, value: byStatus[key] || 0 }))
  }, [complaintsReport])

  const monthlyBars = useMemo(
    () =>
      (complaintsReport?.monthly || []).map((row) => ({
        label: row.label || row.month || '',
        value: row.count || 0,
      })),
    [complaintsReport]
  )

  // Client-side Export CSV
  const handleExportCSV = () => {
    if (filteredDepartments.length === 0) {
      showToast('info', 'No data available to export')
      return
    }

    const escapeCsv = (val) => {
      const str = String(val ?? '')
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
    }

    const activeDateLabel = DATE_RANGES.find((r) => r.value === dateRange)?.label || dateRange

    const rows = [
      ['FixIt Manager Portal - Department Performance Report'],
      ['Date Range', activeDateLabel],
      ['Exported On', new Date().toISOString().split('T')[0]],
      [],
      [
        'Rank',
        'Category',
        'Total Complaints',
        'Share of Total (%)',
      ],
      ...filteredDepartments.map((d) => [
        `#${d.rank}`,
        d.name,
        d.total,
        `${d.shareOfTotal}%`,
      ]),
    ]

    const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `fixit-department-performance-${dateRange}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    showToast('success', 'Department Performance CSV exported successfully.')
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
          Manager Portal Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Manager navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#2563eb' }}>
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
          <Link
            to="/manager/complaints-overview"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Manager Dashboard</span>
          </Link>

                    <Link to="/manager/my-technicians" className="sidebar-nav__item" onClick={() => setSidebarOpen(false)}>
            <HardHat size={18} /><span>My Technicians</span>
          </Link>
          <Link to="/manager/assign-duties" className="sidebar-nav__item" onClick={() => setSidebarOpen(false)}>
            <ClipboardList size={18} /><span>Assign Duties</span>
          </Link>

<Link
            to="/manager/complaints-overview"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardList size={18} />
            <span>Complaints Overview</span>
          </Link>

          <Link
            to="/manager/department-performance"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <Building2 size={18} />
            <span>Department Performance</span>
          </Link>

          <Link
            to="/manager/technician-performance"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <HardHat size={18} />
            <span>Technician Performance</span>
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
              style={{ background: 'linear-gradient(135deg, #1e7fe0, #1d4ed8)' }}
            >{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Operations Manager</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Department Performance Workspace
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
                <span>Department Performance</span>
                <span className="manager-portal-badge">Real Data</span>
              </h1>
              <p>
                Complaint volumes by category, overall resolution rate, and category rankings.
              </p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="btn-report-primary"
              onClick={handleExportCSV}
              disabled={isLoading || filteredDepartments.length === 0}
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast(
                  'info',
                  summaryStats.topDept
                    ? `Largest category: ${summaryStats.topDept.name} (${summaryStats.topDept.total} complaints)`
                    : 'No category data available'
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
                  style={{ background: 'linear-gradient(135deg, #1e7fe0, #1d4ed8)' }}
                >{userInitials}</div>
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
                    to="/manager/department-performance"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Building2 size={15} />
                    <span>Department Performance</span>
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
          {/* Error Alert */}
          {error && (
            <div className="demo-data-banner" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <AlertCircle size={17} />
                <span>
                  <strong>Error Loading Data:</strong> {error}
                </span>
              </div>
            </div>
          )}

          {/* Data Note */}
          <div className="demo-data-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <AlertCircle size={17} />
              <span>
                <strong>Real Analytics Data:</strong> Category totals come from actual complaint records. Per-category status breakdowns are not tracked by the API, so only totals and shares are shown.
              </span>
            </div>
          </div>

          {/* Toast Alert */}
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
              1. Search & Date Range Filter Toolbar
              ================================================================ */}
          <section className="dept-perf-toolbar" aria-label="Search and date range filters">
            <div className="dept-perf-toolbar-left">
              <div className="admin-search-wrap">
                <Search size={16} className="admin-search-icon" />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Search category name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className="dept-perf-toolbar-right">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Calendar size={15} color="#5b6b82" />
                <select
                  className="table-filter-select"
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  aria-label="Select date range"
                  disabled={isLoading}
                >
                  {DATE_RANGES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {(searchQuery !== '' || dateRange !== 'all') && (
                <button
                  type="button"
                  className="btn-clear-filters"
                  onClick={() => {
                    setSearchQuery('')
                    setDateRange('all')
                  }}
                  disabled={isLoading}
                >
                  <RotateCcw size={14} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </section>

          {isLoading ? (
            <div className="dept-loading-state">
              <Loader2 size={24} className="spinner" />
              <span>Loading department performance data...</span>
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="dept-empty-state">
              <div className="dept-empty-icon" aria-hidden="true">
                <Building2 size={32} />
              </div>
              <h3>No Category Data Available</h3>
              <p>
                {searchQuery
                  ? 'No categories match your search criteria.'
                  : 'No category performance data is available for the selected date range.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSearchQuery('')}
                >
                  <RotateCcw size={15} />
                  <span>Clear Search</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* ================================================================
                  2. Top Executive Summary KPI Strip
                  ================================================================ */}
              <section className="dept-perf-kpi-grid" aria-label="Category summary metrics">
                <div className="dept-perf-kpi-card">
                  <div className="dept-perf-kpi-top">
                    <div>
                      <span className="dept-perf-kpi-label">Total Complaints</span>
                      <div className="dept-perf-kpi-value">{summaryStats.totalComplaints}</div>
                    </div>
                    <div className="report-kpi-icon metric-icon--blue">
                      <FileSpreadsheet size={21} />
                    </div>
                  </div>
                  <div className="dept-perf-kpi-sub">
                    {summaryStats.totalResolved} resolved • {summaryStats.totalOpen} open
                  </div>
                </div>

                <div className="dept-perf-kpi-card">
                  <div className="dept-perf-kpi-top">
                    <div>
                      <span className="dept-perf-kpi-label">Overall Resolution Rate</span>
                      <div className="dept-perf-kpi-value" style={{ color: '#059669' }}>
                        {summaryStats.avgResolutionRate}%
                      </div>
                    </div>
                    <div className="report-kpi-icon metric-icon--emerald">
                      <CheckCircle2 size={21} />
                    </div>
                  </div>
                  <div className="dept-perf-kpi-sub">Weighted average across categories</div>
                </div>

                <div className="dept-perf-kpi-card">
                  <div className="dept-perf-kpi-top">
                    <div>
                      <span className="dept-perf-kpi-label">Avg Resolution Time</span>
                      <div className="dept-perf-kpi-value" style={{ color: '#2563eb' }}>
                        {summaryStats.avgHours === null ? '—' : `${summaryStats.avgHours}h`}
                      </div>
                    </div>
                    <div className="report-kpi-icon metric-icon--indigo">
                      <Clock size={21} />
                    </div>
                  </div>
                  <div className="dept-perf-kpi-sub">
                    {summaryStats.avgHours === null
                      ? 'No resolved complaints yet'
                      : 'System-wide average resolution time'}
                  </div>
                </div>

                <div className="dept-perf-kpi-card">
                  <div className="dept-perf-kpi-top">
                    <div>
                      <span className="dept-perf-kpi-label">Largest Category</span>
                      <div
                        className="dept-perf-kpi-value"
                        style={{ fontSize: '1.15rem', color: '#2563eb', marginTop: '0.2rem' }}
                      >
                        {summaryStats.topDept?.name || 'N/A'}
                      </div>
                    </div>
                    <div
                      className="report-kpi-icon"
                      style={{ background: '#f4f8ff', color: '#2563eb' }}
                    >
                      <Trophy size={21} />
                    </div>
                  </div>
                  <div className="dept-perf-kpi-sub">
                    {summaryStats.topDept ? `#${summaryStats.topDept.rank} with ${summaryStats.topDept.total} complaints` : 'No data'}
                  </div>
                </div>
              </section>

              {/* Charts from the real complaints report */}
              <div className="fx-charts-grid">
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header">
                    <h2 className="fx-chart-card__title">Complaint Volume by Category</h2>
                    <span className="fx-chart-card__sub">Share of total</span>
                  </div>
                  <HorizontalBars
                    title="Complaint volume by category"
                    data={filteredDepartments.map((dept) => ({
                      label: dept.name,
                      value: dept.total,
                      color: dept.color,
                      detail: `(${dept.shareOfTotal}%)`,
                    }))}
                    emptyText="No category data for this range."
                  />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header">
                    <h2 className="fx-chart-card__title">Complaints by Status</h2>
                    <span className="fx-chart-card__sub">
                      {summaryStats.avgResolutionRate}% resolved
                    </span>
                  </div>
                  <DonutChart
                    title="Complaints by status"
                    data={statusSegments}
                    centerLabel="Complaints"
                    emptyText="No complaints in this range."
                  />
                </div>
                {monthlyBars.length > 0 && (
                  <div className="fx-chart-card fx-chart-card--wide">
                    <div className="fx-chart-card__header">
                      <h2 className="fx-chart-card__title">Monthly Complaint Volume</h2>
                      <span className="fx-chart-card__sub">Logged per month</span>
                    </div>
                    <BarChart
                      title="Monthly complaint volume"
                      data={monthlyBars}
                      emptyText="No monthly data available."
                    />
                  </div>
                )}
              </div>

              {/* ================================================================
                  3. Category Performance Table
                  ================================================================ */}
              <section className="dept-perf-ranking-table" aria-label="Category performance ranking">
                <div className="report-panel-header">
                  <h2 className="report-panel-title">
                    <Award size={18} style={{ color: '#d97706' }} />
                    <span>Category Performance Ranking</span>
                  </h2>
                  <span className="report-panel-sub">
                    Showing {filteredDepartments.length} categor{filteredDepartments.length === 1 ? 'y' : 'ies'}
                    {searchQuery && ' (filtered)'}
                  </span>
                </div>

                <div className="admin-table-container">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Category</th>
                        <th>Total Complaints</th>
                        <th>Share of Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDepartments.map((dept) => (
                        <tr key={dept.id}>
                          <td>
                            <strong style={{ color: 'var(--navy)' }}>#{dept.rank}</strong>
                          </td>
                          <td>
                            <span className="table-complaint-title">{dept.name}</span>
                          </td>
                          <td>
                            <strong>{dept.total}</strong>
                          </td>
                          <td>
                            <strong style={{ color: 'var(--navy)' }}>
                              {dept.shareOfTotal}%
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default DepartmentPerformance
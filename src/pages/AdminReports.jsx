import { logoutUser } from '../services/authService'
import { getOverviewReport, getComplaintsReport, getTechniciansReport } from '../services/reportService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  HardHat,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Printer,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import './AdminReports.css'
import { useAuth } from '../context/AuthContext'
import { BarChart, DonutChart, HorizontalBars } from '../components/Charts'
import { datedFilename, downloadCsv, downloadPdfReport } from '../utils/exportReport'
import { getAllComplaints, normalizeComplaintForUI } from '../services/complaintService'
import { filterByRange } from '../utils/dateRange'

// Department definitions
const DEPARTMENTS = [
  { id: 'Electrical', name: 'Electrical & Power', color: '#2563eb' },
  { id: 'Plumbing', name: 'Plumbing Services', color: '#0891b2' },
  { id: 'IT Support', name: 'IT Support', color: '#1e7fe0' },
  { id: 'Civil Maintenance', name: 'Civil Maintenance', color: '#d97706' },
  { id: 'Cleaning', name: 'Cleaning & Custodial', color: '#059669' },
  { id: 'General Maintenance', name: 'General Maintenance', color: '#475569' },
]

// Date range options
const DATE_RANGE_OPTIONS = [
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: '6m', label: 'Last 6 Months' },
  { value: 'year', label: 'This Year' },
]

// Report category options
const CATEGORY_OPTIONS = [
  { value: 'All', label: 'All Reports' },
  { value: 'Trends', label: 'Complaint Volume & Trends' },
  { value: 'Departments', label: 'Department Performance' },
  { value: 'Priority', label: 'Priority & Resolution Breakdown' },
  { value: 'Technicians', label: 'Technician Workload Overview' },
]

function AdminReports() {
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
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  // API Data State
  const [overviewData, setOverviewData] = useState(null)
  const [complaintsData, setComplaintsData] = useState(null)
  const [techniciansData, setTechniciansData] = useState(null)
  const [allComplaints, setAllComplaints] = useState([])

  // Filters
  const [dateRange, setDateRange] = useState('6m')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')

  // Fetch all report data
  useEffect(() => {
    const fetchReportData = async () => {
      try {
        setIsLoading(true)
        setError(null)
        
        const [overviewResult, complaintsResult, techniciansResult, allResult] = await Promise.all([
          getOverviewReport(),
          getComplaintsReport(),
          getTechniciansReport(),
          getAllComplaints(),
        ])
        
        setOverviewData(overviewResult?.overview || null)
        setComplaintsData(complaintsResult?.report || null)
        setTechniciansData(techniciansResult || null)
        const list = Array.isArray(allResult?.complaints) ? allResult.complaints : []
        setAllComplaints(list.map(normalizeComplaintForUI).filter(Boolean))
        
      } catch (err) {
        console.error('Error fetching report data:', err)
        setError(err?.message || 'Failed to load report data')
      } finally {
        setIsLoading(false)
      }
    }

    fetchReportData()
  }, [])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4000)
  }

  const hasActiveFilters =
    dateRange !== '6m' ||
    departmentFilter !== 'All' ||
    categoryFilter !== 'All'

  const activeDateRangeLabel =
    DATE_RANGE_OPTIONS.find((opt) => opt.value === dateRange)?.label ||
    'Last 6 Months'

  const handleClearFilters = () => {
    setDateRange('6m')
    setDepartmentFilter('All')
    setCategoryFilter('All')
    showToast('info', 'Filters reset to defaults')
  }

  // Complaints inside the selected date range (and department, when chosen).
  // Every number, chart and export below is derived from this set, so the
  // date-range dropdown actually changes the report.
  const filteredComplaints = useMemo(() => {
    const ranged = filterByRange(allComplaints, dateRange)
    if (departmentFilter === 'All') return ranged
    return ranged.filter(
      (c) => c.category === departmentFilter || c.department === departmentFilter
    )
  }, [allComplaints, dateRange, departmentFilter])

  const summaryStats = useMemo(() => {
    const total = filteredComplaints.length
    const resolved = filteredComplaints.filter((c) => c.status === 'Resolved').length
    const durations = filteredComplaints
      .filter((c) => c.status === 'Resolved' && c.date && c.updatedAt)
      .map((c) => (new Date(c.updatedAt) - new Date(c.date)) / 3600000)
      .filter((h) => Number.isFinite(h) && h >= 0)
    return {
      totalComplaints: total,
      resolvedComplaints: resolved,
      unresolvedComplaints: filteredComplaints.filter(
        (c) => c.status !== 'Resolved' && c.status !== 'Rejected'
      ).length,
      resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
      avgResolutionHours: durations.length
        ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
        : 0,
      totalUsers: overviewData?.totalUsers || 0,
      totalTechnicians: overviewData?.totalTechnicians || 0,
    }
  }, [filteredComplaints, overviewData])

  const processedData = useMemo(() => {
    const byStatus = {}
    const catCounts = new Map()
    const monthCounts = new Map()
    for (const c of filteredComplaints) {
      const key = c.status.toLowerCase().replace(' ', '-')
      byStatus[key] = (byStatus[key] || 0) + 1
      const cat = c.category || 'Uncategorized'
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1)
      const created = c.date ? new Date(c.date) : null
      if (created && !Number.isNaN(created.getTime())) {
        const mk = `${created.getFullYear()}-${created.getMonth()}`
        const entry = monthCounts.get(mk) || {
          label: created.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
          sort: created.getFullYear() * 12 + created.getMonth(),
          count: 0,
        }
        entry.count += 1
        monthCounts.set(mk, entry)
      }
    }
    return {
      categories: [...catCounts.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      monthly: [...monthCounts.values()].sort((a, b) => a.sort - b.sort),
      byStatus,
    }
  }, [filteredComplaints])

  // Technician workload counted from the filtered complaints (by name).
  const processedTechnicians = useMemo(() => {
    if (!techniciansData?.technicians) return []
    return techniciansData.technicians.map((tech) => {
      const mine = filteredComplaints.filter(
        (c) => c.technician?.name && c.technician.name === tech.fullName
      )
      const assignedCount = mine.filter((c) => c.status === 'Assigned').length
      const inProgressCount = mine.filter((c) => c.status === 'In Progress').length
      return {
        id: tech._id,
        name: tech.fullName,
        department: tech.department,
        totalAssigned: mine.length,
        assignedCount,
        inProgressCount,
        resolvedCount: mine.filter((c) => c.status === 'Resolved').length,
        activeWorkload: assignedCount + inProgressCount,
      }
    })
  }, [techniciansData, filteredComplaints])

  // Export the loaded report data as a real CSV download
  const handleExportCSV = () => {
    const rows = [
      ['FixIt Report'],
      ['Generated', new Date().toISOString()],
      ['Date Range', activeDateRangeLabel],
      [],
      ['Summary'],
      ['Metric', 'Value'],
      ['Total Complaints', summaryStats.totalComplaints],
      ['Resolved Complaints', summaryStats.resolvedComplaints],
      ['Unresolved Complaints', summaryStats.unresolvedComplaints],
      ['Resolution Rate %', summaryStats.resolutionRate],
      ['Avg Resolution Hours', summaryStats.avgResolutionHours],
      ['Total Users', summaryStats.totalUsers],
      ['Total Technicians', summaryStats.totalTechnicians],
      [],
      ['Complaints by Status'],
      ['Status', 'Count'],
      ...Object.entries(processedData.byStatus || {}).map(([status, count]) => [status, count]),
      [],
      ['Complaints by Category'],
      ['Category', 'Count'],
      ...(processedData.categories || []).map((row) => [row.category, row.count || 0]),
      [],
      ['Complaints by Month'],
      ['Month', 'Count'],
      ...(processedData.monthly || []).map((row) => [row.label, row.count || 0]),
      [],
      ['Technicians'],
      ['Name', 'Department', 'Total Assigned', 'Assigned', 'In Progress', 'Resolved', 'Active Workload'],
      ...processedTechnicians.map((tech) => [
        tech.name,
        tech.department,
        tech.totalAssigned,
        tech.assignedCount,
        tech.inProgressCount,
        tech.resolvedCount,
        tech.activeWorkload,
      ]),
    ]
    const filename = downloadCsv(datedFilename('fixit-report', 'csv'), rows)
    showToast('success', `Report exported as CSV (${filename}).`)
  }

  // Download the same live report as a real multi-page PDF
  const handleExportPDF = () => {
    const statusLine = Object.entries(processedData.byStatus || {})
      .map(([status, count]) => `${status} ${count}`)
      .join(', ')
    const categoryLine = (processedData.categories || [])
      .map((row) => `${row.category} ${row.count || 0}`)
      .join(', ')
    const filename = downloadPdfReport({
      filename: datedFilename('fixit-report', 'pdf'),
      title: 'Reports & Analytics',
      subtitle: activeDateRangeLabel,
      summary: [
        `Total complaints: ${summaryStats.totalComplaints}  |  Resolved: ${summaryStats.resolvedComplaints} (${summaryStats.resolutionRate}%)  |  Unresolved: ${summaryStats.unresolvedComplaints}`,
        `Average resolution time: ${summaryStats.avgResolutionHours}h  |  Users: ${summaryStats.totalUsers}  |  Technicians: ${summaryStats.totalTechnicians}`,
        statusLine ? `By status: ${statusLine}` : 'By status: no data yet',
        categoryLine ? `By category: ${categoryLine}` : 'By category: no data yet',
      ],
      headers: ['Technician', 'Department', 'Total Assigned', 'Assigned', 'In Progress', 'Resolved', 'Active Workload'],
      rows: processedTechnicians.map((tech) => [
        tech.name,
        tech.department,
        tech.totalAssigned,
        tech.assignedCount,
        tech.inProgressCount,
        tech.resolvedCount,
        tech.activeWorkload,
      ]),
    })
    showToast('success', `Report downloaded as PDF (${filename}).`)
  }

  // Handle print
  const handlePrintReport = () => {
    window.print()
  }

  return (
    <div className="admin-reports-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Admin Sidebar Navigation */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Admin navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#1e7fe0' }}>
              <ShieldCheck size={20} strokeWidth={2.4} />
            </span>
            <span>
              FixIt <span className="admin-portal-badge">Admin</span>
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
            to="/admin/dashboard"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/admin/complaints"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>Manage Complaints</span>
          </Link>

          <Link
            to="/admin/technicians"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <HardHat size={18} />
            <span>Manage Technicians</span>
          </Link>

          <Link
            to="/admin/managers"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            <span>Manage Managers</span>
          </Link>

          <Link
            to="/admin/users"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            <span>Manage Users</span>
          </Link>

          <Link
            to="/admin/departments"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Building2 size={18} />
            <span>Manage Departments</span>
          </Link>

          <Link
            to="/admin/reports"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <BarChart3 size={18} />
            <span>Reports & Analytics</span>
          </Link>

          <Link
            to="/admin/feedback"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <MessageSquare size={18} />
            <span>Manage Feedback</span>
          </Link>

          <div className="sidebar-divider" />

          <Link
            to="/admin/settings"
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
            <div
              className="sidebar-avatar"
              style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}
            >{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Reports & Analytics Workspace */}
      <div className="admin-reports-main">
        {/* Top Header Bar */}
        <header className="reports-header-bar">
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
                <span>Reports & Analytics</span>
                <span className="admin-portal-badge">Live Data</span>
              </h1>
              <p>
                Campus maintenance resolution efficiency, SLA metrics, and workforce utilization.
              </p>
            </div>
          </div>

          <div className="reports-header-actions">
            <button
              type="button"
              className="btn-report-outline"
              onClick={handlePrintReport}
              title="Print current analytics summary"
            >
              <Printer size={16} />
              <span>Print Report</span>
            </button>

            <button
              type="button"
              className="btn-report-outline"
              onClick={handleExportPDF}
              title="Download report as PDF"
              disabled={isLoading}
            >
              <FileText size={16} />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              className="btn-report-primary"
              onClick={handleExportCSV}
              title="Download filtered report as CSV"
              disabled={isLoading}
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
                  `Analytics snapshot: ${summaryStats.resolutionRate}% resolution rate across ${summaryStats.totalComplaints} complaints.`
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
                  style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}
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
                    to="/admin/dashboard"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <LayoutDashboard size={15} />
                    <span>Admin Dashboard</span>
                  </Link>
                  <Link
                    to="/admin/complaints"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <FileText size={15} />
                    <span>Manage Complaints</span>
                  </Link>
                  <Link
                    to="/admin/departments"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Building2 size={15} />
                    <span>Manage Departments</span>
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

        {/* Reports Main Body */}
        <main className="reports-content">
          {/* Loading State */}
          {isLoading && (
            <div className="reports-loading-state">
              <div className="loading-spinner" />
              <p>Loading analytics data...</p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="reports-error-state">
              <AlertCircle size={20} />
              <div>
                <h3>Error Loading Reports</h3>
                <p>{error}</p>
                <button
                  type="button"
                  className="btn-report-primary"
                  onClick={() => window.location.reload()}
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {/* Data Loaded State */}
          {!isLoading && !error && (
            <>
              {/* Print Header Info */}
              <div className="print-only-meta">
                <span><strong>Filter Period:</strong> {activeDateRangeLabel}</span>
                <span><strong>Department:</strong> {departmentFilter}</span>
                <span><strong>Category:</strong> {categoryFilter}</span>
              </div>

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

              {/* Analytics Filter Bar */}
              <section className="reports-filter-bar" aria-label="Report filters">
                <div className="reports-filter-controls">
                  <div className="report-filter-group">
                    <label htmlFor="dateRangeSelect">
                      <Calendar size={13} />
                      <span>Date Range</span>
                    </label>
                    <select
                      id="dateRangeSelect"
                      className="report-select"
                      value={dateRange}
                      onChange={(e) => setDateRange(e.target.value)}
                    >
                      {DATE_RANGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="report-filter-group">
                    <label htmlFor="departmentSelect">
                      <Building2 size={13} />
                      <span>Department</span>
                    </label>
                    <select
                      id="departmentSelect"
                      className="report-select"
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                    >
                      <option value="All">All Departments</option>
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="report-filter-group">
                    <label htmlFor="categorySelect">
                      <Layers size={13} />
                      <span>Report Category</span>
                    </label>
                    <select
                      id="categorySelect"
                      className="report-select"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn-clear-filters"
                    onClick={handleClearFilters}
                    disabled={!hasActiveFilters}
                  >
                    <RotateCcw size={14} />
                    <span>Clear Filters</span>
                  </button>
                </div>

                <div className="reports-filter-meta">
                  <Filter size={14} />
                  <span>Showing:</span>
                  <span className="active-filter-pill">{activeDateRangeLabel}</span>
                  {departmentFilter !== 'All' && (
                    <span className="active-filter-pill">{departmentFilter}</span>
                  )}
                </div>
              </section>

              {/* Top Summary KPI Cards */}
              <section className="reports-kpi-grid" aria-label="Key performance metrics">
                {/* Total Complaints */}
                <div className="report-kpi-card">
                  <div className="report-kpi-top">
                    <div>
                      <span className="report-kpi-label">Total Complaints</span>
                      <div className="report-kpi-value">{summaryStats.totalComplaints}</div>
                    </div>
                    <div className="report-kpi-icon metric-icon--blue">
                      <FileSpreadsheet size={22} />
                    </div>
                  </div>
                  <div className="report-kpi-footer">
                    <span className="kpi-trend-badge kpi-trend-badge--info">
                      Live Data
                    </span>
                    <span>{summaryStats.resolvedComplaints} resolved tickets</span>
                  </div>
                </div>

                {/* Resolution Rate */}
                <div className="report-kpi-card">
                  <div className="report-kpi-top">
                    <div>
                      <span className="report-kpi-label">Resolution Rate</span>
                      <div className="report-kpi-value" style={{ color: '#059669' }}>
                        {summaryStats.resolutionRate}%
                      </div>
                    </div>
                    <div className="report-kpi-icon metric-icon--emerald">
                      <CheckCircle2 size={22} />
                    </div>
                  </div>
                  <div className="report-kpi-footer">
                    <span className="kpi-trend-badge kpi-trend-badge--good">
                      {summaryStats.resolutionRate >= 85 ? 'On Target' : 'Monitor SLA'}
                    </span>
                    <span>vs 85.0% campus SLA benchmark</span>
                  </div>
                </div>

                {/* Average Resolution Time */}
                <div className="report-kpi-card">
                  <div className="report-kpi-top">
                    <div>
                      <span className="report-kpi-label">Avg Resolution Time</span>
                      <div className="report-kpi-value" style={{ color: '#2563eb' }}>
                        {summaryStats.avgResolutionHours}h
                      </div>
                    </div>
                    <div className="report-kpi-icon metric-icon--indigo">
                      <Clock size={22} />
                    </div>
                  </div>
                  <div className="report-kpi-footer">
                    <span className="kpi-trend-badge kpi-trend-badge--good">Live Data</span>
                    <span>mean turnaround time</span>
                  </div>
                </div>

                {/* Pending / Unresolved Complaints */}
                <div className="report-kpi-card">
                  <div className="report-kpi-top">
                    <div>
                      <span className="report-kpi-label">Pending Complaints</span>
                      <div className="report-kpi-value" style={{ color: '#d97706' }}>
                        {summaryStats.unresolvedComplaints}
                      </div>
                    </div>
                    <div className="report-kpi-icon metric-icon--amber">
                      <AlertTriangle size={22} />
                    </div>
                  </div>
                  <div className="report-kpi-footer">
                    <span className="kpi-trend-badge kpi-trend-badge--warn">
                      Requires Attention
                    </span>
                    <span>• Active complaints in system</span>
                  </div>
                </div>
              </section>

              {/* Data Availability Notice */}
              <div className="demo-data-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <AlertCircle size={17} />
                  <span>
                    <strong>Live Analytics Data:</strong> Showing real backend API data with status, category and monthly breakdowns.
                  </span>
                </div>
              </div>

              {/* Charts from the live report data */}
              <div className="fx-charts-grid">
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header">
                    <h2 className="fx-chart-card__title">Complaints by Status</h2>
                    <span className="fx-chart-card__sub">{summaryStats.resolutionRate}% resolved</span>
                  </div>
                  <DonutChart
                    title="Complaints by status"
                    centerLabel="Complaints"
                    data={[
                      ['pending', 'Pending', '#f59e0b'],
                      ['approved', 'Approved', '#38bdf8'],
                      ['assigned', 'Assigned', '#2563eb'],
                      ['in-progress', 'In Progress', '#1d4ed8'],
                      ['resolved', 'Resolved', '#059669'],
                      ['rejected', 'Rejected', '#dc2626'],
                    ].map(([key, label, color]) => ({
                      label,
                      color,
                      value: processedData.byStatus?.[key] || 0,
                    }))}
                    emptyText="No complaints reported yet."
                  />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header">
                    <h2 className="fx-chart-card__title">Complaints by Category</h2>
                    <span className="fx-chart-card__sub">Volume</span>
                  </div>
                  <HorizontalBars
                    title="Complaints by category"
                    data={(processedData.categories || []).map((row) => ({
                      label: row.category,
                      value: row.count || 0,
                    }))}
                    emptyText="No category data yet."
                  />
                </div>
                {(processedData.monthly || []).length > 0 && (
                  <div className="fx-chart-card fx-chart-card--wide">
                    <div className="fx-chart-card__header">
                      <h2 className="fx-chart-card__title">Monthly Complaint Volume</h2>
                      <span className="fx-chart-card__sub">Logged per month</span>
                    </div>
                    <BarChart
                      title="Monthly complaint volume"
                      data={processedData.monthly.map((row) => ({
                        label: row.label || row.month || '',
                        value: row.count || 0,
                      }))}
                      emptyText="No monthly data yet."
                    />
                  </div>
                )}
              </div>

              {/* Data Summary */}
              <section className="reports-data-summary">
                <div className="report-panel-card">
                  <div className="report-panel-header">
                    <h2 className="report-panel-title">
                      <BarChart3 size={18} style={{ color: '#2563eb' }} />
                      <span>Data Summary</span>
                    </h2>
                    <span className="report-panel-sub">Live API Integration</span>
                  </div>
                  <div className="report-panel-body">
                    <div className="data-summary-grid">
                      <div className="data-summary-item">
                        <span className="data-summary-label">Categories Tracked</span>
                        <span className="data-summary-value">{processedData.categories.length}</span>
                      </div>
                      <div className="data-summary-item">
                        <span className="data-summary-label">Monthly Data Points</span>
                        <span className="data-summary-value">{processedData.monthly.length}</span>
                      </div>
                      <div className="data-summary-item">
                        <span className="data-summary-label">Active Technicians</span>
                        <span className="data-summary-value">{processedTechnicians.length}</span>
                      </div>
                      <div className="data-summary-item">
                        <span className="data-summary-label">System Users</span>
                        <span className="data-summary-value">{summaryStats.totalUsers}</span>
                      </div>
                    </div>
                    
                    <div className="data-availability-note">
                      <p>
                        <strong>Note:</strong> The reports system is connected to live backend APIs. 
                        Use Export CSV or Download PDF above to save this report.
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default AdminReports
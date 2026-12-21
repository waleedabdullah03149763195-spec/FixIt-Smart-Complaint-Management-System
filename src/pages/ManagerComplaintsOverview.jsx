import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle, Bell, Building2, CheckCircle2, ChevronDown, ClipboardList,
  Clock, Eye, HardHat, LayoutDashboard, Loader2, LogOut, Menu,
  RotateCcw, Search, Shield, X,
} from 'lucide-react'
import { logoutUser } from '../services/authService'
import { getAllComplaints } from '../services/complaintService'
import { BarChart, DonutChart, HorizontalBars } from '../components/Charts'
import { useAuth } from '../context/AuthContext'
import './DepartmentPerformance.css'
import './ManagerComplaintsOverview.css'

const PAGE_SIZE = 10
const STATUSES = ['pending', 'approved', 'assigned', 'in-progress', 'resolved', 'rejected']
const PRIORITIES = ['low', 'medium', 'high', 'urgent']
const STATUS_COLORS = {
  pending: '#f59e0b', approved: '#38bdf8', assigned: '#2563eb',
  'in-progress': '#1d4ed8', resolved: '#059669', rejected: '#dc2626',
}
const PRIORITY_COLORS = { low: '#38bdf8', medium: '#2563eb', high: '#d97706', urgent: '#dc2626' }
const label = (v) => (v || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

function ManagerComplaintsOverview() {
  const { user } = useAuth()
  const displayName = user?.fullName?.trim() || 'Manager'
  const initials = displayName.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [complaints, setComplaints] = useState([])
  const [department, setDepartment] = useState(user?.department || '')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setIsLoading(true); setError('')
        const result = await getAllComplaints()
        if (!alive) return
        setComplaints(Array.isArray(result?.complaints) ? result.complaints : [])
        if (result?.department) setDepartment(result.department)
      } catch (err) {
        if (alive) setError(err?.message || 'Failed to load complaints overview')
      } finally {
        if (alive) setIsLoading(false)
      }
    })()
    return () => { alive = false }
  }, [])

  const stats = useMemo(() => {
    const total = complaints.length
    const resolved = complaints.filter((c) => c.status === 'resolved').length
    const inProgress = complaints.filter((c) => c.status === 'in-progress' || c.status === 'assigned').length
    const pending = complaints.filter((c) => c.status === 'pending' || c.status === 'approved').length
    return {
      total, resolved, inProgress, pending,
      rate: total ? Number(((resolved / total) * 100).toFixed(1)) : 0,
    }
  }, [complaints])

  const categories = useMemo(
    () => [...new Set(complaints.map((c) => c.category).filter(Boolean))].sort(),
    [complaints]
  )

  const charts = useMemo(() => {
    const countBy = (fn) => {
      const map = new Map()
      complaints.forEach((c) => { const k = fn(c); if (k) map.set(k, (map.get(k) || 0) + 1) })
      return [...map.entries()].sort((a, b) => b[1] - a[1])
    }
    const monthly = new Map()
    complaints.forEach((c) => {
      const d = new Date(c.createdAt)
      if (Number.isNaN(d.getTime())) return
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      monthly.set(key, (monthly.get(key) || 0) + 1)
    })
    return {
      category: countBy((c) => c.category).map(([k, v]) => ({ label: k, value: v })),
      priority: PRIORITIES.map((p) => ({
        label: label(p), value: complaints.filter((c) => c.priority === p).length,
        color: PRIORITY_COLORS[p],
      })),
      status: STATUSES.map((s) => ({
        label: label(s), value: complaints.filter((c) => c.status === s).length,
        color: STATUS_COLORS[s],
      })),
      department: countBy((c) => c.createdBy?.department || department || 'Unassigned')
        .map(([k, v]) => ({ label: k, value: v })),
      monthly: [...monthly.entries()].sort().map(([k, v]) => ({ label: k, value: v })),
    }
  }, [complaints, department])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return complaints.filter((c) =>
      (statusFilter === 'all' || c.status === statusFilter) &&
      (priorityFilter === 'all' || c.priority === priorityFilter) &&
      (categoryFilter === 'all' || c.category === categoryFilter) &&
      (!q || [c.title, c.category, c.location, c.id, c.assignedTechnician?.fullName]
        .some((v) => (v || '').toLowerCase().includes(q)))
    )
  }, [complaints, search, statusFilter, priorityFilter, categoryFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const resetFilters = () => {
    setSearch(''); setStatusFilter('all'); setPriorityFilter('all')
    setCategoryFilter('all'); setPage(1)
  }
  const hasFilters = search || statusFilter !== 'all' || priorityFilter !== 'all' || categoryFilter !== 'all'

  const navItem = (to, Icon, text, active = false) => (
    <Link to={to} className={`sidebar-nav__item${active ? ' sidebar-nav__item--active' : ''}`}
      onClick={() => setSidebarOpen(false)}>
      <Icon size={18} /><span>{text}</span>
    </Link>
  )

  return (
    <div className="manager-layout">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />}
      <aside className={`dashboard-sidebar${sidebarOpen ? ' dashboard-sidebar--open' : ''}`} aria-label="Manager navigation sidebar">
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#2563eb' }}>
              <Shield size={19} strokeWidth={2.4} />
            </span>
            <span>FixIt <span className="manager-portal-badge">Manager</span></span>
          </Link>
          <button type="button" className="sidebar-close-btn" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar">
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {navItem('/manager/complaints-overview', LayoutDashboard, 'Manager Dashboard')}
          {navItem('/manager/complaints-overview', ClipboardList, 'Complaints Overview', true)}
          {navItem('/manager/my-technicians', HardHat, 'My Technicians')}
          {navItem('/manager/assign-duties', ClipboardList, 'Assign Duties')}
          {navItem('/manager/department-performance', Building2, 'Department Performance')}
          {navItem('/manager/technician-performance', HardHat, 'Technician Performance')}
          <div className="sidebar-divider" />
          <Link to="/login" className="sidebar-nav__item" onClick={() => { logoutUser(); setSidebarOpen(false) }}>
            <LogOut size={18} /><span>Logout</span>
          </Link>
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar" style={{ background: 'linear-gradient(135deg, #1e7fe0, #1d4ed8)' }}>{initials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{department || 'Operations Manager'}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="manager-main">
        <header className="manager-header-bar">
          <div className="header-left">
            <button type="button" className="mobile-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar menu">
              <Menu size={20} />
            </button>
            <div className="admin-greeting">
              <h1><span>Complaints Overview</span><span className="manager-portal-badge">{department || 'My Department'}</span></h1>
              <p>Complaints from your department only, with live statistics and progress tracking.</p>
            </div>
          </div>
          <div className="admin-header-controls">
            <button type="button" className="header-icon-btn" aria-label="Notifications"><Bell size={18} /></button>
            <div className="profile-menu-container">
              <button type="button" className="profile-menu-trigger"
                onClick={() => setProfileOpen((v) => !v)} aria-expanded={profileOpen}>
                <div className="profile-avatar-thumb" style={{ background: 'linear-gradient(135deg, #1e7fe0, #1d4ed8)' }}>{initials}</div>
                <span className="profile-menu-name">{displayName}</span>
                <ChevronDown size={14} color="#5b6b82" />
              </button>
              {profileOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown__header">
                    <p className="profile-dropdown__name">{displayName}</p>
                    <p className="profile-dropdown__email">{user?.email || ''}</p>
                  </div>
                  <Link to="/manager/settings" className="profile-dropdown__item" onClick={() => setProfileOpen(false)}>
                    <Shield size={15} /><span>Settings</span>
                  </Link>
                  <Link to="/login" className="profile-dropdown__item profile-dropdown__item--danger"
                    onClick={() => { logoutUser(); setProfileOpen(false) }}>
                    <LogOut size={15} /><span>Sign Out</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="manager-content">
          {error && (
            <div className="demo-data-banner" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <AlertCircle size={17} /><span><strong>Error Loading Data:</strong> {error}</span>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="dept-loading-state">
              <Loader2 size={24} className="spinner" /><span>Loading complaints overview...</span>
            </div>
          ) : (
            <>
              <section className="mco-kpi-grid" aria-label="Complaint statistics">
                {[
                  ['Total Complaints', stats.total, ClipboardList, '#2563eb'],
                  ['Resolved Complaints', stats.resolved, CheckCircle2, '#059669'],
                  ['In Progress Complaints', stats.inProgress, Clock, '#1d4ed8'],
                  ['Pending Complaints', stats.pending, AlertCircle, '#d97706'],
                  ['Resolution Rate', `${stats.rate}%`, CheckCircle2, '#0891b2'],
                ].map(([text, value, Icon, color]) => (
                  <div className="dept-perf-kpi-card" key={text}>
                    <div className="dept-perf-kpi-top">
                      <div>
                        <span className="dept-perf-kpi-label">{text}</span>
                        <div className="dept-perf-kpi-value" style={{ color }}>{value}</div>
                      </div>
                      <div className="report-kpi-icon" style={{ background: '#eff6ff', color }}>
                        <Icon size={21} />
                      </div>
                    </div>
                    <div className="dept-perf-kpi-sub">{department || 'Your department'}</div>
                  </div>
                ))}
              </section>

              <div className="fx-charts-grid">
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Complaints by Category</h2></div>
                  <HorizontalBars title="Complaints by category" data={charts.category} emptyText="No complaints yet." />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Complaint Status Distribution</h2></div>
                  <DonutChart title="Complaints by status" data={charts.status} centerLabel="Complaints" emptyText="No complaints yet." />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Complaints by Priority</h2></div>
                  <HorizontalBars title="Complaints by priority" data={charts.priority} emptyText="No complaints yet." />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Department-wise Complaints</h2></div>
                  <HorizontalBars title="Complaints by department" data={charts.department} emptyText="No complaints yet." />
                </div>
                {charts.monthly.length > 0 && (
                  <div className="fx-chart-card fx-chart-card--wide">
                    <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Monthly Complaint Trends</h2></div>
                    <BarChart title="Monthly complaint trends" data={charts.monthly} emptyText="No monthly data." />
                  </div>
                )}
              </div>

              <section className="dept-perf-toolbar" aria-label="Complaint filters">
                <div className="dept-perf-toolbar-left">
                  <div className="admin-search-wrap">
                    <Search size={16} className="admin-search-icon" />
                    <input type="text" className="admin-search-input" placeholder="Search title, location, technician..."
                      value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
                  </div>
                </div>
                <div className="dept-perf-toolbar-right mco-filters">
                  <select className="table-filter-select" value={statusFilter} aria-label="Filter by status"
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
                    <option value="all">All Statuses</option>
                    {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                  </select>
                  <select className="table-filter-select" value={priorityFilter} aria-label="Filter by priority"
                    onChange={(e) => { setPriorityFilter(e.target.value); setPage(1) }}>
                    <option value="all">All Priorities</option>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
                  </select>
                  <select className="table-filter-select" value={categoryFilter} aria-label="Filter by category"
                    onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}>
                    <option value="all">All Categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {hasFilters && (
                    <button type="button" className="btn-clear-filters" onClick={resetFilters}>
                      <RotateCcw size={14} /><span>Reset</span>
                    </button>
                  )}
                </div>
              </section>

              <section className="dept-perf-ranking-table" aria-label="Complaints table">
                <div className="report-panel-header">
                  <h2 className="report-panel-title"><ClipboardList size={18} style={{ color: '#2563eb' }} /><span>Department Complaints</span></h2>
                  <span className="report-panel-sub">Showing {pageRows.length} of {filtered.length} complaints</span>
                </div>
                {filtered.length === 0 ? (
                  <div className="dept-empty-state">
                    <div className="dept-empty-icon" aria-hidden="true"><ClipboardList size={32} /></div>
                    <h3>No Complaints Found</h3>
                    <p>{hasFilters ? 'No complaints match your search and filters.' : 'No complaints have been submitted by your department yet.'}</p>
                    {hasFilters && (
                      <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                        <RotateCcw size={15} /><span>Clear Filters</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="admin-table-container">
                      <table className="admin-table mco-table">
                        <thead><tr>
                          <th>Complaint ID</th><th>Complaint Title</th><th>Category</th>
                          <th>Department</th><th>Priority</th><th>Assigned Technician</th>
                          <th>Status</th><th>Submission Date</th><th>Details</th>
                        </tr></thead>
                        <tbody>
                          {pageRows.map((c) => (
                            <tr key={c.id}>
                              <td title={c.id}>{String(c.id).slice(0, 8)}…</td>
                              <td><span className="table-complaint-title">{c.title}</span></td>
                              <td>{c.category}</td>
                              <td>{c.createdBy?.department || department || '—'}</td>
                              <td><span className="mco-badge" style={{ color: PRIORITY_COLORS[c.priority] }}>{label(c.priority)}</span></td>
                              <td>{c.assignedTechnician?.fullName || 'Unassigned'}</td>
                              <td><span className="mco-badge" style={{ color: STATUS_COLORS[c.status] }}>{label(c.status)}</span></td>
                              <td>{new Date(c.createdAt).toLocaleDateString('en-GB')}</td>
                              <td>
                                <button type="button" className="btn-clear-filters" onClick={() => setSelected(c)}
                                  aria-label={`View details of ${c.title}`}>
                                  <Eye size={14} /><span>View</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mco-pagination">
                      <button type="button" className="btn-clear-filters" disabled={safePage <= 1}
                        onClick={() => setPage(safePage - 1)}>Previous</button>
                      <span>Page {safePage} of {pageCount}</span>
                      <button type="button" className="btn-clear-filters" disabled={safePage >= pageCount}
                        onClick={() => setPage(safePage + 1)}>Next</button>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      {selected && (
        <div className="mco-modal-backdrop" role="dialog" aria-modal="true" aria-label="Complaint details"
          onClick={() => setSelected(null)}>
          <div className="mco-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mco-modal__header">
              <h2>{selected.title}</h2>
              <button type="button" className="sidebar-close-btn" onClick={() => setSelected(null)} aria-label="Close details">
                <X size={18} />
              </button>
            </div>
            <p className="mco-modal__desc">{selected.description}</p>
            <dl className="mco-modal__grid">
              <div><dt>Complaint ID</dt><dd>{selected.id}</dd></div>
              <div><dt>Category</dt><dd>{selected.category}</dd></div>
              <div><dt>Department</dt><dd>{selected.createdBy?.department || department || '—'}</dd></div>
              <div><dt>Location</dt><dd>{selected.location}</dd></div>
              <div><dt>Priority</dt><dd>{label(selected.priority)}</dd></div>
              <div><dt>Status</dt><dd>{label(selected.status)}</dd></div>
              <div><dt>Assigned Technician</dt><dd>{selected.assignedTechnician?.fullName || 'Unassigned'}</dd></div>
              <div><dt>Submitted By</dt><dd>{selected.createdBy?.fullName || '—'}</dd></div>
              <div><dt>Submission Date</dt><dd>{new Date(selected.createdAt).toLocaleString('en-GB')}</dd></div>
              <div><dt>Last Updated</dt><dd>{new Date(selected.updatedAt).toLocaleString('en-GB')}</dd></div>
            </dl>
          </div>
        </div>
      )}
    </div>
  )
}

export default ManagerComplaintsOverview

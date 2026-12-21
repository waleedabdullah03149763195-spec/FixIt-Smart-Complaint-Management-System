import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle, Building2, CheckCircle2, ClipboardList, ClipboardPlus,
  Clock, HardHat, Loader2, Menu, Users,
} from 'lucide-react'
import { getAllComplaints } from '../services/complaintService'
import { DonutChart, HorizontalBars } from '../components/Charts'
import ManagerSidebar from '../components/ManagerSidebar'
import { useAuth } from '../context/AuthContext'
import './DepartmentPerformance.css'
import './ManagerComplaintsOverview.css'

const STATUS_COLORS = {
  pending: '#f59e0b', approved: '#38bdf8', assigned: '#2563eb',
  'in-progress': '#1d4ed8', resolved: '#059669', rejected: '#dc2626',
}
const label = (v) => (v || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const QUICK_LINKS = [
  ['/manager/complaints-overview', ClipboardList, 'Complaints Overview', 'Department complaints, filters and details'],
  ['/manager/my-technicians', Users, 'My Technicians', 'Your team, availability and workloads'],
  ['/manager/assign-duties', ClipboardPlus, 'Assign Duties', 'Assign department complaints to your team'],
  ['/manager/technician-performance', HardHat, 'Technician Performance', 'Team performance and resolution rates'],
  ['/manager/department-performance', Building2, 'Department Performance', 'Department report and export'],
]

function ManagerDashboard() {
  const { user } = useAuth()
  const displayName = user?.fullName?.trim() || 'Manager'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [complaints, setComplaints] = useState([])
  const [department, setDepartment] = useState(user?.department || '')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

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
        if (alive) setError(err?.message || 'Failed to load manager dashboard')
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
    const unassigned = complaints.filter((c) => !c.assignedTechnician && c.status !== 'resolved' && c.status !== 'rejected').length
    return { total, resolved, inProgress, pending, unassigned, rate: total ? Number(((resolved / total) * 100).toFixed(1)) : 0 }
  }, [complaints])

  const statusData = useMemo(() => Object.keys(STATUS_COLORS).map((s) => ({
    label: label(s), color: STATUS_COLORS[s],
    value: complaints.filter((c) => c.status === s).length,
  })), [complaints])

  const categoryData = useMemo(() => {
    const map = new Map()
    complaints.forEach((c) => { if (c.category) map.set(c.category, (map.get(c.category) || 0) + 1) })
    return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }))
  }, [complaints])

  const recent = useMemo(
    () => [...complaints].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 6),
    [complaints]
  )

  return (
    <div className="manager-layout">
      <ManagerSidebar active="Manager Dashboard" open={sidebarOpen}
        onClose={() => setSidebarOpen(false)} user={user} />
      <div className="manager-main">
        <header className="manager-header-bar">
          <div className="header-left">
            <button type="button" className="mobile-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar menu">
              <Menu size={20} />
            </button>
            <div className="admin-greeting">
              <h1><span>Manager Dashboard</span><span className="manager-portal-badge">{department || 'My Department'}</span></h1>
              <p>Welcome, {displayName}. Your department at a glance.</p>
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
              <Loader2 size={24} className="spinner" /><span>Loading manager dashboard...</span>
            </div>
          ) : (
            <>
              <section className="mco-kpi-grid" aria-label="Department statistics">
                {[
                  ['Total Complaints', stats.total, ClipboardList, '#2563eb'],
                  ['Resolved', stats.resolved, CheckCircle2, '#059669'],
                  ['In Progress', stats.inProgress, Clock, '#1d4ed8'],
                  ['Pending', stats.pending, AlertCircle, '#d97706'],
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

              <section aria-label="Quick links" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: '1rem', margin: '1rem 0' }}>
                {QUICK_LINKS.map(([to, Icon, text, sub]) => (
                  <Link key={to} to={to} className="dept-perf-kpi-card" style={{ textDecoration: 'none' }}>
                    <div className="report-kpi-icon" style={{ background: '#eff6ff', color: '#2563eb', marginBottom: '0.6rem' }}>
                      <Icon size={21} />
                    </div>
                    <strong style={{ color: '#0f2a52' }}>{text}</strong>
                    <div className="dept-perf-kpi-sub">{sub}</div>
                  </Link>
                ))}
              </section>

              <div className="fx-charts-grid">
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Complaint Status</h2></div>
                  <DonutChart title="Complaints by status" data={statusData} centerLabel="Complaints" emptyText="No complaints yet." />
                </div>
                <div className="fx-chart-card">
                  <div className="fx-chart-card__header"><h2 className="fx-chart-card__title">Complaints by Category</h2></div>
                  <HorizontalBars title="Complaints by category" data={categoryData} emptyText="No complaints yet." />
                </div>
              </div>

              <section className="dept-perf-ranking-table" aria-label="Recent department complaints">
                <div className="report-panel-header">
                  <h2 className="report-panel-title"><ClipboardList size={18} style={{ color: '#2563eb' }} /><span>Recent Department Complaints</span></h2>
                  <Link to="/manager/complaints-overview" className="report-panel-sub">View all</Link>
                </div>
                {recent.length === 0 ? (
                  <div className="dept-empty-state"><h3>No Complaints Yet</h3>
                    <p>No complaints have been submitted by your department yet.</p></div>
                ) : (
                  <div className="admin-table-container">
                    <table className="admin-table mco-table">
                      <thead><tr><th>Title</th><th>Category</th><th>Priority</th><th>Technician</th><th>Status</th><th>Date</th></tr></thead>
                      <tbody>
                        {recent.map((c) => (
                          <tr key={c.id}>
                            <td><span className="table-complaint-title">{c.title}</span></td>
                            <td>{c.category}</td>
                            <td>{label(c.priority)}</td>
                            <td>{c.assignedTechnician?.fullName || 'Unassigned'}</td>
                            <td><span className="mco-badge" style={{ color: STATUS_COLORS[c.status] }}>{label(c.status)}</span></td>
                            <td>{new Date(c.createdAt).toLocaleDateString('en-GB')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {stats.unassigned > 0 && (
                  <p className="dept-perf-kpi-sub" style={{ marginTop: '0.75rem' }}>
                    {stats.unassigned} complaint(s) still need a technician — <Link to="/manager/assign-duties">Assign Duties</Link>
                  </p>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default ManagerDashboard

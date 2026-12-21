import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, CheckCircle2, ClipboardPlus, Eye, Loader2, Menu,
  RotateCcw, Search, Users, X,
} from 'lucide-react'
import ManagerSidebar from '../components/ManagerSidebar'
import { useAuth } from '../context/AuthContext'
import {
  getAssignmentHistory, getManagerTeam, getManagerTeamMember,
} from '../services/managerService'
import {
  assignTechnician, getAllComplaints, removeTechnicianAssignment,
} from '../services/complaintService'
import './DepartmentPerformance.css'
import './ManagerComplaintsOverview.css'
import './ManagerTeam.css'

const label = (v) => (v || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export default function ManagerTeam({ mode = 'team' }) {
  const { user } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [team, setTeam] = useState([])
  const [complaints, setComplaints] = useState([])
  const [history, setHistory] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [selectedTasks, setSelectedTasks] = useState([])
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const teamResult = await getManagerTeam()
      setTeam(Array.isArray(teamResult?.technicians) ? teamResult.technicians : [])
      if (mode === 'assign') {
        const [complaintResult, historyResult] = await Promise.all([
          getAllComplaints(),
          getAssignmentHistory().catch(() => ({ history: [] })),
        ])
        setComplaints(Array.isArray(complaintResult?.complaints) ? complaintResult.complaints : [])
        setHistory(Array.isArray(historyResult?.history) ? historyResult.history : [])
      }
    } catch (err) {
      setError(err?.message || 'Failed to load your technician team.')
    } finally {
      setIsLoading(false)
    }
  }, [mode])

  useEffect(() => { let alive = true; (async () => { if (alive) await load() })(); return () => { alive = false } }, [load])

  const filteredTeam = useMemo(() => {
    const q = search.trim().toLowerCase()
    return team.filter((t) =>
      (availability === 'all' || t.availability === availability) &&
      (!q || [t.fullName, t.email, t.staffId, t.department]
        .some((v) => (v || '').toLowerCase().includes(q))))
  }, [team, search, availability])

  const assignable = useMemo(() => {
    const q = search.trim().toLowerCase()
    return complaints.filter((c) =>
      !['resolved', 'rejected'].includes(c.status) &&
      (statusFilter === 'all' || c.status === statusFilter) &&
      (!q || [c.title, c.category, c.location, c.assignedTechnician?.fullName]
        .some((v) => (v || '').toLowerCase().includes(q))))
  }, [complaints, search, statusFilter])

  const openDetails = async (tech) => {
    setSelected(tech); setSelectedTasks([])
    try {
      const result = await getManagerTeamMember(tech.id)
      setSelected(result.technician || tech)
      setSelectedTasks(Array.isArray(result.tasks) ? result.tasks : [])
    } catch (err) {
      setError(err?.message || 'Failed to load technician details.')
    }
  }

  const doAssign = async (complaint, technicianId) => {
    setBusyId(complaint.id); setError(''); setNotice('')
    try {
      if (technicianId) {
        await assignTechnician(complaint.id, technicianId)
        const tech = team.find((t) => t.id === technicianId)
        setNotice(`"${complaint.title}" assigned to ${tech?.fullName || 'technician'}.`)
      } else {
        await removeTechnicianAssignment(complaint.id)
        setNotice(`Assignment removed from "${complaint.title}".`)
      }
      await load()
    } catch (err) {
      setError(err?.message || 'Assignment failed.')
    } finally {
      setBusyId('')
    }
  }

  const title = mode === 'assign' ? 'Assign Duties' : 'My Technicians'

  return (
    <div className="manager-layout">
      <ManagerSidebar
        active={title}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
      />
      <main className="manager-main">
        <header className="manager-header-bar">
          <button type="button" className="manager-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar">
            <Menu size={20} />
          </button>
          <div>
            <h1>{title}</h1>
            <p>
              {mode === 'assign'
                ? `Assign ${user?.department || 'department'} complaints to your own team only.`
                : `Technicians reporting to you${user?.staffId ? ` (${user.staffId})` : ''} — ${user?.department || ''}`}
            </p>
          </div>
        </header>

        <div className="manager-content">
          {error && (
            <div className="manager-team-alert manager-team-alert--error" role="alert">
              <AlertCircle size={18} /> {error}
            </div>
          )}
          {notice && (
            <div className="manager-team-alert manager-team-alert--ok" role="status">
              <CheckCircle2 size={18} /> {notice}
            </div>
          )}

          <div className="dept-perf-toolbar">
            <div className="dept-perf-toolbar-left manager-team-search">
              <Search size={16} />
              <input
                type="search"
                placeholder={mode === 'assign' ? 'Search complaints…' : 'Search technicians by name, email or ID…'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search"
              />
            </div>
            <div className="dept-perf-toolbar-right">
              {mode === 'team' ? (
                <select value={availability} onChange={(e) => setAvailability(e.target.value)} aria-label="Availability filter">
                  <option value="all">All availability</option>
                  <option>Available</option><option>Busy</option><option>Unavailable</option>
                </select>
              ) : (
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status filter">
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="assigned">Assigned</option>
                  <option value="in-progress">In Progress</option>
                </select>
              )}
              <button type="button" onClick={() => { setSearch(''); setAvailability('all'); setStatusFilter('all') }}>
                <RotateCcw size={15} /> Reset
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="dept-loading-state"><Loader2 className="spin" size={28} /><p>Loading…</p></div>
          ) : mode === 'team' ? (
            filteredTeam.length === 0 ? (
              <div className="dept-empty-state">
                <Users size={36} className="dept-empty-icon" />
                <h3>No technicians in your team yet</h3>
                <p>Ask the admin to assign technicians to you from Manage Users.</p>
              </div>
            ) : (
              <div className="manager-team-grid">
                {filteredTeam.map((t) => (
                  <article key={t.id} className="manager-team-card">
                    <div className="manager-team-card__head">
                      <div className="sidebar-avatar" style={{ background: 'linear-gradient(135deg,#1e7fe0,#1d4ed8)' }}>
                        {t.fullName.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3>{t.fullName}</h3>
                        <span>{t.staffId || 'No ID'} · {t.department}</span>
                      </div>
                      <span className={`manager-team-badge manager-team-badge--${t.availability.toLowerCase()}`}>
                        {t.availability}
                      </span>
                    </div>
                    <p className="manager-team-email">{t.email}</p>
                    <div className="manager-team-stats">
                      <div><strong>{t.totalTasks}</strong><span>Total</span></div>
                      <div><strong>{t.assignedTasks + t.pendingTasks}</strong><span>Pending</span></div>
                      <div><strong>{t.inProgressTasks}</strong><span>In Progress</span></div>
                      <div><strong>{t.resolvedTasks}</strong><span>Completed</span></div>
                    </div>
                    <p className="manager-team-rate">Resolution rate: {t.resolutionRate}%</p>
                    <button type="button" className="manager-team-btn" onClick={() => openDetails(t)}>
                      <Eye size={15} /> View details
                    </button>
                  </article>
                ))}
              </div>
            )
          ) : (
            <>
              {team.length === 0 && (
                <div className="manager-team-alert manager-team-alert--error">
                  <AlertCircle size={18} /> You have no technicians in your team yet — ask the admin to assign technicians to you.
                </div>
              )}
              {assignable.length === 0 ? (
                <div className="dept-empty-state">
                  <ClipboardPlus size={36} className="dept-empty-icon" />
                  <h3>No assignable complaints</h3>
                  <p>Complaints from your department that still need a technician will appear here.</p>
                </div>
              ) : (
                <div className="manager-team-table-wrap">
                  <table className="dept-perf-ranking-table manager-team-table">
                    <thead>
                      <tr><th>Complaint</th><th>Category</th><th>Priority</th><th>Status</th><th>Assigned To</th><th>Assign Duty</th></tr>
                    </thead>
                    <tbody>
                      {assignable.map((c) => (
                        <tr key={c.id}>
                          <td><strong>{c.title}</strong><span className="manager-team-sub">{c.location}</span></td>
                          <td>{c.category}</td>
                          <td>{label(c.priority)}</td>
                          <td>{label(c.status)}</td>
                          <td>{c.assignedTechnician?.fullName || 'Unassigned'}</td>
                          <td>
                            <div className="manager-team-assign">
                              <select
                                defaultValue=""
                                disabled={busyId === c.id || team.length === 0}
                                aria-label={`Assign ${c.title}`}
                                onChange={(e) => { if (e.target.value) doAssign(c, e.target.value) }}
                              >
                                <option value="">Select technician…</option>
                                {team.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.fullName} ({t.staffId || '—'}) · {t.activeWorkload} active
                                  </option>
                                ))}
                              </select>
                              {c.assignedTechnician && (
                                <button type="button" disabled={busyId === c.id} onClick={() => doAssign(c, null)}>
                                  Unassign
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <section className="report-panel-card manager-team-history">
                <div className="report-panel-header">
                  <div>
                    <h2 className="report-panel-title">Assignment History</h2>
                    <p className="report-panel-sub">Duties you assigned, reassigned or removed.</p>
                  </div>
                </div>
                <div className="report-panel-body">
                  {history.length === 0 ? (
                    <p>No assignments recorded yet.</p>
                  ) : (
                    <ul className="manager-team-history-list">
                      {history.map((h) => (
                        <li key={h.id}>
                          <strong>{label(h.action)}</strong> — {h.complaintTitle}
                          {h.technicianName ? ` → ${h.technicianName}` : ''}
                          <span>{new Date(h.createdAt).toLocaleString()}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {selected && (
        <div className="manager-team-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="manager-team-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Technician details">
            <button type="button" className="manager-team-modal__close" onClick={() => setSelected(null)} aria-label="Close">
              <X size={18} />
            </button>
            <h2>{selected.fullName}</h2>
            <p>{selected.staffId || 'No ID'} · {selected.department} · {selected.availability}</p>
            <p>{selected.email}{selected.phone ? ` · ${selected.phone}` : ''}</p>
            <div className="manager-team-stats">
              <div><strong>{selected.totalTasks}</strong><span>Total</span></div>
              <div><strong>{selected.assignedTasks + selected.pendingTasks}</strong><span>Pending</span></div>
              <div><strong>{selected.inProgressTasks}</strong><span>In Progress</span></div>
              <div><strong>{selected.resolvedTasks}</strong><span>Completed</span></div>
            </div>
            <h3>Tasks</h3>
            {selectedTasks.length === 0 ? <p>No tasks assigned yet.</p> : (
              <ul className="manager-team-history-list">
                {selectedTasks.map((t) => (
                  <li key={t.id}>
                    <strong>{t.title}</strong> — {label(t.status)} · {label(t.priority)}
                    <span>{t.location} · {new Date(t.createdAt).toLocaleDateString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

import { logoutUser } from '../services/authService'
import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { createStaffAccount, listUsers, updateStaffAccount } from '../services/adminService'
import './ManageTechnicians.css'
import { defaultStaffPassword } from '../utils/defaultPassword'
import { emailError, gmailEmailError, nameError, passwordError, phoneError } from '../utils/validation'
import { useAuth } from '../context/AuthContext'

const DEPARTMENTS = [
  'Computer Science & IT',
  'Civil Facilities',
  'Hostel & Residential',
  'Science Laboratories',
  'Central Library',
  'Campus Administration',
]

function ManageManagers() {
  const { user } = useAuth()
  const displayName = user?.fullName?.trim() || 'there'
  const userInitials =
    displayName === 'there'
      ? '?'
      : displayName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [managers, setManagers] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [toastMessage, setToastMessage] = useState(null)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', phone: '', department: DEPARTMENTS[0],
  })
  const [formErrors, setFormErrors] = useState({})

  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', department: DEPARTMENTS[0] })
  const [editErrors, setEditErrors] = useState({})

  useEffect(() => {
    let cancelled = false
    listUsers('manager')
      .then((response) => {
        if (cancelled) return
        setManagers((response?.users || []).map((raw) => ({
          id: raw._id || raw.id || '',
          name: raw.fullName || 'Unknown Manager',
          email: raw.email || '',
          phone: raw.phone || 'Not provided',
          department: raw.department || 'Not assigned',
          staffId: raw.staffId || '',
        })))
      })
      .catch(() => { if (!cancelled) setLoadError('Could not load managers from the server. Please refresh.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [])

  const filteredManagers = useMemo(() => managers.filter((row) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch = !q || row.name.toLowerCase().includes(q) ||
      row.email.toLowerCase().includes(q) || row.staffId.toLowerCase().includes(q) ||
      row.department.toLowerCase().includes(q)
    const matchesDept = departmentFilter === 'All Departments' || row.department === departmentFilter
    return matchesSearch && matchesDept
  }), [managers, searchQuery, departmentFilter])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 8000)
  }

  const handleOpenAddModal = () => {
    setFormData({ name: '', email: '', password: '', phone: '', department: DEPARTMENTS[0] })
    setFormErrors({})
    setAddModalOpen(true)
  }

  const handleSaveNewManager = async (e) => {
    e.preventDefault()
    const errors = {}
    if (nameError(formData.name)) errors.name = nameError(formData.name)
    if (gmailEmailError(formData.email)) errors.email = gmailEmailError(formData.email)
    if (passwordError(formData.password)) errors.password = passwordError(formData.password)
    if (phoneError(formData.phone)) errors.phone = phoneError(formData.phone)
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return }
    try {
      const response = await createStaffAccount({
        fullName: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        role: 'manager',
        department: formData.department,
        phone: formData.phone.trim(),
      })
      const created = response?.user || {}
      setManagers((prev) => [{
        id: created._id || created.id || '',
        name: created.fullName || formData.name,
        email: created.email || formData.email,
        phone: created.phone || formData.phone,
        department: created.department || formData.department,
        staffId: created.staffId || '',
      }, ...prev])
      setAddModalOpen(false)
      showToast('success', `Manager ${created.fullName || formData.name} added — allotted Manager ID: ${created.staffId || ''}. Default password: ${formData.password}`)
    } catch (error) {
      setFormErrors({ submit: error?.message || 'Could not create manager. Please try again.' })
    }
  }

  const handleOpenEdit = (manager) => {
    setEditTarget(manager)
    setEditForm({
      name: manager.name,
      email: manager.email,
      phone: manager.phone === 'Not provided' ? '' : manager.phone,
      department: DEPARTMENTS.includes(manager.department) ? manager.department : DEPARTMENTS[0],
    })
    setEditErrors({})
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    const errors = {}
    if (nameError(editForm.name)) errors.name = nameError(editForm.name)
    const editEmailErr = editForm.email.trim().toLowerCase() === String(editTarget.email || '').toLowerCase()
      ? emailError(editForm.email) : gmailEmailError(editForm.email)
    if (editEmailErr) errors.email = editEmailErr
    if (phoneError(editForm.phone)) errors.phone = phoneError(editForm.phone)
    if (Object.keys(errors).length > 0) { setEditErrors(errors); return }
    try {
      const response = await updateStaffAccount(editTarget.id, {
        fullName: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        department: editForm.department,
      })
      const updated = response?.user || {}
      setManagers((prev) => prev.map((row) => row.id === editTarget.id ? {
        ...row,
        name: updated.fullName || editForm.name,
        email: updated.email || editForm.email,
        phone: updated.phone || editForm.phone,
        department: updated.department || editForm.department,
      } : row))
      setEditTarget(null)
      showToast('success', 'Manager account updated.')
    } catch (error) {
      setEditErrors({ submit: error?.message || 'Could not update manager. Please try again.' })
    }
  }

  const navItems = [
    ['/admin/dashboard', LayoutDashboard, 'Dashboard'],
    ['/admin/complaints', FileText, 'Manage Complaints'],
    ['/admin/technicians', HardHat, 'Manage Technicians'],
    ['/admin/managers', Users, 'Manage Managers'],
    ['/admin/users', Users, 'Manage Users'],
    ['/admin/departments', Building2, 'Manage Departments'],
    ['/admin/reports', BarChart3, 'Reports & Analytics'],
    ['/admin/feedback', MessageSquare, 'Manage Feedback'],
  ]

  const staffFormFields = (values, setValues, errors, { withPassword }) => (
    <div className="modal-form-grid">
      <div className="modal-form-group">
        <label className="modal-label"><span>Full Name *</span></label>
        <input
          type="text"
          className={`modal-input ${errors.name ? 'modal-input--error' : ''}`}
          placeholder="e.g. Sarah Ahmed"
          value={values.name}
          autoComplete="off"
          onChange={(e) => setValues(withPassword
            ? { ...values, name: e.target.value, password: defaultStaffPassword(e.target.value) }
            : { ...values, name: e.target.value })}
        />
        {errors.name && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{errors.name}</span>}
      </div>
      <div className="modal-form-group">
        <label className="modal-label"><span>Campus Email *</span></label>
        <input
          type="email"
          className={`modal-input ${errors.email ? 'modal-input--error' : ''}`}
          placeholder="Manager ki apni email likhein"
          value={values.email}
          autoComplete="off"
          name="staff-email"
          readOnly
          onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
          onChange={(e) => setValues({ ...values, email: e.target.value })}
        />
        {errors.email && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{errors.email}</span>}
      </div>
      {withPassword && (
        <div className="modal-form-group">
          <label className="modal-label"><span>Initial Password *</span></label>
          <input
            type="text"
            className={`modal-input ${errors.password ? 'modal-input--error' : ''}`}
            placeholder="Auto: first name + 1234"
            value={values.password}
            readOnly
            autoComplete="off"
            name="staff-initial-password"
          />
          <span style={{ fontSize: '0.74rem', color: '#5b6b82' }}>
            Default password: <strong>{values.password || 'first name + 1234'}</strong> — they can change it in Settings after signing in.
          </span>
          {errors.password && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{errors.password}</span>}
        </div>
      )}
      <div className="modal-form-group">
        <label className="modal-label"><span>Phone Number *</span></label>
        <input
          type="tel"
          className={`modal-input ${errors.phone ? 'modal-input--error' : ''}`}
          placeholder="03XX-XXXXXXX (11 digits)"
          value={values.phone}
          autoComplete="off"
          onChange={(e) => setValues({ ...values, phone: e.target.value })}
        />
        {errors.phone && <span style={{ fontSize: '0.74rem', color: '#dc2626' }}>{errors.phone}</span>}
      </div>
      <div className="modal-form-group">
        <label className="modal-label"><span>Department</span></label>
        <select
          className="modal-input"
          value={values.department}
          onChange={(e) => setValues({ ...values, department: e.target.value })}
        >
          {DEPARTMENTS.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
        </select>
      </div>
    </div>
  )

  return (
    <div className="manage-tech-layout">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Admin navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#1e7fe0' }}>
              <ShieldCheck size={20} strokeWidth={2.4} />
            </span>
            <span>FixIt <span className="admin-portal-badge">Admin</span></span>
          </Link>
          <button type="button" className="sidebar-close-btn" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar">
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {navItems.map(([to, Icon, label]) => (
            <Link
              key={to}
              to={to}
              className={`sidebar-nav__item ${to === '/admin/managers' ? 'sidebar-nav__item--active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          ))}
          <div className="sidebar-divider" />
          <Link to="/admin/settings" className="sidebar-nav__item" onClick={() => setSidebarOpen(false)}>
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
            <div className="sidebar-avatar" style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}>
              {userInitials}
            </div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="manage-tech-main">
        <header className="manage-tech-header-bar">
          <div className="header-left">
            <button type="button" className="mobile-menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar menu">
              <Menu size={20} />
            </button>
            <div>
              <h1 className="admin-greeting">
                Manage Managers{' '}
                <span className="admin-portal-badge">{managers.length} MANAGERS</span>
              </h1>
              <p style={{ color: '#5b6b82', fontSize: '0.86rem' }}>
                Department managers directory — add, edit and view manager accounts.
              </p>
            </div>
          </div>
          <div className="admin-header-controls">
            <button type="button" className="btn-add-tech" onClick={handleOpenAddModal}>
              <Plus size={16} /> Add Manager
            </button>
            <button type="button" className="header-icon-btn" aria-label="Notifications">
              <Bell size={18} />
            </button>
            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
              >
                <div className="profile-avatar-thumb" style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}>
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
                  <Link to="/admin/dashboard" className="profile-dropdown__item" onClick={() => setProfileDropdownOpen(false)}>
                    <LayoutDashboard size={15} /> Dashboard
                  </Link>
                  <Link to="/login" className="profile-dropdown__item profile-dropdown__item--danger" onClick={() => logoutUser()}>
                    <LogOut size={15} /> Logout
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="manage-tech-content">
          {toastMessage && (
            <div className="admin-toast admin-toast--success" role="status">
              <CheckCircle2 size={16} /> {toastMessage.text}
              <button type="button" className="profile-toast-close" onClick={() => setToastMessage(null)} aria-label="Dismiss">
                <X size={14} />
              </button>
            </div>
          )}
          {loadError && <div className="admin-error-banner" role="alert">{loadError}</div>}

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            <div className="tech-stat-card">
              <span>TOTAL MANAGERS</span>
              <strong style={{ fontSize: '1.6rem' }}>{managers.length}</strong>
            </div>
            <div className="tech-stat-card">
              <span>DEPARTMENTS COVERED</span>
              <strong style={{ fontSize: '1.6rem' }}>{new Set(managers.map((m) => m.department)).size}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            <div className="users-search-wrap" style={{ flex: '1 1 280px' }}>
              <Search size={16} className="users-search-icon" />
              <input
                type="text"
                className="users-search-input"
                placeholder="Search by name, Manager ID, or department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              className="filter-select"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
            >
              {['All Departments', ...DEPARTMENTS].map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {isLoading ? (
            <p style={{ textAlign: 'center', color: '#5b6b82', padding: '3rem 1rem' }}>Loading managers...</p>
          ) : filteredManagers.length === 0 ? (
            <div style={{ background: '#ffffff', border: '1px solid var(--border)', borderRadius: '16px', padding: '4rem 1.5rem', textAlign: 'center' }}>
              <Users size={36} style={{ color: '#94a3b8', margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>No managers found</h3>
              <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: '0.25rem' }}>
                Add a manager with the Add Manager button above.
              </p>
            </div>
          ) : (
            <div className="tech-grid-view">
              {filteredManagers.map((manager) => (
                <div key={manager.id} className="tech-card">
                  <div>
                    <div className="tech-card__top">
                      <div className="tech-profile-left">
                        <div className="tech-avatar-circle">
                          {manager.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="tech-name">{manager.name}</h3>
                          <span className="tech-id-badge">{manager.staffId || manager.id}</span>
                        </div>
                      </div>
                    </div>
                    <div className="tech-card__info" style={{ marginTop: '1rem' }}>
                      <div className="tech-info-row">
                        <Building2 size={14} color="#5b6b82" />
                        <span>{manager.department}</span>
                      </div>
                      <div className="tech-info-row">
                        <Mail size={14} color="#5b6b82" />
                        <span style={{ fontSize: '0.8rem', color: 'var(--slate)' }}>{manager.email}</span>
                      </div>
                      <div className="tech-info-row">
                        <Phone size={14} color="#5b6b82" />
                        <span style={{ fontSize: '0.8rem', color: 'var(--slate)' }}>{manager.phone}</span>
                      </div>
                    </div>
                  </div>
                  <div className="tech-card__actions">
                    <button
                      type="button"
                      className="btn-tech-card-action btn-tech-card-assign"
                      onClick={() => handleOpenEdit(manager)}
                    >
                      <Pencil size={15} /> Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {addModalOpen && (
        <div className="modal-backdrop" onClick={() => setAddModalOpen(false)}>
          <form className="assign-modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveNewManager} noValidate>
            <div className="modal-header">
              <h3>Add New Manager</h3>
              <button type="button" onClick={() => setAddModalOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '1rem' }}>
                No Manager ID to type — the system will allot one automatically (e.g. MGR-1001)
                and show it to you after creation. Managers never have a Student ID.
              </p>
              {staffFormFields(formData, setFormData, formErrors, { withPassword: true })}
              {formErrors.submit && <p style={{ fontSize: '0.84rem', color: '#dc2626' }} role="alert">{formErrors.submit}</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-settings-cancel" onClick={() => setAddModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn-settings-save">Add Manager</button>
            </div>
          </form>
        </div>
      )}

      {editTarget && (
        <div className="modal-backdrop" onClick={() => setEditTarget(null)}>
          <form className="assign-modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveEdit} noValidate>
            <div className="modal-header">
              <h3>Edit Manager — {editTarget.staffId}</h3>
              <button type="button" onClick={() => setEditTarget(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="modal-body">
              {staffFormFields(editForm, setEditForm, editErrors, { withPassword: false })}
              {editErrors.submit && <p style={{ fontSize: '0.84rem', color: '#dc2626' }} role="alert">{editErrors.submit}</p>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-settings-cancel" onClick={() => setEditTarget(null)}>Cancel</button>
              <button type="submit" className="btn-settings-save">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default ManageManagers

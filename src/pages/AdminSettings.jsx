import { logoutUser } from '../services/authService'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileText,
  Globe,
  HardHat,
  Info,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import './AdminSettings.css'
import { useAuth } from '../context/AuthContext'

// Default Admin System Preferences (Demo Frontend State)
const DEFAULT_ADMIN_SETTINGS = {
  // 1. General System Settings
  appName: 'FixIt – Smart Campus Maintenance',
  supportEmail: 'support@campus-facilities.edu',
  systemDescription:
    'Centralized campus complaint management, technician dispatch, and preventive maintenance tracking portal for students, faculty, and facility operations teams.',

  // 2. Complaint Settings
  priorityLevels: ['Urgent', 'High', 'Medium', 'Low'],
  defaultComplaintStatus: 'Pending',
  complaintCategories: [
    'Electrical',
    'Plumbing',
    'IT Support',
    'Civil Maintenance',
    'Cleaning',
    'General Maintenance',
  ],

  // 3. Notification Preferences
  emailAlertsEnabled: true,
  inAppBannerAlerts: true,
  assignmentNotifications: true,
  resolutionNotifications: true,
  lowRatingAlerts: true,

  // 4. User Management Preferences
  allowPublicRegistration: true,
  accountApprovalMode: 'auto_edu', // 'auto_edu' | 'manual_admin' | 'invite_only'

  // 5. Appearance
  themePreference: 'light', // 'light' | 'dark' | 'system'
  compactTableView: false,
}

const ALL_PRIORITY_OPTIONS = [
  { name: 'Urgent', color: '#dc2626', hint: 'Critical safety or power outages' },
  { name: 'High', color: '#f59e0b', hint: 'Major classroom or lab disruption' },
  { name: 'Medium', color: '#2563eb', hint: 'Standard facility repair request' },
  { name: 'Low', color: '#64748b', hint: 'Minor cosmetic or scheduled task' },
]

const STATUS_OPTIONS = ['Pending', 'In Review', 'Assigned']

function AdminSettings() {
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
  const [activeSection, setActiveSection] = useState('all') // 'all' | 'general' | 'complaints' | 'notifications' | 'users' | 'appearance'

  // Saved vs Working Settings state
  const [savedSettings, setSavedSettings] = useState(DEFAULT_ADMIN_SETTINGS)
  const [settings, setSettings] = useState(DEFAULT_ADMIN_SETTINGS)
  const [newCategoryInput, setNewCategoryInput] = useState('')
  const [errors, setErrors] = useState({})
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4500)
  }

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings]
  )

  const isDefaultState = useMemo(
    () => JSON.stringify(settings) === JSON.stringify(DEFAULT_ADMIN_SETTINGS),
    [settings]
  )

  // Field update helpers
  const updateField = (field, value) => {
    setSettings((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  const togglePriorityLevel = (level) => {
    setSettings((prev) => {
      const exists = prev.priorityLevels.includes(level)
      const next = exists
        ? prev.priorityLevels.filter((p) => p !== level)
        : [...prev.priorityLevels, level]
      return { ...prev, priorityLevels: next }
    })
    if (errors.priorityLevels) {
      setErrors((prev) => ({ ...prev, priorityLevels: '' }))
    }
  }

  const handleAddCategory = () => {
    const trimmed = newCategoryInput.trim()
    if (!trimmed) {
      setErrors((prev) => ({
        ...prev,
        newCategory: 'Enter a category name before adding.',
      }))
      return
    }
    const exists = settings.complaintCategories.some(
      (cat) => cat.toLowerCase() === trimmed.toLowerCase()
    )
    if (exists) {
      setErrors((prev) => ({
        ...prev,
        newCategory: 'This complaint category already exists.',
      }))
      return
    }

    setSettings((prev) => ({
      ...prev,
      complaintCategories: [...prev.complaintCategories, trimmed],
    }))
    setNewCategoryInput('')
    setErrors((prev) => ({ ...prev, newCategory: '', complaintCategories: '' }))
  }

  const handleRemoveCategory = (categoryToRemove) => {
    setSettings((prev) => ({
      ...prev,
      complaintCategories: prev.complaintCategories.filter(
        (cat) => cat !== categoryToRemove
      ),
    }))
  }

  // Validation
  const validateSettings = () => {
    const nextErrors = {}

    if (!settings.appName.trim()) {
      nextErrors.appName = 'Application name is required.'
    } else if (settings.appName.trim().length < 3) {
      nextErrors.appName = 'Application name must be at least 3 characters.'
    }

    if (!settings.supportEmail.trim()) {
      nextErrors.supportEmail = 'Support email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.supportEmail.trim())) {
      nextErrors.supportEmail = 'Enter a valid support email address.'
    }

    if (!settings.systemDescription.trim()) {
      nextErrors.systemDescription = 'System description cannot be empty.'
    } else if (settings.systemDescription.trim().length < 15) {
      nextErrors.systemDescription = 'System description must be at least 15 characters.'
    }

    if (settings.priorityLevels.length === 0) {
      nextErrors.priorityLevels = 'Select at least one active complaint priority level.'
    }

    if (settings.complaintCategories.length === 0) {
      nextErrors.complaintCategories = 'Keep at least one complaint category configured.'
    }

    return nextErrors
  }

  // Save handler (demo React state only)
  const handleSave = (event) => {
    event.preventDefault()
    const nextErrors = validateSettings()

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setActiveSection('all')
      showToast(
        'error',
        'Please fix the highlighted configuration errors before saving.'
      )
      return
    }

    setErrors({})
    setSavedSettings(settings)
    showToast(
      'success',
      'Demo admin preferences saved in frontend state. No backend or real security settings were modified.'
    )
  }

  // Cancel handler (revert to last saved snapshot)
  const handleCancel = () => {
    setSettings(savedSettings)
    setErrors({})
    setNewCategoryInput('')
    showToast('info', 'Unsaved edits discarded. Reverted to last saved demo settings.')
  }

  // Reset handler (restore system defaults)
  const handleReset = () => {
    setSettings(DEFAULT_ADMIN_SETTINGS)
    setErrors({})
    setNewCategoryInput('')
    showToast('info', 'Form restored to default FixIt demo configuration. Click Save to apply.')
  }

  const showSection = (sectionKey) =>
    activeSection === 'all' || activeSection === sectionKey

  return (
    <div
      className={`admin-settings-layout ${
        settings.themePreference === 'dark' ? 'admin-settings-layout--dark-preview' : ''
      }`}
    >
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Admin Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Admin navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#0284c7' }}>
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
            className="sidebar-nav__item"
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
            className="sidebar-nav__item sidebar-nav__item--active"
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
              style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
            >{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Admin Settings Content
          ==================================================================== */}
      <div className="admin-settings-main">
        {/* Top Header Bar */}
        <header className="admin-settings-header-bar">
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
                <span>System Settings</span>
                <span className="admin-portal-badge">Demo Config</span>
              </h1>
              <p>
                Configure portal display preferences, complaint defaults, notifications, and UI theme.
              </p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast('info', 'All admin settings run purely in frontend demo state.')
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
                  style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)' }}
                >
                  EV
                </div>
                <span className="profile-menu-name">Admin Eleanor</span>
                <ChevronDown size={14} color="#64748b" />
              </button>

              {profileDropdownOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown__header">
                    <p className="profile-dropdown__name">{displayName}</p>
                    <p className="profile-dropdown__email">{savedSettings.supportEmail}</p>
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
                    to="/admin/reports"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <BarChart3 size={15} />
                    <span>Reports & Analytics</span>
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

        {/* Settings Form Workspace */}
        <main className="admin-settings-content">
          {/* Demo Mode Transparency Banner */}
          <div className="admin-settings-demo-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Info size={17} />
              <span>
                <strong>Frontend Demo Mode:</strong> Changes made here update local React state
                only. No backend server, email gateway, or production security configuration is modified.
              </span>
            </div>
          </div>

          {/* Toast Feedback Banner */}
          {toastMessage && (
            <div
              className={`admin-toast admin-toast--${toastMessage.type === 'error' ? 'info' : toastMessage.type}`}
              style={
                toastMessage.type === 'error'
                  ? {
                      background: '#fef2f2',
                      borderColor: '#fecaca',
                      color: '#b91c1c',
                    }
                  : undefined
              }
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

          {/* Quick Section Filter Tabs */}
          <div className="admin-settings-tabs" role="tablist" aria-label="Settings categories">
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'all'}
              className={`admin-settings-tab-btn ${
                activeSection === 'all' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('all')}
            >
              <Sliders size={15} />
              <span>All Sections</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'general'}
              className={`admin-settings-tab-btn ${
                activeSection === 'general' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('general')}
            >
              <Globe size={15} />
              <span>General</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'complaints'}
              className={`admin-settings-tab-btn ${
                activeSection === 'complaints' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('complaints')}
            >
              <ClipboardList size={15} />
              <span>Complaints</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'notifications'}
              className={`admin-settings-tab-btn ${
                activeSection === 'notifications' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('notifications')}
            >
              <Bell size={15} />
              <span>Notifications</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'users'}
              className={`admin-settings-tab-btn ${
                activeSection === 'users' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('users')}
            >
              <UserCheck size={15} />
              <span>User Management</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'appearance'}
              className={`admin-settings-tab-btn ${
                activeSection === 'appearance' ? 'admin-settings-tab-btn--active' : ''
              }`}
              onClick={() => setActiveSection('appearance')}
            >
              <Palette size={15} />
              <span>Appearance</span>
            </button>
          </div>

          <form onSubmit={handleSave} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* ==============================================================
                1. General System Settings
                ============================================================== */}
            {showSection('general') && (
              <section className="admin-settings-card" aria-label="General System Settings">
                <div className="admin-settings-card__header">
                  <div>
                    <h2 className="admin-settings-card__title">
                      <Globe size={18} style={{ color: '#2563eb' }} />
                      <span>1. General System Settings</span>
                    </h2>
                    <p className="admin-settings-card__desc">
                      Customize application identity, public support contact display, and portal summary.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  <div className="admin-settings-grid">
                    <div className="admin-settings-field">
                      <label htmlFor="appName" className="admin-settings-label">
                        Application Name <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        id="appName"
                        type="text"
                        className={`admin-settings-input ${
                          errors.appName ? 'admin-settings-input--error' : ''
                        }`}
                        value={settings.appName}
                        onChange={(e) => updateField('appName', e.target.value)}
                        placeholder="e.g., FixIt – Smart Campus Maintenance"
                      />
                      {errors.appName ? (
                        <span className="admin-settings-error-text">{errors.appName}</span>
                      ) : (
                        <span className="admin-settings-hint">
                          Shown in browser titles, headers, and printed operations reports.
                        </span>
                      )}
                    </div>

                    <div className="admin-settings-field">
                      <label htmlFor="supportEmail" className="admin-settings-label">
                        <Mail size={14} />
                        <span>Support Email Display</span>
                        <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        id="supportEmail"
                        type="email"
                        className={`admin-settings-input ${
                          errors.supportEmail ? 'admin-settings-input--error' : ''
                        }`}
                        value={settings.supportEmail}
                        onChange={(e) => updateField('supportEmail', e.target.value)}
                        placeholder="support@campus-facilities.edu"
                      />
                      {errors.supportEmail ? (
                        <span className="admin-settings-error-text">{errors.supportEmail}</span>
                      ) : (
                        <span className="admin-settings-hint">
                          Displayed to students on Contact & Help pages (demo display only).
                        </span>
                      )}
                    </div>

                    <div className="admin-settings-field admin-settings-field--full">
                      <label htmlFor="systemDescription" className="admin-settings-label">
                        System Description <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <textarea
                        id="systemDescription"
                        className={`admin-settings-textarea ${
                          errors.systemDescription ? 'admin-settings-input--error' : ''
                        }`}
                        value={settings.systemDescription}
                        onChange={(e) => updateField('systemDescription', e.target.value)}
                      />
                      {errors.systemDescription && (
                        <span className="admin-settings-error-text">
                          {errors.systemDescription}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==============================================================
                2. Complaint Settings
                ============================================================== */}
            {showSection('complaints') && (
              <section className="admin-settings-card" aria-label="Complaint Settings">
                <div className="admin-settings-card__header">
                  <div>
                    <h2 className="admin-settings-card__title">
                      <ClipboardList size={18} style={{ color: '#7c3aed' }} />
                      <span>2. Complaint Settings</span>
                    </h2>
                    <p className="admin-settings-card__desc">
                      Manage active priority tiers, initial intake status, and maintenance categories.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  {/* Available Priority Levels */}
                  <div className="admin-settings-field">
                    <span className="admin-settings-label">
                      Available Priority Levels <span style={{ color: '#dc2626' }}>*</span>
                    </span>
                    <div className="chip-selector-grid">
                      {ALL_PRIORITY_OPTIONS.map((option) => {
                        const active = settings.priorityLevels.includes(option.name)
                        return (
                          <button
                            key={option.name}
                            type="button"
                            className={`priority-toggle-pill ${
                              active ? 'priority-toggle-pill--active' : ''
                            }`}
                            onClick={() => togglePriorityLevel(option.name)}
                            aria-pressed={active}
                            title={option.hint}
                          >
                            <span
                              style={{
                                width: 9,
                                height: 9,
                                borderRadius: '50%',
                                background: option.color,
                              }}
                            />
                            <span>{option.name}</span>
                            {active && <Check size={14} />}
                          </button>
                        )
                      })}
                    </div>
                    {errors.priorityLevels ? (
                      <span className="admin-settings-error-text">{errors.priorityLevels}</span>
                    ) : (
                      <span className="admin-settings-hint">
                        Click priority chips to enable or disable them in complaint submission forms.
                      </span>
                    )}
                  </div>

                  {/* Default Complaint Status */}
                  <div className="admin-settings-grid">
                    <div className="admin-settings-field">
                      <label htmlFor="defaultComplaintStatus" className="admin-settings-label">
                        Default Complaint Status
                      </label>
                      <select
                        id="defaultComplaintStatus"
                        className="admin-settings-select"
                        value={settings.defaultComplaintStatus}
                        onChange={(e) =>
                          updateField('defaultComplaintStatus', e.target.value)
                        }
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <span className="admin-settings-hint">
                        Initial workflow state assigned when a user submits a new complaint.
                      </span>
                    </div>
                  </div>

                  {/* Complaint Categories */}
                  <div className="admin-settings-field">
                    <span className="admin-settings-label">
                      Complaint Categories ({settings.complaintCategories.length}){' '}
                      <span style={{ color: '#dc2626' }}>*</span>
                    </span>
                    <div className="category-tags-list">
                      {settings.complaintCategories.map((cat) => (
                        <span key={cat} className="category-chip">
                          <span>{cat}</span>
                          <button
                            type="button"
                            className="category-chip-remove"
                            onClick={() => handleRemoveCategory(cat)}
                            aria-label={`Remove ${cat} category`}
                            title={`Remove ${cat}`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="category-add-row">
                      <input
                        type="text"
                        className={`admin-settings-input ${
                          errors.newCategory ? 'admin-settings-input--error' : ''
                        }`}
                        placeholder="Add new category (e.g., HVAC & Cooling)"
                        value={newCategoryInput}
                        onChange={(e) => {
                          setNewCategoryInput(e.target.value)
                          if (errors.newCategory) {
                            setErrors((prev) => ({ ...prev, newCategory: '' }))
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn-admin-secondary"
                        onClick={handleAddCategory}
                      >
                        <Plus size={15} />
                        <span>Add Category</span>
                      </button>
                    </div>
                    {errors.newCategory && (
                      <span className="admin-settings-error-text">{errors.newCategory}</span>
                    )}
                    {errors.complaintCategories && (
                      <span className="admin-settings-error-text">
                        {errors.complaintCategories}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* ==============================================================
                3. Notification Preferences
                ============================================================== */}
            {showSection('notifications') && (
              <section className="admin-settings-card" aria-label="Notification Preferences">
                <div className="admin-settings-card__header">
                  <div>
                    <h2 className="admin-settings-card__title">
                      <Bell size={18} style={{ color: '#d97706' }} />
                      <span>3. Notification Preferences</span>
                    </h2>
                    <p className="admin-settings-card__desc">
                      Control frontend demo alert triggers for ticket dispatches, completions, and feedback.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  <div className="toggle-items-list">
                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">Demo Email Digest Alerts</span>
                        <span className="toggle-item-desc">
                          Simulate automated summary notifications for admin supervisors (no real emails sent).
                        </span>
                      </div>
                      <label className="switch-control" aria-label="Demo Email Digest Alerts">
                        <input
                          type="checkbox"
                          checked={settings.emailAlertsEnabled}
                          onChange={(e) =>
                            updateField('emailAlertsEnabled', e.target.checked)
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">
                          In-App Toast & Banner Notifications
                        </span>
                        <span className="toggle-item-desc">
                          Show live confirmation banners inside the Admin Dashboard on ticket actions.
                        </span>
                      </div>
                      <label
                        className="switch-control"
                        aria-label="In-App Toast & Banner Notifications"
                      >
                        <input
                          type="checkbox"
                          checked={settings.inAppBannerAlerts}
                          onChange={(e) =>
                            updateField('inAppBannerAlerts', e.target.checked)
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">
                          Complaint Assignment Notification Preference
                        </span>
                        <span className="toggle-item-desc">
                          Trigger demo dispatch alerts whenever a technician is assigned or reassigned.
                        </span>
                      </div>
                      <label
                        className="switch-control"
                        aria-label="Complaint Assignment Notification Preference"
                      >
                        <input
                          type="checkbox"
                          checked={settings.assignmentNotifications}
                          onChange={(e) =>
                            updateField('assignmentNotifications', e.target.checked)
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">
                          Resolution Notification Preference
                        </span>
                        <span className="toggle-item-desc">
                          Notify complaint submitters and prompt for feedback when status reaches Resolved.
                        </span>
                      </div>
                      <label
                        className="switch-control"
                        aria-label="Resolution Notification Preference"
                      >
                        <input
                          type="checkbox"
                          checked={settings.resolutionNotifications}
                          onChange={(e) =>
                            updateField('resolutionNotifications', e.target.checked)
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>

                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">
                          Low-Rating Feedback Escalation Alerts
                        </span>
                        <span className="toggle-item-desc">
                          Highlight 1-star and 2-star reviews immediately in the Manage Feedback queue.
                        </span>
                      </div>
                      <label
                        className="switch-control"
                        aria-label="Low-Rating Feedback Escalation Alerts"
                      >
                        <input
                          type="checkbox"
                          checked={settings.lowRatingAlerts}
                          onChange={(e) =>
                            updateField('lowRatingAlerts', e.target.checked)
                          }
                        />
                        <span className="switch-slider" />
                      </label>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==============================================================
                4. User Management Preferences
                ============================================================== */}
            {showSection('users') && (
              <section className="admin-settings-card" aria-label="User Management Preferences">
                <div className="admin-settings-card__header">
                  <div>
                    <h2 className="admin-settings-card__title">
                      <UserCheck size={18} style={{ color: '#059669' }} />
                      <span>4. User Management Preferences</span>
                    </h2>
                    <p className="admin-settings-card__desc">
                      Frontend demo controls for public student sign-ups and account activation workflow.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  <div className="toggle-item">
                    <div className="toggle-item-info">
                      <span className="toggle-item-title">
                        Public Registration Availability
                      </span>
                      <span className="toggle-item-desc">
                        Enable or pause self-service student account registration on the /register demo page.
                      </span>
                    </div>
                    <label
                      className="switch-control"
                      aria-label="Public Registration Availability"
                    >
                      <input
                        type="checkbox"
                        checked={settings.allowPublicRegistration}
                        onChange={(e) =>
                          updateField('allowPublicRegistration', e.target.checked)
                        }
                      />
                      <span className="switch-slider" />
                    </label>
                  </div>

                  <div className="admin-settings-grid">
                    <div className="admin-settings-field">
                      <label htmlFor="accountApprovalMode" className="admin-settings-label">
                        Account Approval Preference
                      </label>
                      <select
                        id="accountApprovalMode"
                        className="admin-settings-select"
                        value={settings.accountApprovalMode}
                        onChange={(e) =>
                          updateField('accountApprovalMode', e.target.value)
                        }
                      >
                        <option value="auto_edu">
                          Auto-Approve Verified Campus (.edu) Emails
                        </option>
                        <option value="manual_admin">
                          Require Manual Admin Review Before Activation
                        </option>
                        <option value="invite_only">
                          Department Roster Pre-Approval Only
                        </option>
                      </select>
                      <span className="admin-settings-hint">
                        Demo workflow setting — does not enforce backend access control.
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==============================================================
                5. Appearance
                ============================================================== */}
            {showSection('appearance') && (
              <section className="admin-settings-card" aria-label="Appearance Preferences">
                <div className="admin-settings-card__header">
                  <div>
                    <h2 className="admin-settings-card__title">
                      <Palette size={18} style={{ color: '#0284c7' }} />
                      <span>5. Appearance</span>
                    </h2>
                    <p className="admin-settings-card__desc">
                      Choose admin console color theme and table spacing preferences.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  <div className="admin-settings-field">
                    <span className="admin-settings-label">Theme Preference</span>
                    <div className="theme-selector-grid">
                      <button
                        type="button"
                        className={`theme-card ${
                          settings.themePreference === 'light' ? 'theme-card--active' : ''
                        }`}
                        onClick={() => updateField('themePreference', 'light')}
                      >
                        <div className="theme-card-preview theme-card-preview--light">
                          <div className="preview-bar-1" />
                          <div className="preview-bar-2" />
                          <div className="preview-bar-3" />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--navy)' }}>
                            <Sun size={15} />
                            Light Mode
                          </strong>
                          {settings.themePreference === 'light' && (
                            <CheckCircle2 size={16} color="#2563eb" />
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`theme-card ${
                          settings.themePreference === 'dark' ? 'theme-card--active' : ''
                        }`}
                        onClick={() => updateField('themePreference', 'dark')}
                      >
                        <div className="theme-card-preview theme-card-preview--dark">
                          <div className="preview-bar-1" />
                          <div className="preview-bar-2" />
                          <div className="preview-bar-3" />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--navy)' }}>
                            <Moon size={15} />
                            Dark Shell
                          </strong>
                          {settings.themePreference === 'dark' && (
                            <CheckCircle2 size={16} color="#2563eb" />
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`theme-card ${
                          settings.themePreference === 'system' ? 'theme-card--active' : ''
                        }`}
                        onClick={() => updateField('themePreference', 'system')}
                      >
                        <div className="theme-card-preview theme-card-preview--system">
                          <div className="preview-bar-1" />
                          <div className="preview-bar-2" />
                          <div className="preview-bar-3" />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--navy)' }}>
                            <Monitor size={15} />
                            System Sync
                          </strong>
                          {settings.themePreference === 'system' && (
                            <CheckCircle2 size={16} color="#2563eb" />
                          )}
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="toggle-item">
                    <div className="toggle-item-info">
                      <span className="toggle-item-title">Compact Data Tables</span>
                      <span className="toggle-item-desc">
                        Preference for denser row padding across Complaints, Users, and Feedback tables.
                      </span>
                    </div>
                    <label className="switch-control" aria-label="Compact Data Tables">
                      <input
                        type="checkbox"
                        checked={settings.compactTableView}
                        onChange={(e) =>
                          updateField('compactTableView', e.target.checked)
                        }
                      />
                      <span className="switch-slider" />
                    </label>
                  </div>
                </div>
              </section>
            )}

            {/* ==============================================================
                Sticky Action Footer (Save / Reset / Cancel)
                ============================================================== */}
            <div className="admin-settings-action-bar">
              <div>
                {hasUnsavedChanges ? (
                  <span className="dirty-indicator">
                    <AlertCircle size={14} />
                    Unsaved changes in demo form
                  </span>
                ) : (
                  <span className="synced-indicator">
                    <CheckCircle2 size={15} />
                    All demo preferences up to date
                  </span>
                )}
              </div>

              <div className="admin-settings-action-btns">
                <button
                  type="button"
                  className="btn-admin-secondary"
                  onClick={handleCancel}
                  disabled={!hasUnsavedChanges}
                >
                  <X size={15} />
                  <span>Cancel</span>
                </button>

                <button
                  type="button"
                  className="btn-admin-secondary"
                  onClick={handleReset}
                  disabled={isDefaultState}
                >
                  <RotateCcw size={15} />
                  <span>Reset</span>
                </button>

                <button type="submit" className="btn-admin-primary">
                  <Save size={15} />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

export default AdminSettings

import { logoutUser } from '../services/authService'
import { useEffect, useMemo, useState } from 'react'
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
import { emailError } from '../utils/validation'
import { getSystemSettings, saveSystemSettings } from '../services/settingsService'
import { getContactMessages } from '../services/contactService'

// Built-in defaults. Saved settings from the server (GET /api/settings)
// are merged over these on load; Save/Reset write back (PUT /api/settings).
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
  { name: 'Low', color: '#5b6b82', hint: 'Minor cosmetic or scheduled task' },
]

const STATUS_OPTIONS = ['Pending', 'In Review', 'Assigned']

// Merge stored settings over the defaults, keeping only values whose
// type matches the default (so a stale/foreign stored shape can never
// break the form, e.g. appName.trim() on a non-string).
function mergeWithDefaults(stored) {
  const merged = { ...DEFAULT_ADMIN_SETTINGS }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return merged
  for (const [key, defaultValue] of Object.entries(DEFAULT_ADMIN_SETTINGS)) {
    const value = stored[key]
    if (value === undefined) continue
    if (Array.isArray(defaultValue)) {
      if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
        merged[key] = value
      }
    } else if (typeof value === typeof defaultValue) {
      merged[key] = value
    }
  }
  return merged
}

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

  // Working settings state, loaded from the server on mount and saved
  // back with PUT /api/settings. `savedSettings` is the last state the
  // server confirmed, so the unsaved-changes indicator stays truthful.
  const [settings, setSettings] = useState(DEFAULT_ADMIN_SETTINGS)
  const [savedSettings, setSavedSettings] = useState(DEFAULT_ADMIN_SETTINGS)
  const [isLoadingSettings, setIsLoadingSettings] = useState(true)
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [newCategoryInput, setNewCategoryInput] = useState('')
  const [errors, setErrors] = useState({})
  const [toastMessage, setToastMessage] = useState(null)

  // Contact page messages (admin inbox, GET /api/contact)
  const [contactMessages, setContactMessages] = useState([])
  const [isLoadingContact, setIsLoadingContact] = useState(true)
  const [contactError, setContactError] = useState('')

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4500)
  }

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings]
  )

  const isDefaultState = useMemo(
    () =>
      JSON.stringify(settings) === JSON.stringify(DEFAULT_ADMIN_SETTINGS) &&
      JSON.stringify(savedSettings) === JSON.stringify(DEFAULT_ADMIN_SETTINGS),
    [settings, savedSettings]
  )

  // Load saved settings + contact messages on mount.
  useEffect(() => {
    let cancelled = false
    const loadSettings = async () => {
      try {
        const response = await getSystemSettings()
        if (cancelled) return
        const merged = mergeWithDefaults(response?.settings)
        setSettings(merged)
        setSavedSettings(merged)
      } catch (err) {
        if (!cancelled) {
          showToast(
            'error',
            err.message || 'Could not load saved system settings. Showing defaults.'
          )
        }
      } finally {
        if (!cancelled) setIsLoadingSettings(false)
      }
    }
    const loadContactMessages = async () => {
      try {
        const response = await getContactMessages()
        if (!cancelled) {
          setContactMessages(Array.isArray(response?.messages) ? response.messages : [])
        }
      } catch (err) {
        if (!cancelled) {
          setContactError(err.message || 'Could not load contact messages.')
        }
      } finally {
        if (!cancelled) setIsLoadingContact(false)
      }
    }
    loadSettings()
    loadContactMessages()
    return () => {
      cancelled = true
    }
  }, [])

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
    if (trimmed.length < 3) {
      setErrors((prev) => ({
        ...prev,
        newCategory: 'Enter a complete category name (at least 3 characters).',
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

  const validateSettings = (candidate) => {
    const nextErrors = {}
    if (candidate.appName.trim().length < 3) nextErrors.appName = 'App name must be at least 3 characters.'
    if (emailError(candidate.supportEmail)) nextErrors.supportEmail = emailError(candidate.supportEmail)
    if (!Array.isArray(candidate.priorityLevels) || candidate.priorityLevels.length === 0) {
      nextErrors.priorityLevels = 'Select at least one priority level.'
    }
    if (!Array.isArray(candidate.complaintCategories) || candidate.complaintCategories.length === 0) {
      nextErrors.complaintCategories = 'Keep at least one complaint category.'
    }
    return nextErrors
  }

  // Save — real API call (PUT /api/settings).
  const handleSave = async (event) => {
    event.preventDefault()
    if (isSavingSettings || isLoadingSettings) return
    const nextErrors = validateSettings(settings)
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return }
    setIsSavingSettings(true)
    try {
      const response = await saveSystemSettings(settings)
      const saved = mergeWithDefaults(response?.settings || settings)
      setSettings(saved)
      setSavedSettings(saved)
      setErrors({})
      showToast('success', 'System settings saved successfully.')
    } catch (err) {
      showToast('error', err.message || 'Failed to save system settings. Please try again.')
    } finally {
      setIsSavingSettings(false)
    }
  }

  // Reset handler (restore defaults and save them to the server)
  const handleReset = async () => {
    if (isSavingSettings || isLoadingSettings) return
    setSettings(DEFAULT_ADMIN_SETTINGS)
    setErrors({})
    setNewCategoryInput('')
    setIsSavingSettings(true)
    try {
      const response = await saveSystemSettings(DEFAULT_ADMIN_SETTINGS)
      const saved = mergeWithDefaults(response?.settings || DEFAULT_ADMIN_SETTINGS)
      setSettings(saved)
      setSavedSettings(saved)
      showToast('success', 'Settings reset to defaults and saved.')
    } catch (err) {
      showToast(
        'error',
        err.message || 'Reset values are shown but could not be saved. Press Save Changes to retry.'
      )
    } finally {
      setIsSavingSettings(false)
    }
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
              style={{ background: 'linear-gradient(135deg, #1e7fe0, #2563eb)' }}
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
              </h1>
              <p>
                Configure portal display preferences, complaint defaults, notifications, and UI theme.
              </p>
            </div>
          </div>

          <div className="admin-header-controls">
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
          {/* Saved-on-server Banner */}
          <div className="admin-settings-demo-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Info size={17} />
              <span>
                {isLoadingSettings ? (
                  <strong>Loading your saved system settings...</strong>
                ) : (
                  <>
                    <strong>System settings are saved on the server.</strong>{' '}
                    Your saved values load automatically when you open this page — press
                    Save Changes after editing.
                  </>
                )}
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
                          Displayed to students on Contact & Help pages.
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
                      <ClipboardList size={18} style={{ color: '#1e7fe0' }} />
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
                      Control alert triggers for ticket dispatches, completions, and feedback.
                    </p>
                  </div>
                </div>

                <div className="admin-settings-card__body">
                  <div className="toggle-items-list">
                    <div className="toggle-item">
                      <div className="toggle-item-info">
                        <span className="toggle-item-title">Email Digest Alerts</span>
                        <span className="toggle-item-desc">
                          Automated summary notifications for admin supervisors.
                        </span>
                      </div>
                      <label className="switch-control" aria-label="Email Digest Alerts">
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
                          Trigger dispatch alerts whenever a technician is assigned or reassigned.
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
                      Controls for public student sign-ups and account activation workflow.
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
                        Enable or pause self-service student account registration on the /register page.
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
                        Saved with your system settings when you press Save Changes.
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
                      <Palette size={18} style={{ color: '#1e7fe0' }} />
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
                Sticky Action Footer
                ============================================================== */}
            <div className="admin-settings-action-bar">
              <div>
                {hasUnsavedChanges ? (
                  <span className="dirty-indicator">
                    <AlertCircle size={14} />
                    You have unsaved changes — press Save Changes to store them.
                  </span>
                ) : (
                  <span className="synced-indicator">
                    <CheckCircle2 size={15} />
                    All settings are saved on the server.
                  </span>
                )}
              </div>

              <div className="admin-settings-action-btns">
                <button
                  type="button"
                  className="btn-admin-secondary"
                  onClick={handleReset}
                  disabled={isDefaultState || isSavingSettings || isLoadingSettings}
                >
                  <RotateCcw size={15} />
                  <span>Reset</span>
                </button>

                <button
                  type="submit"
                  className="btn-admin-primary"
                  disabled={isSavingSettings || isLoadingSettings}
                >
                  <Save size={15} />
                  <span>{isSavingSettings ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* ==============================================================
              Contact Messages (public Contact page submissions)
              ============================================================== */}
          <section
            className="admin-settings-card"
            aria-label="Contact Messages"
            style={{ marginTop: '1.5rem' }}
          >
            <div className="admin-settings-card__header">
              <div>
                <h2 className="admin-settings-card__title">
                  <Mail size={18} style={{ color: '#1e7fe0' }} />
                  <span>Contact Messages ({contactMessages.length})</span>
                </h2>
                <p className="admin-settings-card__desc">
                  Messages submitted from the public Contact page, newest first.
                </p>
              </div>
            </div>
            <div className="admin-settings-card__body">
              {isLoadingContact ? (
                <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
                  Loading contact messages...
                </p>
              ) : contactError ? (
                <p style={{ fontSize: '0.88rem', color: '#b91c1c' }}>{contactError}</p>
              ) : contactMessages.length === 0 ? (
                <p style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
                  No contact messages yet. Messages sent from the Contact page will appear here.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {contactMessages.map((msg) => (
                    <article
                      key={msg.id}
                      style={{
                        border: '1px solid #dbe7f5',
                        borderRadius: '10px',
                        padding: '0.85rem 1rem',
                        background: '#f8fbff',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '1rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong style={{ color: 'var(--navy)', fontSize: '0.92rem' }}>
                          {msg.subject}
                        </strong>
                        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                          {msg.createdAt
                            ? new Date(msg.createdAt).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.82rem', color: 'var(--muted)', margin: '0.25rem 0' }}>
                        {msg.fullName} • {msg.email}
                      </p>
                      <p
                        style={{
                          fontSize: '0.88rem',
                          color: 'var(--slate)',
                          margin: 0,
                          lineHeight: 1.5,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {msg.message}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

export default AdminSettings

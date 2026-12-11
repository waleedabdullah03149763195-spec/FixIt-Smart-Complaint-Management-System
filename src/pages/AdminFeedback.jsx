import { logoutUser } from '../services/authService'
import { useMemo, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  HardHat,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Star,
  StickyNote,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react'
import { getAllFeedback } from '../services/feedbackService'
import './AdminFeedback.css'
import { useAuth } from '../context/AuthContext'

// Helper function to normalize admin feedback data for UI
function normalizeAdminFeedbackForUI(raw) {
  if (!raw || typeof raw !== 'object') return null
  const createdAt = raw.createdAt ? new Date(raw.createdAt) : null
  const submittedDate = raw.createdAt || ''
  const displayDate =
    createdAt && !Number.isNaN(createdAt.getTime())
      ? createdAt.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : ''

  return {
    ...raw,
    id: raw._id || raw.id,
    userName: raw.user?.fullName || 'User',
    userEmail: raw.user?.email || '',
    complaintId: raw.complaint?._id || raw.complaint || 'CMP-XXXX',
    complaintTitle: raw.complaint?.title || 'Resolved Complaint',
    department: raw.complaint?.category || raw.complaint?.department || 'Campus Facilities',
    technician: raw.technicianName || (raw.complaint?.assignedTechnician?.fullName || 'Technician'),
    rating: raw.rating || 0,
    serviceQuality: raw.serviceQuality || raw.rating || 0,
    responseTime: raw.responseTime || raw.rating || 0,
    technicianBehavior: raw.technicianBehavior || raw.rating || 0,
    comment: raw.comments || '',
    suggestion: raw.suggestion || '',
    submittedDate,
    displayDate,
    reviewed: raw.adminNote && raw.adminNote.trim().length > 0 ? true : false,
    adminNote: raw.adminNote || '',
  }
}

const DEPARTMENTS = [
  'All',
  'Electrical',
  'Plumbing',
  'IT Support',
  'Civil Maintenance',
  'Cleaning',
  'General Maintenance',
]

const ITEMS_PER_PAGE = 5

function AdminFeedback() {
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

  const [feedbackList, setFeedbackList] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [ratingFilter, setRatingFilter] = useState('All')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [dateFilter, setDateFilter] = useState('All')
  const [reviewFilter, setReviewFilter] = useState('All')
  const [currentPage, setCurrentPage] = useState(1)

  // View / Admin Notes Modal state
  const [selectedFeedback, setSelectedFeedback] = useState(null)
  const [draftAdminNote, setDraftAdminNote] = useState('')

  // Fetch feedback data
  useEffect(() => {
    const fetchFeedback = async () => {
      try {
        setIsLoading(true)
        setError('')
        const result = await getAllFeedback()
        
        if (result?.feedback && Array.isArray(result.feedback)) {
          const feedbackItems = result.feedback
            .map(normalizeAdminFeedbackForUI)
            .filter(feedback => feedback !== null)
          
          setFeedbackList(feedbackItems)
        } else {
          setFeedbackList([])
        }
      } catch (err) {
        console.error('Error fetching feedback:', err)
        setError(err?.message || 'Failed to load feedback data')
        setFeedbackList([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchFeedback()
  }, [])

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4000)
  }

  // Summary Metrics
  const stats = useMemo(() => {
    const totalReviews = feedbackList.length
    const avgRating =
      totalReviews > 0
        ? (feedbackList.reduce((acc, item) => acc + item.rating, 0) / totalReviews).toFixed(1)
        : '0.0'
    const positiveCount = feedbackList.filter((item) => item.rating >= 4).length
    const positivePct =
      totalReviews > 0 ? Math.round((positiveCount / totalReviews) * 100) : 0
    const lowRatingCount = feedbackList.filter((item) => item.rating <= 2).length
    const unreviewedLowCount = feedbackList.filter(
      (item) => item.rating <= 2 && !item.reviewed
    ).length
    const pendingReviewCount = feedbackList.filter((item) => !item.reviewed).length

    return {
      totalReviews,
      avgRating,
      positiveCount,
      positivePct,
      lowRatingCount,
      unreviewedLowCount,
      pendingReviewCount,
    }
  }, [feedbackList])

  // Filtered Feedback Records
  const filteredFeedbacks = useMemo(() => {
    return feedbackList.filter((item) => {
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        item.userName.toLowerCase().includes(q) ||
        item.complaintId.toLowerCase().includes(q) ||
        item.technician.toLowerCase().includes(q) ||
        item.comment.toLowerCase().includes(q)

      const matchesRating =
        ratingFilter === 'All' ||
        (ratingFilter === 'Low' && item.rating <= 2) ||
        (ratingFilter === 'Positive' && item.rating >= 4) ||
        String(item.rating) === ratingFilter

      const matchesDept =
        departmentFilter === 'All' || item.department === departmentFilter

      // Date filtering based on real dates
      let matchesDate = true
      if (dateFilter !== 'All' && item.submittedDate) {
        const feedbackDate = new Date(item.submittedDate)
        const now = new Date()
        
        if (dateFilter === '7d') {
          const sevenDaysAgo = new Date(now.setDate(now.getDate() - 7))
          matchesDate = feedbackDate >= sevenDaysAgo
        } else if (dateFilter === '30d') {
          const thirtyDaysAgo = new Date(now.setDate(now.getDate() - 30))
          matchesDate = feedbackDate >= thirtyDaysAgo
        } else if (dateFilter === 'Nov2026') {
          matchesDate = feedbackDate.getMonth() === 10 && feedbackDate.getFullYear() === 2026 // Nov is month 10 (0-indexed)
        } else if (dateFilter === 'Oct2026') {
          matchesDate = feedbackDate.getMonth() === 9 && feedbackDate.getFullYear() === 2026 // Oct is month 9
        }
      }

      const matchesReview =
        reviewFilter === 'All' ||
        (reviewFilter === 'Reviewed' && item.reviewed) ||
        (reviewFilter === 'Pending' && !item.reviewed)

      return (
        matchesSearch &&
        matchesRating &&
        matchesDept &&
        matchesDate &&
        matchesReview
      )
    })
  }, [
    feedbackList,
    searchQuery,
    ratingFilter,
    departmentFilter,
    dateFilter,
    reviewFilter,
  ])

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredFeedbacks.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedFeedbacks = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE
    return filteredFeedbacks.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredFeedbacks, safePage])

  const hasActiveFilters =
    searchQuery !== '' ||
    ratingFilter !== 'All' ||
    departmentFilter !== 'All' ||
    dateFilter !== 'All' ||
    reviewFilter !== 'All'

  const handleResetFilters = () => {
    setSearchQuery('')
    setRatingFilter('All')
    setDepartmentFilter('All')
    setDateFilter('All')
    setReviewFilter('All')
    setCurrentPage(1)
  }

  // Open full feedback modal
  const handleOpenModal = (item) => {
    setSelectedFeedback(item)
    setDraftAdminNote(item.adminNote || '')
  }

  // Toggle Reviewed Status
  const handleToggleReviewed = (item) => {
    const nextStatus = !item.reviewed
    setFeedbackList((prev) =>
      prev.map((fb) => (fb.id === item.id ? { ...fb, reviewed: nextStatus } : fb))
    )
    if (selectedFeedback && selectedFeedback.id === item.id) {
      setSelectedFeedback((prev) => ({ ...prev, reviewed: nextStatus }))
    }
    showToast(
      'success',
      nextStatus
        ? `Feedback for ${item.complaintId} marked as reviewed.`
        : `Feedback for ${item.complaintId} moved back to Pending Review.`
    )
  }

  // Save internal admin note (and optionally mark reviewed)
  const handleSaveAdminNote = (markAsReviewed = false) => {
    if (!selectedFeedback) return
    const trimmedNote = draftAdminNote.trim()

    setFeedbackList((prev) =>
      prev.map((fb) =>
        fb.id === selectedFeedback.id
          ? {
              ...fb,
              adminNote: trimmedNote,
              reviewed: markAsReviewed ? true : fb.reviewed,
            }
          : fb
      )
    )

    setSelectedFeedback((prev) => ({
      ...prev,
      adminNote: trimmedNote,
      reviewed: markAsReviewed ? true : prev.reviewed,
    }))

    showToast(
      'success',
      markAsReviewed
        ? `Internal note saved & ${selectedFeedback.complaintId} marked as reviewed.`
        : `Internal admin note saved for ${selectedFeedback.complaintId}.`
    )
  }

  const renderStars = (rating) => {
    const isLow = rating <= 2
    return (
      <div className="star-rating-row" aria-label={`${rating} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={15}
            fill={star <= rating ? (isLow ? '#ef4444' : '#f59e0b') : 'none'}
            color={star <= rating ? (isLow ? '#ef4444' : '#f59e0b') : '#cbd5e1'}
          />
        ))}
        <span
          style={{
            marginLeft: '0.35rem',
            fontWeight: 700,
            fontSize: '0.82rem',
            color: isLow ? '#b91c1c' : 'var(--navy)',
          }}
        >
          {rating}.0
        </span>
      </div>
    )
  }

  return (
    <div className="admin-feedback-layout">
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
            className="sidebar-nav__item sidebar-nav__item--active"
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
          Main Feedback Management Workspace
          ==================================================================== */}
      <div className="admin-feedback-main">
        {/* Top Header Bar */}
        <header className="feedback-admin-header-bar">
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
                <span>Manage User Feedback</span>
                <span className="admin-portal-badge">
                  {stats.pendingReviewCount} Pending Review
                </span>
              </h1>
              <p>
                Audit user service ratings, investigate low-rating alerts, and log supervisor notes.
              </p>
            </div>
          </div>

          <div className="admin-header-controls">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() =>
                showToast(
                  'info',
                  `${stats.unreviewedLowCount} unreviewed low-rating feedback item(s) need attention.`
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

        {/* Main Content */}
        <main className="feedback-admin-content">
          {/* Toast Notification */}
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

          {/* ================================================================
              1. Summary Cards
              ================================================================ */}
          <section className="feedback-stats-grid" aria-label="Feedback summary metrics">
            {/* Average Rating */}
            <div className="feedback-stat-card">
              <div className="feedback-stat-top">
                <div>
                  <span className="feedback-stat-label">Average Rating</span>
                  <div className="feedback-stat-value">
                    <span>{stats.avgRating}</span>
                    <small>/ 5.0</small>
                  </div>
                </div>
                <div className="feedback-stat-icon metric-icon--amber">
                  <Star size={21} fill="#d97706" />
                </div>
              </div>
              <div className="feedback-stat-footer">
                <span>Across all technician & facility repairs</span>
              </div>
            </div>

            {/* Total Reviews */}
            <div className="feedback-stat-card">
              <div className="feedback-stat-top">
                <div>
                  <span className="feedback-stat-label">Total Reviews</span>
                  <div className="feedback-stat-value">{stats.totalReviews}</div>
                </div>
                <div className="feedback-stat-icon metric-icon--blue">
                  <MessageSquare size={21} />
                </div>
              </div>
              <div className="feedback-stat-footer">
                <strong style={{ color: 'var(--navy)' }}>{stats.pendingReviewCount}</strong>
                <span>awaiting supervisor review</span>
              </div>
            </div>

            {/* Positive Feedback */}
            <div className="feedback-stat-card">
              <div className="feedback-stat-top">
                <div>
                  <span className="feedback-stat-label">Positive Feedback</span>
                  <div className="feedback-stat-value" style={{ color: '#059669' }}>
                    {stats.positivePct}%
                  </div>
                </div>
                <div className="feedback-stat-icon metric-icon--emerald">
                  <ThumbsUp size={21} />
                </div>
              </div>
              <div className="feedback-stat-footer">
                <strong style={{ color: '#059669' }}>{stats.positiveCount}</strong>
                <span>reviews rated 4★ or 5★</span>
              </div>
            </div>

            {/* Low-Rating Alerts */}
            <div className="feedback-stat-card feedback-stat-card--alert">
              <div className="feedback-stat-top">
                <div>
                  <span className="feedback-stat-label">Low-Rating Alerts</span>
                  <div className="feedback-stat-value" style={{ color: '#dc2626' }}>
                    {stats.lowRatingCount}
                  </div>
                </div>
                <div
                  className="feedback-stat-icon"
                  style={{ background: '#fee2e2', color: '#dc2626' }}
                >
                  <AlertTriangle size={21} />
                </div>
              </div>
              <div className="feedback-stat-footer">
                <strong style={{ color: '#dc2626' }}>{stats.unreviewedLowCount} unreviewed</strong>
                <span>rated 1★–2★ (highlighted below)</span>
              </div>
            </div>
          </section>

          {/* ================================================================
              2. Search & Filter Toolbar
              ================================================================ */}
          <section className="feedback-toolbar-card" aria-label="Search and filter feedback">
            <div className="feedback-toolbar-left">
              <div className="admin-search-wrap">
                <Search size={16} className="admin-search-icon" />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Search by user name, complaint ID, or technician..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                />
              </div>
            </div>

            <div className="feedback-toolbar-right">
              <select
                className="table-filter-select"
                value={ratingFilter}
                onChange={(e) => {
                  setRatingFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by rating"
              >
                <option value="All">All Ratings</option>
                <option value="Positive">Positive (4–5 ★)</option>
                <option value="Low">Low Rating Alert (1–2 ★)</option>
                <option value="5">5 Stars Only</option>
                <option value="4">4 Stars Only</option>
                <option value="3">3 Stars Only</option>
                <option value="2">2 Stars Only</option>
                <option value="1">1 Star Only</option>
              </select>

              <select
                className="table-filter-select"
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by department"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept === 'All' ? 'All Departments' : dept}
                  </option>
                ))}
              </select>

              <select
                className="table-filter-select"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by date"
              >
                <option value="All">All Dates</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="Nov2026">November 2026</option>
                <option value="Oct2026">October 2026</option>
              </select>

              <select
                className="table-filter-select"
                value={reviewFilter}
                onChange={(e) => {
                  setReviewFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by review status"
              >
                <option value="All">All Status</option>
                <option value="Pending">Pending Review</option>
                <option value="Reviewed">Reviewed</option>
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
              3. Feedback Directory (Desktop Table + Mobile Cards + Empty State)
              ================================================================ */}
          <section className="feedback-table-card" aria-label="Submitted feedback directory">
            {filteredFeedbacks.length === 0 ? (
              <div className="feedback-empty-state">
                <div className="feedback-empty-icon">
                  <MessageSquare size={26} />
                </div>
                <h3>No Feedback Records Match</h3>
                <p>
                  No submitted reviews matched your current search or filter settings. Clear active
                  filters to view all campus feedback records.
                </p>
                <button
                  type="button"
                  className="btn-report-primary"
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={15} />
                  <span>Clear All Filters</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="feedback-table-container">
                  <table className="admin-feedback-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Complaint ID</th>
                        <th>Department & Tech</th>
                        <th>Rating</th>
                        <th>Comment</th>
                        <th>Submitted</th>
                        <th>Review Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedFeedbacks.map((item) => {
                        const isLow = item.rating <= 2
                        return (
                          <tr
                            key={item.id}
                            className={isLow ? 'feedback-row--low' : undefined}
                          >
                            <td>
                              <span className="user-name-title">{item.userName}</span>
                              <span className="user-email-sub">{item.userEmail}</span>
                            </td>

                            <td>
                              <span className="student-id-code">{item.complaintId}</span>
                            </td>

                            <td>
                              <span className="table-complaint-title">{item.department}</span>
                              <span className="table-complaint-loc">Tech: {item.technician}</span>
                            </td>

                            <td>
                              <div className="rating-badge-wrap">
                                {renderStars(item.rating)}
                                {isLow && (
                                  <span className="low-rating-tag">
                                    <AlertTriangle size={11} />
                                    Low Rating
                                  </span>
                                )}
                              </div>
                            </td>

                            <td>
                              <p className="feedback-comment-excerpt" title={item.comment}>
                                {item.comment}
                              </p>
                              {item.adminNote && (
                                <span className="feedback-note-indicator">
                                  <StickyNote size={11} />
                                  Admin note added
                                </span>
                              )}
                            </td>

                            <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                              {item.displayDate}
                            </td>

                            <td>
                              <span
                                className={`review-status-badge ${
                                  item.reviewed
                                    ? 'review-status-badge--reviewed'
                                    : 'review-status-badge--pending'
                                }`}
                              >
                                {item.reviewed ? (
                                  <>
                                    <CheckCircle2 size={12} />
                                    Reviewed
                                  </>
                                ) : (
                                  'Pending Review'
                                )}
                              </span>
                            </td>

                            <td>
                              <div className="feedback-actions-group">
                                <button
                                  type="button"
                                  className="btn-feedback-action"
                                  onClick={() => handleOpenModal(item)}
                                  title="View full feedback and internal notes"
                                >
                                  <Eye size={14} />
                                  <span>View</span>
                                </button>

                                {!item.reviewed && (
                                  <button
                                    type="button"
                                    className="btn-feedback-action btn-feedback-action--mark"
                                    onClick={() => handleToggleReviewed(item)}
                                    title="Mark feedback as reviewed"
                                  >
                                    <Check size={14} />
                                    <span>Mark Reviewed</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View */}
                <div className="feedback-mobile-cards">
                  {paginatedFeedbacks.map((item) => {
                    const isLow = item.rating <= 2
                    return (
                      <div
                        key={item.id}
                        className={`feedback-mobile-card ${
                          isLow ? 'feedback-mobile-card--low' : ''
                        }`}
                      >
                        <div className="feedback-mobile-head">
                          <div>
                            <span className="user-name-title">{item.userName}</span>
                            <span className="student-id-code" style={{ marginTop: 4, display: 'inline-block' }}>
                              {item.complaintId}
                            </span>
                          </div>
                          <span
                            className={`review-status-badge ${
                              item.reviewed
                                ? 'review-status-badge--reviewed'
                                : 'review-status-badge--pending'
                            }`}
                          >
                            {item.reviewed ? 'Reviewed' : 'Pending Review'}
                          </span>
                        </div>

                        <div className="rating-badge-wrap">
                          {renderStars(item.rating)}
                          {isLow && (
                            <span className="low-rating-tag">
                              <AlertTriangle size={11} />
                              Low Rating Alert
                            </span>
                          )}
                        </div>

                        <p className="feedback-comment-excerpt">{item.comment}</p>

                        <div className="feedback-mobile-meta">
                          <span>
                            Dept: <strong>{item.department}</strong>
                          </span>
                          <span>
                            Tech: <strong>{item.technician}</strong>
                          </span>
                          <span>
                            Date: <strong>{item.displayDate}</strong>
                          </span>
                          {item.adminNote && (
                            <span style={{ color: '#1d4ed8', fontWeight: 600 }}>
                              Has Admin Note
                            </span>
                          )}
                        </div>

                        <div className="feedback-mobile-footer">
                          <button
                            type="button"
                            className="btn-feedback-action"
                            onClick={() => handleOpenModal(item)}
                          >
                            <Eye size={14} />
                            <span>View Details</span>
                          </button>

                          {!item.reviewed && (
                            <button
                              type="button"
                              className="btn-feedback-action btn-feedback-action--mark"
                              onClick={() => handleToggleReviewed(item)}
                            >
                              <Check size={14} />
                              <span>Mark Reviewed</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Pagination Bar */}
                <div className="feedback-pagination-bar">
                  <span className="pagination-info">
                    Showing {(safePage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(safePage * ITEMS_PER_PAGE, filteredFeedbacks.length)} of{' '}
                    {filteredFeedbacks.length} feedback record(s)
                  </span>

                  <div className="pagination-controls">
                    <button
                      type="button"
                      className="page-btn"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safePage === 1}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={15} />
                    </button>

                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={`page-btn ${safePage === pageNum ? 'page-btn--active' : ''}`}
                        onClick={() => setCurrentPage(pageNum)}
                      >
                        {pageNum}
                      </button>
                    ))}

                    <button
                      type="button"
                      className="page-btn"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage === totalPages}
                      aria-label="Next page"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </main>
      </div>

      {/* ====================================================================
          View Full Feedback & Internal Admin Notes Modal
          ==================================================================== */}
      {selectedFeedback && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedFeedback(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedbackModalTitle"
        >
          <div className="feedback-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="feedbackModalTitle">Feedback Details • {selectedFeedback.id}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  Submitted on {selectedFeedback.displayDate}
                </span>
              </div>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setSelectedFeedback(null)}
                aria-label="Close feedback details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {/* Top Hero with Rating & Low-Rating Flag */}
              <div
                className={`feedback-modal-hero ${
                  selectedFeedback.rating <= 2 ? 'feedback-modal-hero--low' : ''
                }`}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="student-id-code">{selectedFeedback.complaintId}</span>
                    {selectedFeedback.rating <= 2 && (
                      <span className="low-rating-tag">
                        <AlertTriangle size={11} />
                        Low-Rating Escalation
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontWeight: 700,
                      color: 'var(--navy)',
                      marginTop: '0.35rem',
                      fontSize: '0.96rem',
                    }}
                  >
                    {selectedFeedback.complaintTitle}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  {renderStars(selectedFeedback.rating)}
                  <div style={{ marginTop: '0.35rem' }}>
                    <span
                      className={`review-status-badge ${
                        selectedFeedback.reviewed
                          ? 'review-status-badge--reviewed'
                          : 'review-status-badge--pending'
                      }`}
                    >
                      {selectedFeedback.reviewed ? 'Reviewed' : 'Pending Review'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="user-details-grid">
                <div className="user-detail-tile">
                  <label>Submitted By</label>
                  <span>{selectedFeedback.userName}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Student Email</label>
                  <span>{selectedFeedback.userEmail}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Department</label>
                  <span>{selectedFeedback.department}</span>
                </div>
                <div className="user-detail-tile">
                  <label>Assigned Technician</label>
                  <span>{selectedFeedback.technician}</span>
                </div>
              </div>

              {/* Sub-Ratings Breakdown */}
              <div className="feedback-subratings-grid">
                <div className="subrating-pill-box">
                  <label>Service Quality</label>
                  <strong>
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    {selectedFeedback.serviceQuality} / 5
                  </strong>
                </div>
                <div className="subrating-pill-box">
                  <label>Response Time</label>
                  <strong>
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    {selectedFeedback.responseTime} / 5
                  </strong>
                </div>
                <div className="subrating-pill-box">
                  <label>Tech Behavior</label>
                  <strong>
                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                    {selectedFeedback.technicianBehavior} / 5
                  </strong>
                </div>
              </div>

              {/* Full Comment & Optional Suggestion */}
              <div className="feedback-quote-box">
                <div>
                  <span className="feedback-quote-label">User Review Comment</span>
                  <p className="feedback-quote-text" style={{ marginTop: '0.25rem' }}>
                    “{selectedFeedback.comment}”
                  </p>
                </div>

                {selectedFeedback.suggestion && (
                  <div
                    style={{
                      borderTop: '1px solid #e2e8f0',
                      paddingTop: '0.6rem',
                    }}
                  >
                    <span className="feedback-quote-label">User Suggestion</span>
                    <p
                      style={{
                        fontSize: '0.86rem',
                        color: 'var(--slate)',
                        marginTop: '0.2rem',
                      }}
                    >
                      {selectedFeedback.suggestion}
                    </p>
                  </div>
                )}
              </div>

              {/* Internal Admin Notes */}
              <div className="admin-notes-form-box">
                <label htmlFor="internalAdminNote">Internal Supervisor Notes (Admin Only)</label>
                <textarea
                  id="internalAdminNote"
                  className="admin-notes-textarea"
                  placeholder="Add internal follow-up notes, escalation details, or technician coaching remarks..."
                  value={draftAdminNote}
                  onChange={(e) => setDraftAdminNote(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-feedback-action"
                onClick={() => handleToggleReviewed(selectedFeedback)}
              >
                <CheckCircle2 size={15} />
                <span>
                  {selectedFeedback.reviewed ? 'Reopen as Unreviewed' : 'Mark as Reviewed'}
                </span>
              </button>

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-report-outline"
                  onClick={() => setSelectedFeedback(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn-report-primary"
                  onClick={() => handleSaveAdminNote(!selectedFeedback.reviewed)}
                >
                  <Save size={15} />
                  <span>
                    {selectedFeedback.reviewed ? 'Save Note' : 'Save Note & Mark Reviewed'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminFeedback

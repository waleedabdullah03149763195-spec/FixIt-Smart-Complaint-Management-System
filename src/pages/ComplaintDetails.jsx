import { logoutUser } from '../services/authService'
import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Phone,
  PlusCircle,
  Printer,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react'
import { getComplaintById, normalizeComplaintForUI, reopenComplaint } from '../services/complaintService'
import { submitFeedback } from '../services/feedbackService'
import './ComplaintDetails.css'
import { useAuth } from '../context/AuthContext'
import { formatUserDate } from '../utils/formatDate'

// Build the timeline only from fields the API returns (submitted /
// assigned / resolved / rejected with real timestamps). Newest first.
function buildTimeline(c) {
  const fmt = (iso) => (iso ? formatUserDate(iso, { withTime: true }) : '')
  const events = []
  if (c.createdAt) {
    events.push({
      id: 'submitted',
      title: 'Complaint Submitted',
      description: `Submitted by ${c.createdBy?.fullName || 'student'}.`,
      timestamp: fmt(c.createdAt),
      author: c.createdBy?.fullName || 'Student',
      status: 'completed',
    })
  }
  if (c.technician?.name) {
    events.push({
      id: 'assigned',
      title: 'Technician Assigned',
      description: `Assigned to ${c.technician.name}.`,
      timestamp: fmt(c.updatedAt),
      author: c.technician.name,
      status: c.status === 'Resolved' || c.status === 'Rejected' ? 'completed' : 'current',
    })
  }
  if (c.status === 'Resolved') {
    events.push({
      id: 'resolved',
      title: 'Complaint Resolved',
      description: 'Marked resolved by the assigned technician.',
      timestamp: fmt(c.updatedAt),
      author: c.technician?.name || 'Technician',
      status: 'current',
    })
  } else if (c.status === 'Rejected') {
    events.push({
      id: 'rejected',
      title: 'Complaint Rejected',
      description: 'Rejected by the admin.',
      timestamp: fmt(c.updatedAt),
      author: 'Admin',
      status: 'current',
    })
  }
  return events.reverse()
}

const PROGRESS_STEPS = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
]

function ComplaintDetails() {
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
  const { id } = useParams()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  // Complaint data states
  const [complaint, setComplaint] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  // Interactive Modals State
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false)
  const [rating, setRating] = useState(5)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackComment, setFeedbackComment] = useState('')
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [hasSubmittedFeedback, setHasSubmittedFeedback] = useState(false)

  const [reopenModalOpen, setReopenModalOpen] = useState(false)
  const [reopenReason, setReopenReason] = useState('')
  const [reopenError, setReopenError] = useState('')
  const [isReopening, setIsReopening] = useState(false)

  const [toastMessage, setToastMessage] = useState(null)

  // Fetch complaint data
  useEffect(() => {
    const fetchComplaint = async () => {
      if (!id) {
        setError('No complaint ID provided')
        setIsLoading(false)
        return
      }

      setIsLoading(true)
      setError(null)
      try {
        const response = await getComplaintById(id)
        if (response?.complaint) {
          const normalized = normalizeComplaintForUI(response.complaint)
          if (normalized) {
            normalized.timeline = buildTimeline(normalized)
            setComplaint(normalized)
          } else {
            setError('Invalid complaint data received from server')
          }
        } else {
          setError('Complaint not found')
        }
      } catch (err) {
        setError(err.message || 'Failed to load complaint details')
        setComplaint(null)
      } finally {
        setIsLoading(false)
      }
    }

    fetchComplaint()
  }, [id])

  // Handle loading and error states
  if (isLoading) {
      <div className="details-layout">
        <main className="details-main" style={{ padding: '3rem 1.5rem' }}>
          <div className="details-not-found" role="status" style={{ textAlign: 'center' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: '#f4f8ff',
                color: '#38bdf8',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 1.5rem',
              }}
            >
              <div className="spinner" style={{ width: '32px', height: '32px', border: '3px solid #e5e7eb', borderTop: '3px solid #38bdf8', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            </div>
            <h2>Loading Complaint Details</h2>
            <p>
              Fetching complaint ID <strong>{id}</strong> from the server...
            </p>
          </div>
        </main>
      </div>
  }

  if (error || !complaint) {
    return (
      <div className="details-layout">
        <main className="details-main" style={{ padding: '3rem 1.5rem' }}>
          <div className="details-not-found" role="alert">
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: '#fef2f2',
                color: '#ef4444',
                display: 'grid',
                placeItems: 'center',
                marginBottom: '1.5rem',
              }}
            >
              <AlertCircle size={32} />
            </div>
            <h2>Complaint Not Found</h2>
            <p>
              {error || `We could not find any active complaint ticket matching ID ${id}.`}
              It may have been archived or entered incorrectly.
            </p>
            <Link to="/user/complaints" className="btn btn-primary">
              <ArrowLeft size={16} />
              <span>Back to My Complaints</span>
            </Link>
          </div>
        </main>
      </div>
    )
  }

  // Print Details Handler
  const handlePrint = () => {
    window.print()
  }

  // Real Feedback Submission Handler
  const handleFeedbackSubmit = async (e) => {
    e.preventDefault()
    
    if (!complaint || !complaint.id) {
      setFeedbackError('Complaint data is missing')
      return
    }

    // Check if complaint is resolved (backend requirement)
    if (complaint.status !== 'Resolved' && complaint.status !== 'resolved') {
      setFeedbackError('Feedback can only be submitted for resolved complaints.')
      return
    }

    setIsSubmittingFeedback(true)
    setFeedbackError('')

    try {
      // Submit feedback using real API
      await submitFeedback({
        complaint: complaint.id, // The complaint ID
        rating: rating, // 1-5 integer
        comments: feedbackComment.trim(), // Optional comments
        // Note: suggestion field is not in backend model, so we don't send it
      })

      // Success - close modal and show success message
      setFeedbackModalOpen(false)
      setHasSubmittedFeedback(true)
      setToastMessage(`Thank you for rating your service experience (${rating} / 5 stars)! Feedback submitted successfully.`)
      setTimeout(() => setToastMessage(null), 5000)

      // Reset form
      setRating(5)
      setFeedbackComment('')
      
      // Refresh complaint data to reflect feedback submission
      const response = await getComplaintById(id)
      if (response?.complaint) {
        const normalized = normalizeComplaintForUI(response.complaint)
        if (normalized) {
          setComplaint(normalized)
        }
      }

    } catch (err) {
      // Handle API errors
      console.error('Feedback submission failed:', err)
      
      // Check for duplicate feedback error (409)
      if (err.status === 409) {
        setFeedbackError('You have already submitted feedback for this complaint.')
        setHasSubmittedFeedback(true)
      } else if (err.status === 403) {
        setFeedbackError('You can only submit feedback for your own complaints.')
      } else if (err.status === 400) {
        setFeedbackError(err.message || 'Invalid feedback data. Please check your input.')
      } else {
        setFeedbackError(err.message || 'Failed to submit feedback. Please try again.')
      }
    } finally {
      setIsSubmittingFeedback(false)
    }
  }

  // Reopen Complaint — real API call (PATCH /api/complaints/:id/reopen).
  // Only resolved/rejected complaints can be reopened; the complaint goes
  // back to Pending with no technician assigned.
  const handleReopenSubmit = async (e) => {
    e.preventDefault()
    if (!complaint) return
    setReopenError('')
    setIsReopening(true)
    try {
      const result = await reopenComplaint(complaint.id, reopenReason.trim())
      const normalized = normalizeComplaintForUI(result?.complaint)
      if (normalized) {
        normalized.timeline = buildTimeline(normalized)
        setComplaint(normalized)
      }
      setReopenModalOpen(false)
      setReopenReason('')
      setToastMessage(`Ticket ${complaint.id} has been reopened and is pending review again.`)
      setTimeout(() => setToastMessage(null), 6000)
    } catch (err) {
      setReopenError(err.message || 'Failed to reopen the complaint. Please try again.')
    } finally {
      setIsReopening(false)
    }
  }

  return (
    <div className="details-layout">
      {/* Add spinner animation styles */}
      <style>
        {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          .spinner {
            animation: spin 1s linear infinite;
          }
          .spinner-small {
            animation: spin 1s linear infinite;
          }
        `}
      </style>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Left Sidebar (Matching User Dashboard Navigation)
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="User navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" aria-hidden="true">
              <Wrench size={18} strokeWidth={2.4} />
            </span>
            <span>FixIt</span>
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
            to="/user/dashboard"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/user/submit-complaint"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <PlusCircle size={18} />
            <span>Submit Complaint</span>
          </Link>

          <Link
            to="/user/complaints"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>My Complaints</span>
          </Link>

          <Link
            to="/user/notifications"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <Bell size={18} />
            <span>Notifications</span>
          </Link>

          <Link
            to="/user/feedback"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <MessageSquare size={18} />
            <span>Feedback</span>
          </Link>

          <div className="sidebar-divider" />

          <Link
            to="/user/profile"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <User size={18} />
            <span>My Profile</span>
          </Link>

          <Link
            to="/user/settings"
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
            <div className="sidebar-avatar" aria-hidden="true">{userInitials}</div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{user?.department ? `Student • ${user.department}` : 'Student'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Details Container
          ==================================================================== */}
      <div className="details-main">
        {/* Top Header Bar */}
        <header className="details-header-bar">
          <div className="details-header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <nav className="details-breadcrumb" aria-label="Breadcrumb">
              <Link to="/user/dashboard">Dashboard</Link>
              <span>/</span>
              <Link to="/user/complaints">My Complaints</Link>
              <span>/</span>
              <span>{complaint.id}</span>
            </nav>
          </div>

          <div className="header-actions">
            {/* Notifications Popover Trigger */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-label="Toggle notifications"
              >
                <Bell size={18} />
              </button>

              {notificationsOpen && (
                <div className="notifications-popover" role="dialog" aria-label="Notifications">
                  <div className="notifications-header">
                    <h4>Notifications</h4>
                    <button
                      type="button"
                      className="notifications-clear"
                      onClick={() => setNotificationsOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#5b6b82' }}>
                    Status update on {complaint.id} was recorded.
                  </p>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-label="Toggle profile menu"
              >
                <div className="profile-avatar">{userInitials}</div>
                <span className="profile-name">{displayName}</span>
                <ChevronDown size={15} />
              </button>

              {profileDropdownOpen && (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown__header">
                    <p className="profile-dropdown__name">{displayName}</p>
                    <p className="profile-dropdown__email">{user?.email || ''}</p>
                  </div>
                  <Link
                    to="/user/dashboard"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <LayoutDashboard size={15} />
                    <span>Dashboard Overview</span>
                  </Link>
                  <Link
                    to="/user/complaints"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <FileText size={15} />
                    <span>My Complaints</span>
                  </Link>
                  <Link
                    to="/user/profile"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <User size={15} />
                    <span>My Profile</span>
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

        {/* Content Body */}
        <main className="details-content">
          {/* Toast Notification */}
          {toastMessage && (
            <div className="dashboard-toast" role="status" aria-live="polite">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <CheckCircle2 size={18} />
                <span>{toastMessage}</span>
              </div>
              <button
                type="button"
                className="dashboard-toast-close"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Top Actions Row: Back link & Page action buttons */}
          <div className="details-actions-row">
            <Link to="/user/complaints" className="details-back-link">
              <ArrowLeft size={16} />
              <span>Back to My Complaints</span>
            </Link>

            <div className="details-action-buttons">
              {/* Feedback action when complaint is resolved */}
              {complaint.status === 'Resolved' && (
                <button
                  type="button"
                  className="btn btn-feedback"
                  onClick={() => {
                    setFeedbackModalOpen(true)
                    setFeedbackError('')
                  }}
                  disabled={hasSubmittedFeedback}
                >
                  <Star size={16} />
                  <span>{hasSubmittedFeedback ? 'Feedback Submitted' : 'Rate Service'}</span>
                </button>
              )}

              {/* Reopen Request Button when Resolved or Rejected */}
              {(complaint.status === 'Resolved' || complaint.status === 'Rejected') && (
                <button
                  type="button"
                  className="btn btn-reopen"
                  onClick={() => setReopenModalOpen(true)}
                >
                  <RotateCcw size={15} />
                  <span>Reopen Request</span>
                </button>
              )}

              {/* Print Details */}
              <button
                type="button"
                className="btn btn-secondary btn-print"
                onClick={handlePrint}
                title="Print official maintenance job order"
              >
                <Printer size={16} />
                <span>Print Complaint Details</span>
              </button>
            </div>
          </div>

          {/* ================================================================
              Progress Tracker & Master Summary Card
              ================================================================ */}
          <section className="tracker-card" aria-label="Progress Tracker">
            <div className="tracker-header">
              <div className="tracker-title-wrap">
                <div className="tracker-badges">
                  <span className="ticket-id-large">{complaint.id}</span>
                  <span
                    className={`status-badge status-badge--${
                      complaint.status === 'In Progress'
                        ? 'progress'
                        : complaint.status.toLowerCase()
                    }`}
                  >
                    {complaint.status === 'Resolved' && <CheckCircle2 size={13} />}
                    {complaint.status === 'In Progress' && <Wrench size={13} />}
                    {complaint.status === 'Pending' && <Clock size={13} />}
                    {complaint.status === 'Rejected' && <XCircle size={13} />}
                    <span>{complaint.status}</span>
                  </span>
                  <span
                    className={`priority-badge priority-badge--${complaint.priority.toLowerCase()}`}
                  >
                    <span className="priority-dot" />
                    <span>{complaint.priority} Priority</span>
                  </span>
                  <span className="section-card__badge">{complaint.category}</span>
                </div>

                <h1 className="tracker-title">{complaint.title}</h1>
              </div>

              {/* Expected Completion Date */}
              {complaint.expectedCompletion && (
                <div className="tracker-meta-pill">
                  <Clock size={15} style={{ color: 'var(--primary)' }} />
                  <span>
                    Target Resolution: <strong>{complaint.expectedCompletion}</strong>
                  </span>
                </div>
              )}
            </div>

            {/* Rejection Notice Banner if Rejected */}
            {complaint.status === 'Rejected' && complaint.rejectionReason && (
              <div className="remarks-box remarks-box--rejected" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <XCircle size={18} style={{ color: '#be123c' }} />
                  <strong style={{ color: '#be123c', fontSize: '0.94rem' }}>
                    Administrative Rejection Notice
                  </strong>
                </div>
                <p>{complaint.rejectionReason}</p>
              </div>
            )}

            {/* Stepper Progress Tracker (Submitted → Under Review → Assigned → In Progress → Resolved) */}
            {complaint.status !== 'Rejected' ? (
              <div className="progress-stepper" aria-label="Complaint progress steps">
                {PROGRESS_STEPS.map((stepName, idx) => {
                  const stepIndex = idx + 1
                  const isCompleted = stepIndex < complaint.currentStep
                  const isActive = stepIndex === complaint.currentStep

                  return (
                    <div
                      key={stepName}
                      className={`stepper-step ${
                        isCompleted ? 'stepper-step--completed' : ''
                      } ${isActive ? 'stepper-step--active' : ''}`}
                    >
                      <div className="stepper-circle">
                        {isCompleted ? <Check size={18} strokeWidth={3} /> : stepIndex}
                      </div>
                      <span className="stepper-label">{stepName}</span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="progress-stepper" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div className="stepper-step stepper-step--completed">
                  <div className="stepper-circle">
                    <Check size={18} strokeWidth={3} />
                  </div>
                  <span className="stepper-label">Submitted</span>
                </div>
                <div className="stepper-step stepper-step--completed">
                  <div className="stepper-circle">
                    <Check size={18} strokeWidth={3} />
                  </div>
                  <span className="stepper-label">Under Review</span>
                </div>
                <div className="stepper-step stepper-step--rejected">
                  <div className="stepper-circle">
                    <X size={20} strokeWidth={3} />
                  </div>
                  <span className="stepper-label">Rejected</span>
                </div>
              </div>
            )}
          </section>

          {/* ================================================================
              Main 2-Column Split Details Grid
              ================================================================ */}
          <div className="details-split-grid">
            {/* Left Column: Descriptions, Remarks, Attachments, Timeline */}
            <div className="details-column">
              {/* Detailed Description */}
              <div className="detail-card">
                <div className="detail-card__header">
                  <h2 className="detail-card__title">
                    <FileText size={18} style={{ color: 'var(--primary)' }} />
                    <span>Full Complaint Description</span>
                  </h2>
                  <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                    Logged on {complaint.displayDate}
                  </span>
                </div>
                <p className="detail-description-text">{complaint.description}</p>
              </div>

              {/* Administrative Remarks */}
              {Array.isArray(complaint.adminRemarks) &&
                complaint.adminRemarks.length > 0 && (
                  <div className="detail-card">
                    <div className="detail-card__header">
                      <h2 className="detail-card__title">
                        <Sparkles size={18} style={{ color: 'var(--primary)' }} />
                        <span>Campus Administration Remarks</span>
                      </h2>
                    </div>
                    {complaint.adminRemarks.map((remark, index) => (
                      <div
                        key={remark.id || index}
                        className="remarks-box remarks-box--admin"
                        style={index > 0 ? { marginTop: '0.6rem' } : undefined}
                      >
                        <p style={{ margin: 0 }}>{remark.text}</p>
                        <p
                          style={{
                            margin: '0.4rem 0 0',
                            fontSize: '0.78rem',
                            color: 'var(--muted)',
                          }}
                        >
                          {remark.author || 'Admin'}
                          {remark.createdAt
                            ? ` • ${formatUserDate(remark.createdAt, { withTime: true })}`
                            : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

              {/* Technician Remarks */}
              {complaint.technicianRemarks && (
                <div className="detail-card">
                  <div className="detail-card__header">
                    <h2 className="detail-card__title">
                      <Wrench size={18} style={{ color: '#10b981' }} />
                      <span>Technician Field Notes & Diagnostics</span>
                    </h2>
                  </div>
                  <div className="remarks-box remarks-box--tech">
                    {complaint.technicianRemarks}
                  </div>
                </div>
              )}

              {/* Attached Images & Files */}
              <div className="detail-card">
                <div className="detail-card__header">
                  <h2 className="detail-card__title">
                    <span>Attached Photos & Supporting Documents</span>
                  </h2>
                  <span className="section-card__badge">
                    {complaint.attachments?.length || 0} File(s)
                  </span>
                </div>

                {complaint.attachments && complaint.attachments.length > 0 ? (
                  <div className="attachments-preview-grid">
                    {complaint.attachments.map((att) => (
                      <div key={att.id} className="attachment-preview-card">
                        <img
                          src={att.url}
                          alt={att.name}
                          className="attachment-img"
                          loading="lazy"
                        />
                        <div className="attachment-info">
                          <span className="attachment-name" title={att.name}>
                            {att.name}
                          </span>
                          <span className="attachment-size">{att.size}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
                    No photos or supporting files were uploaded with this complaint.
                  </p>
                )}
              </div>

              {/* Chronological Activity Timeline */}
              <div className="detail-card">
                <div className="detail-card__header">
                  <h2 className="detail-card__title">
                    <Clock size={18} style={{ color: 'var(--primary)' }} />
                    <span>Chronological Activity Timeline</span>
                  </h2>
                  <span className="sidebar-badge" style={{ background: 'var(--primary)' }}>
                    Status History
                  </span>
                </div>

                <div className="timeline-vertical">
                  {complaint.timeline && complaint.timeline.length > 0 ? (
                    complaint.timeline.map((event) => (
                      <div
                        key={event.id}
                        className={`timeline-item ${
                          event.status === 'completed'
                            ? 'timeline-item--completed'
                            : event.status === 'current'
                            ? 'timeline-item--current'
                            : ''
                        }`}
                      >
                        <div className="timeline-dot" aria-hidden="true">
                          {event.status === 'completed' && <Check size={16} />}
                          {event.status === 'current' && <Clock size={16} />}
                          {event.status === 'upcoming' && <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#c3d7f2' }} />}
                        </div>
                        <div className="timeline-body">
                          <div className="timeline-body-header">
                            <strong>{event.title}</strong>
                            <span>{event.timestamp}</span>
                          </div>
                          <p>{event.description}</p>
                          <span className="timeline-author">{event.author}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
                      No timeline events recorded yet.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Location, Technician Card, Specs */}
            <div className="details-column">
              {/* Assigned Technician Card */}
              {complaint.technician && (
                <div className="detail-card">
                  <div className="detail-card__header">
                    <h2 className="detail-card__title">
                      <User size={18} style={{ color: 'var(--primary)' }} />
                      <span>Assigned Technician</span>
                    </h2>
                  </div>

                  <div className="technician-profile">
                    <div className="technician-avatar">
                      {complaint.technician.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div>
                      <h3 className="technician-name">{complaint.technician.name}</h3>
                      <p className="technician-role">{complaint.technician.role}</p>
                      {complaint.technician.rating && (
                        <p className="technician-rating">{complaint.technician.rating}</p>
                      )}
                    </div>
                  </div>

                  <div className="contact-rows-list">
                    <div className="contact-row">
                      <Phone size={15} />
                      <span>{complaint.technician.phone}</span>
                    </div>
                    <div className="contact-row">
                      <Mail size={15} />
                      <span>{complaint.technician.email}</span>
                    </div>
                    <div className="contact-row">
                      <Calendar size={15} />
                      <span>Assigned: {complaint.technician.assignedDate}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Campus Location & Specs Card */}
              <div className="detail-card">
                <div className="detail-card__header">
                  <h2 className="detail-card__title">
                    <MapPin size={18} style={{ color: 'var(--primary)' }} />
                    <span>Location & Campus Context</span>
                  </h2>
                </div>

                <div className="specs-list">
                  <div className="specs-item">
                    <span>Department</span>
                    <strong>{complaint.department}</strong>
                  </div>
                  <div className="specs-item">
                    <span>Facility Category</span>
                    <strong>{complaint.category}</strong>
                  </div>
                  <div className="specs-item">
                    <span>Campus Building</span>
                    <strong>{complaint.building}</strong>
                  </div>
                  <div className="specs-item">
                    <span>Room / Exact Area</span>
                    <strong>{complaint.room}</strong>
                  </div>
                  <div className="specs-item">
                    <span>Contact Person</span>
                    <strong>{complaint.contactInfo}</strong>
                  </div>
                  <div className="specs-item">
                    <span>Submission Date</span>
                    <strong>{complaint.displayDate}</strong>
                  </div>
                </div>
              </div>

              {/* Maintenance Hotline Support Help Card */}
              <div
                className="detail-card"
                style={{ background: 'linear-gradient(145deg, #081733, #1e3a8a)', color: '#ffffff', border: 'none' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <HelpCircle size={22} style={{ color: '#93c5fd' }} />
                  <h3 style={{ fontSize: '1.05rem', color: '#ffffff' }}>Facility Emergency?</h3>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.85)', lineHeight: '1.5' }}>
                  If this maintenance issue poses an immediate personal safety risk, contact the
                  campus rapid dispatch hotline.
                </p>
                <a
                  href="tel:+18005553494"
                  className="btn btn-primary"
                  style={{ background: '#ffffff', color: '#081733', fontWeight: '700', width: 'fit-content' }}
                >
                  <Phone size={14} />
                  <span>Call Maintenance (Ext 404)</span>
                </a>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* ====================================================================
          Feedback Modal (when Complaint is Resolved)
          ==================================================================== */}
      {feedbackModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setFeedbackModalOpen(false)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Rate Maintenance Service</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setFeedbackModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleFeedbackSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.92rem', color: 'var(--slate)', textAlign: 'center' }}>
                  How satisfied are you with the resolution of <strong>{complaint.id}</strong> by{' '}
                  <strong>{complaint.technician?.name || 'our service team'}</strong>?
                </p>

                {/* Error message display */}
                {feedbackError && (
                  <div className="error-message" style={{ color: '#dc2626', fontSize: '0.85rem', textAlign: 'center', marginBottom: '1rem', padding: '0.5rem', background: '#fef2f2', borderRadius: '4px' }}>
                    {feedbackError}
                  </div>
                )}

                {/* 5-Star Interactive Rating */}
                <div className="feedback-stars-selector" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const isFilled = (hoverRating || rating) >= starVal
                    return (
                      <button
                        key={starVal}
                        type="button"
                        className={`star-btn ${isFilled ? 'star-btn--filled' : ''}`}
                        onMouseEnter={() => setHoverRating(starVal)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setRating(starVal)}
                        aria-label={`${starVal} star`}
                        disabled={isSubmittingFeedback || hasSubmittedFeedback}
                      >
                        <Star size={32} fill={isFilled ? '#f59e0b' : 'none'} />
                      </button>
                    )
                  })}
                </div>

                <div className="modal-form-group">
                  <label htmlFor="feedback-comment">Comments & Service Remarks (Optional)</label>
                  <textarea
                    id="feedback-comment"
                    placeholder="Share any details on the technician's punctuality, repair quality, or campus facility..."
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    disabled={isSubmittingFeedback || hasSubmittedFeedback}
                    maxLength={1000}
                  />
                  <div style={{ fontSize: '0.75rem', color: '#5b6b82', textAlign: 'right', marginTop: '0.25rem' }}>
                    {feedbackComment.length}/1000 characters
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFeedbackModalOpen(false)
                    setFeedbackError('')
                  }}
                  disabled={isSubmittingFeedback}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={isSubmittingFeedback || hasSubmittedFeedback}
                >
                  {isSubmittingFeedback ? (
                    <>
                      <div className="spinner-small" style={{ display: 'inline-block', width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid white', borderRadius: '50%', animation: 'spin 1s linear infinite', marginRight: '8px' }} />
                      Submitting...
                    </>
                  ) : hasSubmittedFeedback ? (
                    'Already Submitted'
                  ) : (
                    'Submit Feedback'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          Reopen Request Modal (when Resolved or Rejected)
          ==================================================================== */}
      {reopenModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setReopenModalOpen(false)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Reopen Complaint Request</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setReopenModalOpen(false)}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleReopenSubmit}>
              <div className="modal-body">
                <p style={{ fontSize: '0.92rem', color: 'var(--slate)' }}>
                  Please state why you are reopening <strong>{complaint.id}</strong> (e.g. the issue
                  recurred, unresolved damage, or administrative disagreement):
                </p>

                <div className="modal-form-group">
                  <label htmlFor="reopen-reason">Reason for Reopening *</label>
                  <textarea
                    id="reopen-reason"
                    required
                    placeholder="e.g. The leak resumed after technicians left, or equipment is still not functioning properly..."
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                  />
                </div>
                {reopenError && (
                  <p role="alert" style={{ color: '#dc2626', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                    {reopenError}
                  </p>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReopenModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ background: '#d97706' }}
                  disabled={isReopening}
                >
                  <RotateCcw size={15} />
                  <span>{isReopening ? 'Reopening…' : 'Confirm Reopen Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ComplaintDetails

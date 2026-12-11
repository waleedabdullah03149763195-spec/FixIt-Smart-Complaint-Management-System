import { logoutUser } from '../services/authService'
import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Settings,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react'
import {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification
} from '../services/notificationService'
import './Notifications.css'
import { useAuth } from '../context/AuthContext'

// Helper function to normalize notification data for UI
function normalizeNotificationForUI(raw) {
  if (!raw || typeof raw !== 'object') return null
  
  const createdAt = raw.createdAt ? new Date(raw.createdAt) : null
  const now = new Date()
  let displayDate = 'Today'
  let displayTime = 'Just now'
  
  if (createdAt && !Number.isNaN(createdAt.getTime())) {
    const diffMs = now - createdAt
    const diffMins = Math.floor(diffMs / (1000 * 60))
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    
    // Determine date display
    if (diffDays === 0) {
      displayDate = 'Today'
    } else if (diffDays === 1) {
      displayDate = 'Yesterday'
    } else if (diffDays < 7) {
      displayDate = `${diffDays} days ago`
    } else {
      displayDate = createdAt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    }
    
    // Determine time display
    if (diffMins < 1) {
      displayTime = 'Just now'
    } else if (diffMins < 60) {
      displayTime = `${diffMins} ${diffMins === 1 ? 'min' : 'mins'} ago`
    } else if (diffHours < 24) {
      displayTime = `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`
    } else {
      displayTime = createdAt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    }
  }

  // Map backend category to UI category
  let category = 'announcement'
  let iconType = 'announcement'
  
  if (raw.type) {
    switch (raw.type.toLowerCase()) {
      case 'assignment':
      case 'assigned':
        category = 'assignment'
        iconType = 'technician'
        break
      case 'submission':
      case 'submitted':
        category = 'submission'
        iconType = 'alert'
        break
      case 'resolution':
      case 'resolved':
        category = 'resolution'
        iconType = 'resolved'
        break
      case 'feedback':
      case 'rating':
        category = 'feedback'
        iconType = 'feedback'
        break
      case 'status':
      case 'update':
        category = 'status'
        iconType = 'status'
        break
      default:
        category = 'announcement'
        iconType = 'announcement'
    }
  }

  return {
    ...raw,
    id: raw._id || raw.id,
    title: raw.title || 'Notification',
    description: raw.message || raw.description || '',
    category,
    iconType,
    complaintId: raw.complaint?._id || raw.complaintId || raw.complaint,
    date: displayDate,
    time: displayTime,
    timestamp: raw.createdAt || '',
    read: raw.isRead || raw.read || false,
  }
}

function Notifications() {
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
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState([])
  const [filter, setFilter] = useState('All') // 'All', 'Unread', 'Read'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // Fetch notifications
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        setIsLoading(true)
        setError('')
        const result = await getMyNotifications()
        
        if (result?.notifications && Array.isArray(result.notifications)) {
          const notificationItems = result.notifications
            .map(normalizeNotificationForUI)
            .filter(notification => notification !== null)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)) // Sort by newest first
          
          setNotifications(notificationItems)
        } else {
          setNotifications([])
        }
      } catch (err) {
        console.error('Error fetching notifications:', err)
        setError(err?.message || 'Failed to load notifications')
        setNotifications([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchNotifications()
  }, [])

  // Unread count
  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.read).length
  }, [notifications])

  const readCount = useMemo(() => {
    return notifications.filter((n) => n.read).length
  }, [notifications])

  // Filtered notifications list
  const filteredNotifications = useMemo(() => {
    if (filter === 'Unread') return notifications.filter((n) => !n.read)
    if (filter === 'Read') return notifications.filter((n) => n.read)
    return notifications
  }, [notifications, filter])

  // Mark single notification as read
  const handleMarkAsRead = async (id, e) => {
    e.stopPropagation()
    try {
      await markNotificationAsRead(id)
      setNotifications(prev =>
        prev.map((item) => (item.id === id ? { ...item, read: true } : item))
      )
    } catch (err) {
      console.error('Error marking notification as read:', err)
      setToastMessage('Failed to mark notification as read')
      setTimeout(() => setToastMessage(null), 4000)
    }
  }

  // Mark all notifications as read
  const handleMarkAllAsRead = async () => {
    try {
      await markAllNotificationsAsRead()
      setNotifications(prev => prev.map((item) => ({ ...item, read: true })))
      setToastMessage('All notifications marked as read.')
      setTimeout(() => setToastMessage(null), 4000)
    } catch (err) {
      console.error('Error marking all notifications as read:', err)
      setToastMessage('Failed to mark all notifications as read')
      setTimeout(() => setToastMessage(null), 4000)
    }
  }

  // Delete notification
  const handleDelete = async (id, e) => {
    e.stopPropagation()
    try {
      await deleteNotification(id)
      setNotifications(prev => prev.filter((item) => item.id !== id))
      setToastMessage('Notification removed.')
      setTimeout(() => setToastMessage(null), 3500)
    } catch (err) {
      console.error('Error deleting notification:', err)
      setToastMessage('Failed to delete notification')
      setTimeout(() => setToastMessage(null), 4000)
    }
  }

  // Clicking notification navigates to complaint if linked
  const handleCardClick = async (item) => {
    // Automatically mark as read on click if unread
    if (!item.read) {
      try {
        await markNotificationAsRead(item.id)
        setNotifications(prev =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
        )
      } catch (err) {
        console.error('Error marking notification as read:', err)
      }
    }

    if (item.complaintId) {
      navigate(`/user/complaints/${item.complaintId}`)
    }
  }

  // Render appropriate categorized icon
  const renderIcon = (type) => {
    switch (type) {
      case 'technician':
        return <Wrench size={20} />
      case 'alert':
        return <AlertCircle size={20} />
      case 'resolved':
        return <CheckCircle2 size={20} />
      case 'feedback':
        return <MessageSquare size={20} />
      case 'status':
        return <Clock size={20} />
      case 'rejected':
        return <XCircle size={20} />
      default:
        return <Sparkles size={20} />
    }
  }

  return (
    <div className="notif-layout">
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
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>My Complaints</span>
          </Link>

          <Link
            to="/user/notifications"
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <Bell size={18} />
            <span>Notifications</span>
            {unreadCount > 0 && <span className="sidebar-badge">{unreadCount}</span>}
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
          Main Notifications View
          ==================================================================== */}
      <div className="notif-main">
        {/* Top Header */}
        <header className="notif-header-bar">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="header-greeting">
              <h1>Notifications & Activity</h1>
              <p>Stay updated on maintenance progress, technician schedules, and alerts.</p>
            </div>
          </div>

          <div className="header-right">
            <div className="header-actions">
              {/* Notification icon with dynamic badge */}
              <button
                type="button"
                className="header-icon-btn"
                aria-label="Notifications count"
                title={`${unreadCount} unread notifications`}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="header-notification-dot" aria-hidden="true" />
                )}
              </button>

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
          </div>
        </header>

        {/* Content Body */}
        <main className="notif-content">
          {/* Toast Message */}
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

          {/* Error Alert */}
          {error && (
            <div className="notif-error-alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {/* Intro Row */}
          <div className="notif-intro">
            <div>
              <h1>Recent Notifications</h1>
              <p>
                {isLoading ? 'Loading notifications...' : `You have <strong>${unreadCount} unread</strong> notification${unreadCount === 1 ? '' : 's'}.`}
              </p>
            </div>

            <div className="notif-intro-actions">
              <button
                type="button"
                className="btn-mark-all"
                onClick={handleMarkAllAsRead}
                disabled={unreadCount === 0 || isLoading}
              >
                <CheckCheck size={16} />
                <span>Mark All as Read</span>
              </button>
            </div>
          </div>

          {/* Controls Card: Filter Pills */}
          <section className="notif-controls-card" aria-label="Notification filters">
            <div className="notif-filter-pills" role="tablist">
              <button
                type="button"
                className={`notif-filter-pill ${
                  filter === 'All' ? 'notif-filter-pill--active' : ''
                }`}
                onClick={() => setFilter('All')}
                disabled={isLoading}
              >
                <span>All</span>
                <span className="notif-pill-count">{isLoading ? '...' : notifications.length}</span>
              </button>

              <button
                type="button"
                className={`notif-filter-pill ${
                  filter === 'Unread' ? 'notif-filter-pill--active' : ''
                }`}
                onClick={() => setFilter('Unread')}
                disabled={isLoading}
              >
                <span>Unread</span>
                <span className="notif-pill-count">{isLoading ? '...' : unreadCount}</span>
              </button>

              <button
                type="button"
                className={`notif-filter-pill ${
                  filter === 'Read' ? 'notif-filter-pill--active' : ''
                }`}
                onClick={() => setFilter('Read')}
                disabled={isLoading}
              >
                <span>Read</span>
                <span className="notif-pill-count">{isLoading ? '...' : readCount}</span>
              </button>
            </div>

            {!isLoading && (
              <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                Showing {filteredNotifications.length} notification{filteredNotifications.length === 1 ? '' : 's'}
              </span>
            )}
          </section>

          {/* ================================================================
              Chronological Notification List
              ================================================================ */}
          <section className="notifications-feed" aria-label="Notifications list">
            {isLoading ? (
              <div className="notif-loading-state">
                <Loader2 size={24} className="spinner" />
                <span>Loading notifications...</span>
              </div>
            ) : filteredNotifications.length === 0 ? (
              /* Empty State */
              <div className="notif-empty-state">
                <div className="notif-empty-icon" aria-hidden="true">
                  <BellOff size={32} />
                </div>
                <h3>No Notifications Found</h3>
                <p>
                  {filter === 'Unread'
                    ? "Great job! You don't have any unread notifications."
                    : filter === 'Read'
                    ? 'No read notifications to display.'
                    : "You're all caught up! Updates regarding maintenance requests and announcements will appear here."}
                </p>
                {filter !== 'All' && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setFilter('All')}
                  >
                    View All Notifications
                  </button>
                )}
              </div>
            ) : (
              filteredNotifications.map((item) => (
                <article
                  key={item.id}
                  className={`notif-card ${
                    item.read ? 'notif-card--read' : 'notif-card--unread'
                  }`}
                  onClick={() => handleCardClick(item)}
                  style={{ cursor: item.complaintId ? 'pointer' : 'default' }}
                >
                  {/* Unread indicator dot */}
                  {!item.read && <span className="notif-unread-dot" aria-label="Unread" />}

                  {/* Icon Box */}
                  <div
                    className={`notif-icon-box notif-icon-box--${item.iconType}`}
                    aria-hidden="true"
                  >
                    {renderIcon(item.iconType)}
                  </div>

                  {/* Main content */}
                  <div className="notif-main-content">
                    <div className="notif-top-row">
                      <h2 className="notif-title">
                        <span>{item.title}</span>
                        {item.complaintId && (
                          <span className="notif-ticket-tag">{item.complaintId}</span>
                        )}
                      </h2>
                      <time className="notif-time-badge">{item.time}</time>
                    </div>

                    <p className="notif-desc">{item.description}</p>

                    {/* Action buttons */}
                    <div className="notif-item-actions">
                      {item.complaintId && (
                        <button
                          type="button"
                          className="notif-view-btn"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleCardClick(item)
                          }}
                        >
                          <span>Inspect Ticket</span>
                          <ExternalLink size={13} />
                        </button>
                      )}

                      <button
                        type="button"
                        className="notif-mark-btn"
                        onClick={(e) => handleMarkAsRead(item.id, e)}
                        title={item.read ? 'Mark as unread' : 'Mark as read'}
                        disabled={item.read}
                      >
                        {item.read ? 'Already Read' : 'Mark as Read'}
                      </button>

                      <button
                        type="button"
                        className="notif-delete-btn"
                        onClick={(e) => handleDelete(item.id, e)}
                        aria-label={`Delete notification ${item.title}`}
                        title="Delete notification"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        </main>
      </div>
    </div>
  )
}

export default Notifications
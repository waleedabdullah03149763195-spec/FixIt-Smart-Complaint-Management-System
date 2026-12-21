import { Link } from 'react-router-dom'
import {
  Building2, ClipboardList, ClipboardPlus, HardHat, LayoutDashboard,
  LogOut, Shield, Users, X,
} from 'lucide-react'
import { logoutUser } from '../services/authService'

const ITEMS = [
  ['/manager/complaints-overview', LayoutDashboard, 'Manager Dashboard'],
  ['/manager/complaints-overview', ClipboardList, 'Complaints Overview'],
  ['/manager/my-technicians', Users, 'My Technicians'],
  ['/manager/assign-duties', ClipboardPlus, 'Assign Duties'],
  ['/manager/technician-performance', HardHat, 'Technician Performance'],
  ['/manager/department-performance', Building2, 'Department Performance'],
]

export default function ManagerSidebar({ active, open, onClose, user }) {
  const displayName = user?.fullName?.trim() || 'Manager'
  const initials = displayName.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`dashboard-sidebar${open ? ' dashboard-sidebar--open' : ''}`} aria-label="Manager navigation sidebar">
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#2563eb' }}>
              <Shield size={19} strokeWidth={2.4} />
            </span>
            <span>FixIt <span className="manager-portal-badge">Manager</span></span>
          </Link>
          <button type="button" className="sidebar-close-btn" onClick={onClose} aria-label="Close sidebar">
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {ITEMS.map(([to, Icon, text]) => (
            <Link
              key={text}
              to={to}
              className={`sidebar-nav__item${active === text ? ' sidebar-nav__item--active' : ''}`}
              onClick={onClose}
            >
              <Icon size={18} /><span>{text}</span>
            </Link>
          ))}
          <div className="sidebar-divider" />
          <Link to="/login" className="sidebar-nav__item" onClick={() => { logoutUser(); onClose?.() }}>
            <LogOut size={18} /><span>Logout</span>
          </Link>
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar" style={{ background: 'linear-gradient(135deg, #1e7fe0, #1d4ed8)' }}>{initials}</div>
            <div className="sidebar-user__info">
              <strong>{displayName}</strong>
              <span>{user?.staffId ? `${user.staffId} · ` : ''}{user?.department || 'Manager'}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

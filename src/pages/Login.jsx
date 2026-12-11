import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  HardHat,
  Lock,
  Mail,
  Shield,
  User,
  Wrench,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './Login.css'

// Login is email + password only. There are no demo accounts: every account
// must really exist in the database, and the dashboard a user lands on is
// decided ONLY by the role stored for that account (see AuthContext
// getDashboardPathForRole). The four buttons below are just a portal
// selector — they never fill in an email or password and never change
// how login works.
const PORTALS = [
  {
    role: 'user',
    label: 'Student / User',
    hint: 'Student accounts — register on the Sign up page.',
    icon: User,
  },
  {
    role: 'admin',
    label: 'Administrator',
    hint: 'Admin portal — sign in here with your admin email and password. Admin accounts cannot be registered here.',
    icon: Shield,
  },
  {
    role: 'technician',
    label: 'Technician',
    hint: 'Technician accounts are created by an admin — your Technician ID is allotted by the system.',
    icon: HardHat,
  },
  {
    role: 'manager',
    label: 'Manager',
    hint: 'Manager accounts are created by an admin — your Manager ID is allotted by the system.',
    icon: BarChart3,
  },
]

const PORTAL_LABELS = {
  user: 'User',
  admin: 'Admin',
  technician: 'Technician',
  manager: 'Manager',
}

const initialValues = {
  email: '',
  password: '',
  rememberMe: false,
}

function Login() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [selectedRole, setSelectedRole] = useState('user')
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)

  // Portal selector only: it changes the label on the sign-in button and
  // the help text below it. It never prefills credentials and never
  // decides where the user goes — the account's real role does that.
  const selectRole = (role) => {
    setSelectedRole(role)
    setErrors({})
    setFeedback(null)
  }

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target
    const nextVal = type === 'checkbox' ? checked : value
    setValues((prev) => ({
      ...prev,
      [name]: nextVal,
    }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
    setFeedback(null)
  }

  const validate = () => {
    const nextErrors = {}

    if (!values.email.trim()) {
      nextErrors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.'
    }

    if (!values.password) {
      nextErrors.password = 'Password is required.'
    }

    return nextErrors
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const nextErrors = validate()

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setFeedback(null)
      return
    }

    setIsSubmitting(true)
    setErrors({})

    try {
      const result = await login({
        email: values.email.trim(),
        password: values.password,
      })

      if (result.success) {
        navigate(result.redirectTo, { replace: true })
      } else {
        setFeedback({
          type: 'error',
          title: 'Sign In Failed',
          message: result.message || 'Unable to sign in. Please try again.',
        })
      }
    } catch (err) {
      // The backend deliberately returns the same generic error whether
      // the email does not exist or the password is wrong. When the user
      // picked a staff portal, explain in plain words why that portal
      // may not have an account for them — never silently send them to
      // the user dashboard.
      const portalLabel = PORTAL_LABELS[selectedRole] || 'User'
      const message =
        selectedRole === 'user'
          ? err?.message || 'Invalid email or password. Please try again.'
          : `Sign-in failed for the ${portalLabel} portal. Check your email and password — ${portalLabel} accounts are created by an admin and cannot be registered here. If you do not have a ${portalLabel} account, ask an admin to create one for you.`
      setFeedback({
        type: 'error',
        title: 'Sign In Failed',
        message,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedPortal = PORTALS.find((portal) => portal.role === selectedRole)

  return (
    <div className="login-page">
      <section className="login-branding" aria-label="FixIt branding">
        <Link to="/" className="login-logo">
          <span className="login-logo__icon" aria-hidden="true">
            <Wrench size={18} strokeWidth={2.4} />
          </span>
          <span>FixIt</span>
        </Link>

        <div className="login-branding__content">
          <p className="login-branding__eyebrow">Smart Maintenance Platform</p>
          <h1>Welcome Back!</h1>
          <p className="login-branding__description">
            Sign in to manage your complaints and maintenance requests.
          </p>

          <div className="login-visual" aria-hidden="true">
            <div className="login-visual__card">
              <div className="login-visual__header">
                <ClipboardList size={18} />
                <span>Maintenance Overview</span>
              </div>
              <div className="login-visual__rows">
                <div>
                  <strong>Open requests</strong>
                  <span>Ready for review</span>
                </div>
                <div>
                  <strong>Assigned jobs</strong>
                  <span>With technicians</span>
                </div>
                <div>
                  <strong>Resolved</strong>
                  <span>Tracked to completion</span>
                </div>
              </div>
            </div>
          </div>

          <p className="login-roles-note">
            Future roles: User/Student, Admin, Technician, and Manager. Public
            registration will only create User accounts. Admin, Technician, and
            Manager accounts will be created by authorized administration.
          </p>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-panel__inner">
          <div className="login-panel__header">
            <h2>Sign in to FixIt</h2>
            <p>Enter your details to continue to your account.</p>
          </div>

          <div className="login-demo-roles" aria-label="Portal selector">
            <div className="login-demo-roles__title">
              <span>Choose your portal:</span>
              <small>Sign in with your own email and password</small>
            </div>
            <div className="login-demo-roles__grid">
              {PORTALS.map((portal) => {
                const Icon = portal.icon
                return (
                  <button
                    key={portal.role}
                    type="button"
                    className={`login-demo-btn ${selectedRole === portal.role ? 'login-demo-btn--active' : ''}`}
                    onClick={() => selectRole(portal.role)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Icon size={15} />
                      <strong>{portal.label}</strong>
                    </div>
                    <span>{portal.hint}</span>
                  </button>
                )
              })}
            </div>
            {selectedPortal && (
              <p className="login-portal-hint" role="note">
                Signing in as {selectedPortal.label}. {selectedPortal.hint}
              </p>
            )}
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {feedback && (
              <div
                className={`login-alert login-alert--${feedback.type}`}
                role="status"
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}
                <div>
                  <strong>{feedback.title}</strong>
                  <p>{feedback.message}</p>
                </div>
              </div>
            )}

            <div className="login-field">
              <label htmlFor="email">Email Address</label>
              <div className="login-input-wrap">
                <Mail size={18} className="login-input-icon" aria-hidden="true" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Enter your email"
                  value={values.email}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'email-error' : undefined}
                  autoComplete="email"
                />
              </div>
              {errors.email && (
                <p id="email-error" className="login-error">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="login-field">
              <label htmlFor="password">Password</label>
              <div className="login-input-wrap">
                <Lock size={18} className="login-input-icon" aria-hidden="true" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={values.password}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="login-error">
                  {errors.password}
                </p>
              )}
            </div>

            <div className="login-form__meta">
              <label className="login-remember">
                <input
                  type="checkbox"
                  name="rememberMe"
                  checked={values.rememberMe}
                  onChange={handleChange}
                />
                <span>Remember Me</span>
              </label>

              <Link to="/forgot-password" className="login-link">
                Forgot Password?
              </Link>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg login-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                'Signing In...'
              ) : (
                <>
                  <span>
                    Sign In to {PORTAL_LABELS[selectedRole] || 'User'} Portal
                  </span>
                  <ArrowRight size={18} style={{ marginLeft: 6 }} />
                </>
              )}
            </button>
          </form>

          <p className="login-register">
            New to FixIt?{' '}
            <Link to="/register" className="login-link">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}

export default Login

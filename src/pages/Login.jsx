import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  HardHat,
  IdCard,
  Lock,
  Mail,
  Shield,
  User,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  LOGIN_PORTAL_STORAGE_KEY,
  PORTAL_ID_LABELS,
  PORTAL_LABELS,
  normalizePortal,
  portalMismatchMessage,
  staffIdMatches,
  validateStaffIdForPortal,
} from '../utils/portal'
import './Login.css'
import { emailError } from '../utils/validation'
import GoogleSignInButton from '../components/GoogleSignInButton'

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
    hint: 'Technician accounts are created by the admin — your Technician ID is allotted by the system.',
    icon: HardHat,
  },
  {
    role: 'manager',
    label: 'Manager',
    hint: 'Manager accounts are created by the admin — your Manager ID is allotted by the system.',
    icon: BarChart3,
  },
]

const initialValues = {
  email: '',
  password: '',
  staffId: '',
  rememberMe: false,
}

function Login() {
  const navigate = useNavigate()
  const { login, loginWithGoogle, logout } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  // The portal is DERIVED from the URL (?portal=technician), with
  // sessionStorage as a fallback so a refresh keeps it too. Deriving
  // it (instead of copying it into state in an effect) means it can
  // never go stale: leaving the page and coming back, or using
  // back/forward, always shows the portal from the URL. Without this
  // the component remounts and the portal silently resets to Student.
  const selectedRole = normalizePortal(
    searchParams.get('portal') ||
      (typeof window !== 'undefined'
        ? window.sessionStorage.getItem(LOGIN_PORTAL_STORAGE_KEY)
        : null),
  )
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState(null)

  // Portal selector: it changes the label on the sign-in button, the help
  // text, and — for staff portals — which extra field is shown. It never
  // prefills credentials. It also writes the choice to the URL (so it
  // survives navigation) and to sessionStorage (so a refresh keeps it).
  const selectRole = (role) => {
    const nextRole = normalizePortal(role)
    setSearchParams({ portal: nextRole }, { replace: true })
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(LOGIN_PORTAL_STORAGE_KEY, nextRole)
    }
    setValues((prev) => ({ ...prev, staffId: '' }))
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

    if (emailError(values.email)) nextErrors.email = emailError(values.email)

    if (!values.password) {
      nextErrors.password = 'Password is required.'
    }

    // Staff portals have an optional ID field. It is only an extra check
    // — email + password are the real login — but a mistyped ID (wrong
    // prefix for this portal) is a field error before anything is sent.
    const staffIdError = validateStaffIdForPortal(
      selectedRole,
      values.staffId
    )
    if (staffIdError) {
      nextErrors.staffId = staffIdError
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
        portal: selectedRole,
        managerId: selectedRole === 'manager' ? values.staffId.trim() : undefined,
      })

      if (result.success) {
        const actualRole =
          typeof result.user?.role === 'string'
            ? result.user.role.trim().toLowerCase()
            : ''
        // ENFORCE the portal: the portal buttons are not cosmetic. If
        // the account's real role is not the portal that was picked,
        // do not navigate anywhere and do not leave the user logged in
        // as the wrong role — clear the session and say so plainly.
        if (actualRole !== selectedRole) {
          logout()
          setValues((prev) => ({ ...prev, password: '' }))
          setFeedback({
            type: 'error',
            title: 'Wrong Portal',
            message: portalMismatchMessage(selectedRole, actualRole),
          })
          return
        }
        // Staff portals: when an ID was entered, it must match the ID
        // allotted to this account. Blank means "check by email and
        // password only" — the ID is never a replacement for the password.
        if (
          (selectedRole === 'technician' || selectedRole === 'manager') &&
          values.staffId.trim() &&
          !staffIdMatches(result.user?.staffId, values.staffId)
        ) {
          logout()
          const idLabel = PORTAL_ID_LABELS[selectedRole] || 'Staff ID'
          setValues((prev) => ({ ...prev, password: '' }))
          setFeedback({
            type: 'error',
            title: 'Staff ID Does Not Match',
            message:
              `The ${idLabel} you entered does not match the ${idLabel} allotted to this account. ` +
              'Check the ID your admin gave you and try again.',
          })
          return
        }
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
        err?.errors?.managerId ||
        (err?.status === 403
          ? err.message
          : selectedRole === 'user'
            ? err?.message || 'Invalid email or password. Please try again.'
            : `Sign-in failed for the ${portalLabel} portal. Check your email and password — ${portalLabel} accounts are created by an admin and cannot be registered here. If you do not have a ${portalLabel} account, ask an admin to create one for you.`)
      setFeedback({
        type: 'error',
        title: 'Sign In Failed',
        message,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Sign in with Google: same session + same portal enforcement as
  // email/password login. A brand-new Google account is a student/user,
  // so on a staff/admin portal the backend refuses and we show why.
  const handleGoogleCredential = async (response) => {
    if (!response?.credential) return
    setIsSubmitting(true)
    setFeedback(null)
    try {
      if (selectedRole === 'manager' && !values.staffId.trim()) {
        setErrors({ staffId: 'Manager ID is required. Enter the Manager ID allotted to your account (for example MGR-1001).' })
        return
      }
      const result = await loginWithGoogle({
        credential: response.credential,
        portal: selectedRole,
        managerId: selectedRole === 'manager' ? values.staffId.trim() : undefined,
      })
      const actualRole =
        typeof result.user?.role === 'string'
          ? result.user.role.trim().toLowerCase()
          : ''
      if (actualRole !== selectedRole) {
        logout()
        setFeedback({
          type: 'error',
          title: 'Wrong Portal',
          message: portalMismatchMessage(selectedRole, actualRole),
        })
        return
      }
      navigate(result.redirectTo, { replace: true })
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Google Sign In Failed',
        message:
          err?.message || 'Google sign-in failed. Please try again.',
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
          <span className="auth-tagline">Report · Track · Resolve</span>
        </Link>

        <div className="login-branding__content">
          <p className="login-branding__eyebrow">Smart Maintenance Platform</p>
          <h1>Smart Complaint &amp; Maintenance Management</h1>
          <p className="login-branding__description">
            A better campus, together. Report issues, track progress and get them resolved.
          </p>

          <ul className="auth-features">
            <li><span className="auth-features__icon"><Zap size={17} /></span>Fast Complaint Submission</li>
            <li><span className="auth-features__icon"><ShieldCheck size={17} /></span>Real-Time Tracking</li>
            <li><span className="auth-features__icon"><CheckCircle2 size={17} /></span>Transparent Process</li>
          </ul>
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
            <div className="auth-avatar-badge" aria-hidden="true"><User size={26} /></div>
            <h2>Welcome Back!</h2>
            <p>Sign in to your FixIt account</p>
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
                  autoComplete="off" readOnly onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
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
                  autoComplete="off" readOnly onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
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

            {(selectedRole === 'technician' || selectedRole === 'manager') && (
              <div className="login-field">
                <label htmlFor="staffId">
                  {PORTAL_ID_LABELS[selectedRole] || 'Staff ID'}{' '}
                  {selectedRole === 'manager' ? (
                    <span className="login-optional">(required)</span>
                  ) : (
                    <span className="login-optional">(optional)</span>
                  )}
                </label>
                <div className="login-input-wrap">
                  <IdCard
                    size={18}
                    className="login-input-icon"
                    aria-hidden="true"
                  />
                  <input
                    id="staffId"
                    name="staffId"
                    type="text"
                    placeholder={
                      selectedRole === 'technician'
                        ? 'e.g. TECH-1001'
                        : 'e.g. MGR-1001'
                    }
                    value={values.staffId}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.staffId)}
                    aria-describedby={
                      errors.staffId ? 'staffId-error' : 'staffId-hint'
                    }
                    autoComplete="off"
                  />
                </div>
                {errors.staffId ? (
                  <p id="staffId-error" className="login-error">
                    {errors.staffId}
                  </p>
                ) : (
                  <p id="staffId-hint" className="login-hint">
                    {selectedRole === 'manager'
                      ? 'Manager ID is mandatory — email, password and Manager ID must all match your manager account.'
                      : 'Leave blank to sign in with email and password only.'}{' '}
                    This is the ID allotted to you by the system.
                  </p>
                )}
              </div>
            )}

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

          <GoogleSignInButton
            onCredential={handleGoogleCredential}
            onError={() =>
              setFeedback({
                type: 'error',
                title: 'Google Sign In Failed',
                message:
                  'Could not load Google sign-in. Check your connection or sign in with email and password.',
              })
            }
          />

          <p className="login-register">
            New to FixIt?{' '}
            <Link
              to={`/register?portal=${selectedRole}`}
              className="login-link"
            >
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}

export default Login

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { resetPassword } from '../services/authService'
import './ForgotPassword.css'
import './ResetPassword.css'

function ResetPassword() {
  const [searchParams] = useSearchParams()
  const urlToken = searchParams.get('token') || ''

  const [manualToken, setManualToken] = useState(null)
  const token = manualToken !== null ? manualToken : urlToken
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  const validate = () => {
    const nextErrors = {}
    const trimmedToken = token.trim()

    if (!trimmedToken) {
      nextErrors.token = 'Reset token is required.'
    }

    if (!password) {
      nextErrors.password = 'New password is required.'
    } else if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.'
    } else if (password.length > 128) {
      nextErrors.password = 'Password cannot exceed 128 characters.'
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password.'
    } else if (password && confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }

    return nextErrors
  }

  const handleFieldChange = (field, setter) => (event) => {
    setter(event.target.value)
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
    if (feedback) {
      setFeedback(null)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const nextErrors = validate()

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setIsSubmitting(true)
    setErrors({})
    setFeedback(null)

    try {
      await resetPassword({
        token: token.trim(),
        password,
      })

      setIsSuccess(true)
      setPassword('')
      setConfirmPassword('')
      setManualToken('')
    } catch (err) {
      if (err?.errors && typeof err.errors === 'object') {
        setErrors(err.errors)
      }
      setFeedback({
        type: 'error',
        title: err?.status === 0 ? 'Connection Error' : 'Reset Failed',
        message:
          err?.message ||
          'Unable to reset password. Your reset token may be invalid or expired.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="forgot-page">
      <header className="forgot-header">
        <Link to="/" className="forgot-logo" title="FixIt - Back to Home">
          <span className="forgot-logo__icon" aria-hidden="true">
            <Wrench size={20} strokeWidth={2.4} />
          </span>
          <span>FixIt</span>
        </Link>
        <p className="forgot-header__tagline">
          Smart Complaint & Maintenance Management System
        </p>
      </header>

      <main className="forgot-card">
        {isSuccess ? (
          <div className="forgot-success-content" role="status" aria-live="polite">
            <div className="forgot-success-badge" aria-hidden="true">
              <CheckCircle2 size={36} />
            </div>

            <h2>Password Updated!</h2>
            <p className="forgot-success-text">
              Your FixIt account password has been reset successfully. You can now sign in using
              your new password.
            </p>

            <div className="forgot-success-actions">
              <Link to="/login" className="btn btn-primary btn-lg">
                Proceed to Login
              </Link>
              <Link to="/" className="btn btn-secondary">
                Back to Home
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="forgot-icon-badge" aria-hidden="true">
              <ShieldCheck size={26} />
            </div>

            <h1 className="forgot-title">Reset Your Password</h1>
            <p className="forgot-description">
              Enter your reset token and choose a strong new password (at least 8 characters) to
              regain access to your FixIt account.
            </p>

            <form className="forgot-form" onSubmit={handleSubmit} noValidate>
              {feedback && (
                <div className={`forgot-alert forgot-alert--${feedback.type}`} role="alert">
                  <AlertCircle size={18} />
                  <div>
                    <strong>{feedback.title}</strong>
                    <span>{feedback.message}</span>
                  </div>
                </div>
              )}

              <div className="forgot-field">
                <label htmlFor="reset-token">Reset Token</label>
                <div className="forgot-input-wrap">
                  <KeyRound size={18} className="forgot-input-icon" aria-hidden="true" />
                  <input
                    id="reset-token"
                    name="token"
                    type="text"
                    placeholder="Paste your password reset token"
                    value={token}
                    onChange={handleFieldChange('token', setManualToken)}
                    aria-invalid={Boolean(errors.token)}
                    aria-describedby={errors.token ? 'reset-token-error' : undefined}
                    autoComplete="off"
                  />
                </div>
                {urlToken && (
                  <p className="reset-token-hint">
                    Token loaded automatically from your email reset link.
                  </p>
                )}
                {errors.token && (
                  <p id="reset-token-error" className="forgot-error" role="alert">
                    <AlertCircle size={15} />
                    <span>{errors.token}</span>
                  </p>
                )}
              </div>

              <div className="forgot-field">
                <label htmlFor="new-password">New Password</label>
                <div className="forgot-input-wrap reset-input-wrap">
                  <Lock size={18} className="forgot-input-icon" aria-hidden="true" />
                  <input
                    id="new-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className="reset-input--has-toggle"
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={handleFieldChange('password', setPassword)}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'new-password-error' : undefined}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="reset-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && (
                  <p id="new-password-error" className="forgot-error" role="alert">
                    <AlertCircle size={15} />
                    <span>{errors.password}</span>
                  </p>
                )}
              </div>

              <div className="forgot-field">
                <label htmlFor="confirm-new-password">Confirm New Password</label>
                <div className="forgot-input-wrap reset-input-wrap">
                  <Lock size={18} className="forgot-input-icon" aria-hidden="true" />
                  <input
                    id="confirm-new-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    className="reset-input--has-toggle"
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={handleFieldChange('confirmPassword', setConfirmPassword)}
                    aria-invalid={Boolean(errors.confirmPassword)}
                    aria-describedby={
                      errors.confirmPassword ? 'confirm-new-password-error' : undefined
                    }
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="reset-password-toggle"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p id="confirm-new-password-error" className="forgot-error" role="alert">
                    <AlertCircle size={15} />
                    <span>{errors.confirmPassword}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg forgot-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="spinner" aria-hidden="true" />
                    <span>Resetting Password...</span>
                  </>
                ) : (
                  <span>Reset Password</span>
                )}
              </button>
            </form>

            <footer className="forgot-footer">
              <Link to="/forgot-password" className="forgot-nav-link">
                <ArrowLeft size={16} />
                <span>Request New Link</span>
              </Link>
              <span className="forgot-divider" aria-hidden="true">
                •
              </span>
              <Link to="/login" className="forgot-nav-link">
                <span>Back to Login</span>
              </Link>
              <span className="forgot-divider" aria-hidden="true">
                •
              </span>
              <Link to="/" className="forgot-nav-link">
                <Home size={15} />
                <span>Home</span>
              </Link>
            </footer>
          </>
        )}
      </main>
    </div>
  )
}

export default ResetPassword

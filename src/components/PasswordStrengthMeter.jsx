import { passwordStrength } from '../utils/validation'

export default function PasswordStrengthMeter({ password }) {
  if (!password) return null
  const { score, label, color } = passwordStrength(password)
  return (
    <div style={{ marginTop: '0.4rem' }} aria-live="polite">
      <div style={{ height: 6, borderRadius: 999, background: '#e5e7eb', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.max(12, (score / 5) * 100)}%`, background: color, transition: 'width 0.2s ease' }} />
      </div>
      <span style={{ fontSize: '0.78rem', color, fontWeight: 600 }}>
        Password strength: {label}
        {label === 'Weak' ? ' — add numbers and letters together' : ''}
      </span>
    </div>
  )
}

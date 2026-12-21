import { Link } from 'react-router-dom'

function NotFound() {
  return (
    <main
      style={{
        minHeight: '70vh',
        display: 'grid',
        placeItems: 'center',
        padding: '2rem 1rem',
        textAlign: 'center',
      }}
    >
      <div>
        <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>Page not found</h1>
        <p style={{ color: 'var(--muted, #5b6b82)', marginBottom: '1.25rem' }}>
          The page you are looking for does not exist or was moved.
        </p>
        <Link to="/" className="btn btn-primary">
          Go to Home
        </Link>
      </div>
    </main>
  )
}

export default NotFound

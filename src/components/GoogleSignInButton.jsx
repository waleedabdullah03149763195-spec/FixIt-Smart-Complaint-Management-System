import { useEffect, useRef, useState } from 'react'
import './GoogleSignInButton.css'

// "Sign in with Google" (Google Identity Services).
//
// The button only appears when VITE_GOOGLE_CLIENT_ID is set at build
// time (same OAuth Web Client ID as the backend's GOOGLE_CLIENT_ID).
// Without it this component renders nothing — no broken UI, and the
// email/password form keeps working exactly as before.
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()

let gisScriptPromise = null
let gisInitializedFor = null
let credentialHandler = null

function loadGoogleIdentityServices() {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => {
        gisScriptPromise = null
        reject(new Error('Could not load Google sign-in.'))
      }
      document.head.appendChild(script)
    })
  }
  return gisScriptPromise
}

export default function GoogleSignInButton({
  onCredential,
  onError,
  text = 'continue_with',
}) {
  const buttonRef = useRef(null)
  const [showFallback, setShowFallback] = useState(false)
  const [ready, setReady] = useState(false)
  const handlerRef = useRef(onCredential)
  const errorRef = useRef(onError)
  useEffect(() => {
    handlerRef.current = onCredential
    errorRef.current = onError
  }, [onCredential, onError])

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined
    let cancelled = false
    credentialHandler = (response) => handlerRef.current?.(response)

    loadGoogleIdentityServices()
      .then(() => {
        if (cancelled || !buttonRef.current || !window.google?.accounts?.id) {
          return
        }
        // initialize() once per page load; the callback forwards to
        // whichever page (Login/Register) currently shows the button.
        if (gisInitializedFor !== GOOGLE_CLIENT_ID) {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response) => credentialHandler?.(response),
            auto_select: false,
            cancel_on_tap_outside: true,
          })
          gisInitializedFor = GOOGLE_CLIENT_ID
        }
        setReady(true)
        buttonRef.current.innerHTML = ''
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'center',
          width: 320,
        })
      })
      .catch((error) => {
        if (!cancelled) errorRef.current?.(error)
      })

    return () => {
      cancelled = true
    }
  }, [text])

  if (!GOOGLE_CLIENT_ID) return null

  const handleContinue = () => {
    credentialHandler = (response) => handlerRef.current?.(response)
    if (!window.google?.accounts?.id) {
      setShowFallback(true)
      return
    }
    // Account chooser for ANY Gmail account (not only the signed-in one).
    window.google.accounts.id.prompt((notification) => {
      if (
        notification.isNotDisplayed?.() ||
        notification.isSkippedMoment?.()
      ) {
        setShowFallback(true)
      }
    })
  }

  return (
    <div className="google-signin">
      <div className="google-signin__divider" aria-hidden="true">
        <span>or</span>
      </div>
      <button
        type="button"
        className="google-signin__continue"
        onClick={handleContinue}
        disabled={!ready}
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/>
        </svg>
        Continue with Google
      </button>
      <div
        className="google-signin__button"
        ref={buttonRef}
        style={{ display: showFallback ? 'flex' : 'none', marginTop: showFallback ? '0.75rem' : 0 }}
      />
    </div>
  )
}

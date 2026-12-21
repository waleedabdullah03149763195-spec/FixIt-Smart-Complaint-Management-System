import { useEffect, useRef } from 'react'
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
  text = 'signin_with',
}) {
  const buttonRef = useRef(null)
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
          })
          gisInitializedFor = GOOGLE_CLIENT_ID
        }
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

  return (
    <div className="google-signin">
      <div className="google-signin__divider" aria-hidden="true">
        <span>or</span>
      </div>
      <div className="google-signin__button" ref={buttonRef} />
    </div>
  )
}

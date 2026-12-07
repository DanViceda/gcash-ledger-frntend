//Login.jsx
import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import './Login.css'

function LoginPage() {
  const { signIn, user, checking } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [usernameErrorLeaving, setUsernameErrorLeaving] = useState(false)
  const [passwordErrorLeaving, setPasswordErrorLeaving] = useState(false)

  const usernameErrorTimer = useRef(null)
  const passwordErrorTimer = useRef(null)

  useEffect(() => () => {
    window.clearTimeout(usernameErrorTimer.current)
    window.clearTimeout(passwordErrorTimer.current)
  }, [])

  function dismissError(field) {
    const isUsername = field === 'username'
    const currentMessage = isUsername
      ? usernameError
      : passwordError

    if (!currentMessage) return

    const setLeaving = isUsername
      ? setUsernameErrorLeaving
      : setPasswordErrorLeaving

    const setMessage = isUsername
      ? setUsernameError
      : setPasswordError

    const timer = isUsername
      ? usernameErrorTimer
      : passwordErrorTimer

    setLeaving(true)
    window.clearTimeout(timer.current)

    timer.current = window.setTimeout(() => {
      setMessage('')
      setLeaving(false)
    }, 180)
  }

  if (checking) {
    return (
      <div className="screen-loading">
        <span className="spinner" />
        Loading secure workspace…
      </div>
    )
  }

  if (user) return <Navigate to="/" replace />

  async function submit(event) {
    event.preventDefault()

    window.clearTimeout(usernameErrorTimer.current)
    window.clearTimeout(passwordErrorTimer.current)

    setUsernameError('')
    setPasswordError('')
    setUsernameErrorLeaving(false)
    setPasswordErrorLeaving(false)

    if (!username.trim()) {
      setUsernameError('Enter your username.')
      return
    }

    if (!password) {
      setPasswordError('Enter your password.')
      return
    }

    setBusy(true)

    try {
      await signIn(username.trim(), password)
      notify('Signed in.', 'success')

      navigate(location.state?.from || '/', {
        replace: true
      })
    } catch (err) {
      setPasswordError(
        err.response?.status === 401
          ? 'Username or password is incorrect.'
          : errorMessage(err, 'Sign in failed.')
      )

      setPasswordErrorLeaving(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gcl-auth">

      {/* Left branding panel */}
      <aside className="gcl-auth__hero">

        <p className="gcl-auth__promo">
          Keep your cash in,<br />
          {' '}cash out and load records<br />
          {' '}in one place.
        </p>

        {/* Oversized brand-inspired hexagonal shape */}
        <svg
          className="gcl-auth__shape"
          viewBox="0 0 660 870"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient
              id="gcl-auth-shape-gradient"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop
                offset="0%"
                stopColor="#FFFFFF"
                stopOpacity="0.19"
              />

              <stop
                offset="100%"
                stopColor="#FFFFFF"
                stopOpacity="0.025"
              />
            </linearGradient>
          </defs>

          <path
            d="M445 315
               L835 540
               L835 990
               L445 1215
               L55 990
               L55 540 Z
               M445 465
               L185 615
               L185 915
               L445 1065
               L705 915
               L705 615 Z"
            fill="url(#gcl-auth-shape-gradient)"
            fillRule="evenodd"
          />
        </svg>
      </aside>

      {/* Right login panel */}
      <main className="gcl-auth__main">

        <section
          className="gcl-auth__card"
          aria-labelledby="gcl-auth-title"
        >

          {/* Logo and heading */}
          <header className="gcl-auth__header">

            <img
              className="gcl-auth__logo"
              src={`${import.meta.env.BASE_URL}gcashledger-logo.svg`}
              alt="GCash Ledger"
              width="100"
              height="100"
            />

            <h1 id="gcl-auth-title">Sign In</h1>

            <p>
              Enter your email and password below to sign in.
            </p>

          </header>

          {/* Authentication form */}
          <form
            onSubmit={submit}
            className="gcl-auth__form"
          >

            {/* Email field */}
            <div className="gcl-auth__field">

              <label htmlFor="gcl-username">
                Email
              </label>

              <input
                id="gcl-username"
                type="text"
                placeholder="Enter your email"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  dismissError('username')
                }}
                aria-invalid={
                  !!usernameError && !usernameErrorLeaving
                }
                aria-describedby={
                  usernameError && !usernameErrorLeaving
                    ? 'username-error'
                    : undefined
                }
                autoFocus
              />

              {usernameError && (
                <small
                  className={`gcl-auth__error ${
                    usernameErrorLeaving ? 'is-exiting' : ''
                  }`}
                  id="username-error"
                  role={
                    usernameErrorLeaving ? undefined : 'alert'
                  }
                  aria-hidden={usernameErrorLeaving}
                >
                  {usernameError}
                </small>
              )}

            </div>

            {/* Password field */}
            <div className="gcl-auth__field">

              <label htmlFor="gcl-password">
                Password
              </label>

              <div className="gcl-auth__password">

                <input
                  id="gcl-password"
                  type={visible ? 'text' : 'password'}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    dismissError('password')
                  }}
                  aria-invalid={
                    !!passwordError && !passwordErrorLeaving
                  }
                  aria-describedby={
                    passwordError && !passwordErrorLeaving
                      ? 'password-error'
                      : undefined
                  }
                />

                <button
                  type="button"
                  className="gcl-auth__toggle"
                  onClick={() => setVisible(!visible)}
                  aria-label={
                    visible ? 'Hide password' : 'Show password'
                  }
                >
                  {visible
                    ? <EyeOff size={20} />
                    : <Eye size={20} />
                  }
                </button>

              </div>

              {passwordError && (
                <small
                  className={`gcl-auth__error ${
                    passwordErrorLeaving ? 'is-exiting' : ''
                  }`}
                  id="password-error"
                  role={
                    passwordErrorLeaving ? undefined : 'alert'
                  }
                  aria-hidden={passwordErrorLeaving}
                >
                  {passwordError}
                </small>
              )}

            </div>

            {/* Forgot password */}
            <button
              type="button"
              className="gcl-auth__forgot"
              disabled
              aria-disabled="true"
            >
              Forgot password?
            </button>

            {/* Primary sign-in button */}
            <button
              type="submit"
              className="gcl-auth__submit"
              disabled={busy}
            >
              {busy ? (
                <>
                  <span className="spinner spinner-light" />
                  Signing in…
                </>
              ) : (
                'Sign In'
              )}
            </button>

          </form>

          {/* Divider */}
          <div className="gcl-auth__divider">
            <span>or</span>
          </div>

          {/* Google sign-in placeholder */}
          <button
            type="button"
            className="gcl-auth__google"
            disabled
            aria-disabled="true"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 48 48"
              aria-hidden="true"
              focusable="false"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
              />

              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.23 5.48-4.74 7.18l7.73 6C44.44 38.03 46.98 31.88 46.98 24.55Z"
              />

              <path
                fill="#FBBC05"
                d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56Z"
              />

              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
              />
            </svg>

            Sign in using Google
          </button>

          {/* Sign-up placeholder */}
          <p className="gcl-auth__signup">
            Don’t have an account?{' '}
            <button
              type="button"
              disabled
              aria-disabled="true"
            >
              Sign up here
            </button>
          </p>

        </section>
      </main>
    </div>
  )
}

export default LoginPage

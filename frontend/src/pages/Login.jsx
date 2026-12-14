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

      <main className="gcl-auth__main">

        <section
          className="gcl-auth__card"
          aria-labelledby="gcl-auth-title"
        >

          {/* Logo and heading */}
          <header className="gcl-auth__header">

            <div className="login-brand">
              <img
                className="gcl-auth__logo"
                src={`${import.meta.env.BASE_URL}gcashledger-logo.svg`}
                alt=""
                width="33"
                height="33"
              />
              GCash Ledger
            </div>
            <h1 id="gcl-auth-title">Sign in</h1>

            <p>
              Enter your administrator username and password.
            </p>

          </header>

          {/* Authentication form */}
          <form
            onSubmit={submit}
            className="gcl-auth__form"
          >

            {/* Username field */}
            <div className="gcl-auth__field">

              <label htmlFor="gcl-username">
                Username
              </label>

              <input
                id="gcl-username"
                type="text"
                placeholder="Enter your username"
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

        </section>
      </main>
    </div>
  )
}

export default LoginPage

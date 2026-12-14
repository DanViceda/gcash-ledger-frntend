import { useState } from 'react'
import { Check, Eye, EyeOff, LogOut, LockKeyhole, Info, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { changePassword, errorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import PageHeading from '../components/ui/PageHeading'
import './Settings.css'
const passwordFields = [
  { key: 'current', label: 'Current Password', autoComplete: 'current-password' },
  { key: 'next', label: 'New Password', autoComplete: 'new-password' },
  { key: 'confirm', label: 'Confirm New Password', autoComplete: 'new-password' },
]

function SettingsPage() {
  const { user, signOut, setUser } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!currentPassword) { setError('Enter your current password.'); return }
    if (Array.from(newPassword).length < 12) { setError('Use a new password with at least 12 characters.'); return }
    if (new TextEncoder().encode(newPassword).length > 72) { setError('The new password must be no more than 72 UTF-8 bytes.'); return }
    if (newPassword === currentPassword) { setError('Choose a new password that is different from your current password.'); return }
    if (newPassword !== confirmPassword) { setError('The new password entries do not match.'); return }
    setBusy(true)
    try {
      await changePassword(currentPassword, newPassword, confirmPassword)
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
      setVisible({ current: false, next: false, confirm: false })
      notify('Password changed. Sign in again with your new password.', 'success')
      setUser(null)
      navigate('/login')
    } catch (err) { setError(errorMessage(err, 'Could not change password.')) }
    finally { setBusy(false) }
  }

  async function handleSignOut() {
    try { await signOut() } finally { navigate('/login') }
  }

  const values = { current: currentPassword, next: newPassword, confirm: confirmPassword }
  const setters = { current: setCurrentPassword, next: setNewPassword, confirm: setConfirmPassword }

  return <div className="settings-page"><header className="settings-page-heading"><PageHeading title="Settings"/><p>Manage your administrator account and security settings.</p></header><div className="settings-grid">
    <section className="panel settings-card account-card"><h2 className="settings-section-title">Administrator Account</h2><div className="admin-profile"><span className="settings-icon"><UserRound size={26}/></span><div className="admin-profile-copy"><strong>{user?.username || '—'}</strong><span className="admin-role">Administrator</span><small>System administrator account.</small></div></div><button className="button settings-signout" onClick={handleSignOut}><LogOut size={16}/>Sign out</button></section>
    <section className="panel settings-card password-card"><header className="security-heading"><span className="security-heading-icon"><LockKeyhole size={19}/></span><div><h2>Change Password</h2><p>Update your administrator password to keep your account secure.</p></div></header><div className="password-card-body">{error && <div className="alert alert-error" role="alert">{error}</div>}
      <form onSubmit={submit} className="form-stack password-form">
        {passwordFields.map(({ key, label, autoComplete }) => <label className="field" key={key}>
          <span>{label}</span>
          <span className="password-input-wrap"><input required type={visible[key] ? 'text' : 'password'} autoComplete={autoComplete} aria-describedby={key === 'next' ? 'password-help' : undefined} maxLength="72" placeholder={key === 'current' ? 'Enter your current password' : key === 'next' ? 'Enter a new password' : 'Confirm your new password'} value={values[key]} onChange={(event) => setters[key](event.target.value)} />
            <button type="button" className="password-visibility" aria-label={`${visible[key] ? 'Hide' : 'Show'} ${label}`} aria-pressed={visible[key]} onClick={() => setVisible((state) => ({ ...state, [key]: !state[key] }))}>{visible[key] ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
          </span>
          {key === 'next' && <small id="password-help" className="password-requirements">At least 12 characters and no more than 72 UTF-8 bytes.</small>}
        </label>)}
        <aside className="settings-session-notice"><Info size={17}/><p>Changing your password will end your current session. You will need to sign in again using your new password.</p></aside>
        <button className="button button-primary" disabled={busy}>{busy ? <><span className="spinner spinner-light"/> Updating…</> : <><Check size={16}/> Update password</>}</button>
      </form></div>
    </section>
  </div></div>
}

export default SettingsPage


import { useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Wallet,
} from 'lucide-react'
import {
  NavLink,
  useNavigate,
} from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AppLayout.css'


/* ==================== NAVIGATION ITEMS ==================== */

const navItems = [
  {
    to: '/',
    label: 'Overview',
    icon: LayoutDashboard,
    end: true,
  },
  {
    to: '/transactions',
    label: 'Transactions',
    icon: ArrowLeftRight,
  },
  {
    to: '/customers',
    label: 'Customers',
    icon: Users,
  },
  {
    to: '/balances',
    label: 'Balances',
    icon: Wallet,
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: ChartNoAxesCombined,
  },
]


function Shell({ children }) {
  const { user, signOut } = useAuth()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [now, setNow] = useState(() => new Date())

  const navigate = useNavigate()
  const displayName =
    user?.username ||
    user?.email?.split('@')[0] ||
    'User'


  /* ==================== LOCAL CLOCK ==================== */

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])


  /* ==================== SIGN OUT ==================== */

  async function handleLogout() {
    setSigningOut(true)

    try {
      await signOut()
      navigate('/login')
    } finally {
      setSigningOut(false)
    }
  }


  return (
    <div className="app-shell">

      {/* Mobile navigation overlay */}
      {mobileOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}


      {/* ==================== SIDEBAR ==================== */}

      <aside
        className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}
      >

        {/* Brand */}
        <div className="brand">
          <img
            className="brand-logo"
            src={`${import.meta.env.BASE_URL}gcashledger-logo.svg`}
            alt=""
            aria-hidden="true"
          />
          <span>Gcash Ledger</span>
        </div>


        {/* Main navigation */}
        <nav
          className="side-nav"
          aria-label="Main navigation"
        >

          <p className="nav-caption">Menu</p>

          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}

        </nav>


        {/* Secondary navigation */}
        <div className="sidebar-bottom">

          <nav
            className="side-nav-secondary"
            aria-label="Other navigation"
          >

            <p className="nav-caption">Other</p>

            <NavLink
              to="/settings"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'active' : ''}`
              }
            >
              <Settings size={19} strokeWidth={1.8} />
              <span>Settings</span>
            </NavLink>

            <button
              type="button"
              className="nav-link signout-link"
              disabled={signingOut}
              onClick={handleLogout}
            >
              <LogOut size={19} strokeWidth={1.8} />

              <span>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </span>
            </button>

          </nav>


          {/* User profile */}
          <div className="profile-row">

            <span className="avatar">
              {user?.username?.slice(0, 1).toUpperCase() || 'A'}
            </span>

            <div className="profile-name">
              <strong>{user?.username}</strong>
              <small>Administrator</small>
            </div>

          </div>

        </div>

      </aside>


      {/* ==================== MAIN CONTENT ==================== */}

      <main className="main-area">
        <header className="welcome-topbar">
          <svg
            className="welcome-topbar__shape"
            viewBox="0 0 660 870"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M445 315 L835 540 L835 990 L445 1215 L55 990 L55 540 Z M445 465 L185 615 L185 915 L445 1065 L705 915 L705 615 Z"
              fill="currentColor"
              fillRule="evenodd"
            />
          </svg>
          <div className="welcome-topbar__intro">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </button>

            <div className="welcome-topbar__greeting">
              <h1 title={`Welcome back, ${displayName}`}>Welcome back, {displayName}</h1>
              <p>Stay on top of your daily cash flow.</p>
            </div>
          </div>

          <div className="welcome-topbar__time" aria-label="Manila time">
            <span className="welcome-topbar__clock" aria-label="Current time in Manila">
              {new Intl.DateTimeFormat('en-PH', {
                timeZone: 'Asia/Manila',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
              }).format(now)}
            </span>
            <span className="welcome-topbar__date">
              {new Intl.DateTimeFormat('en-PH', {
                timeZone: 'Asia/Manila',
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              }).format(now)}
            </span>
          </div>
        </header>

        <div className="page-wrap">
          {children}
        </div>

      </main>

    </div>
  )
}

export default Shell

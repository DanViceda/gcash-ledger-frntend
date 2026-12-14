
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  X,
  Clock3,
  Settings,
  Users,
  Wallet,
} from 'lucide-react'
import {
  NavLink,
  useLocation,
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
  const { pathname } = useLocation()
  const page = navItems.find(item => item.to === pathname)?.label ??
    (pathname === '/transactions/new' ? 'New transaction' : 'Settings')
  const [collapsed, setCollapsed] = useState(false)
  const menuTrigger = useRef(null)
  const closeButton = useRef(null)

  useEffect(() => {
    if (!mobileOpen) return
    const trigger = menuTrigger.current
    closeButton.current?.focus()
    const desktop = window.matchMedia('(min-width: 961px)')
    const close = () => setMobileOpen(false)
    function escape(event) {
      if (event.key === 'Escape') close()
    }
    desktop.addEventListener('change', close)
    window.addEventListener('keydown', escape)
    return () => {
      desktop.removeEventListener('change', close)
      window.removeEventListener('keydown', escape)
      trigger?.focus()
    }
  }, [mobileOpen])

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
    <div className="app-shell" data-collapsed={collapsed}>

      {/* Mobile navigation overlay */}
      {mobileOpen && (
        <button
          className="mobile-scrim" tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}


      {/* ==================== SIDEBAR ==================== */}

      <aside id="navigation" aria-label="Navigation"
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
          <span>GCash Ledger</span>
          <button type="button" className="icon-button collapse-nav" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}>
            <PanelLeft size={16}/>
          </button>
          <button type="button" className="icon-button close-nav" ref={closeButton}
            aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={18}/></button>
        </div>


        {/* Main navigation */}
        <nav
          className="side-nav"
          aria-label="Main navigation"
        >

          <p className="nav-caption">Menu</p>

          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to} aria-label={label} title={collapsed ? label : undefined}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}

        </nav>


        {/* Secondary navigation */}
        <nav
          className="side-nav-secondary"
          aria-label="Other navigation"
        >

          <p className="nav-caption">Other</p>

          <NavLink
            to="/settings" aria-label="Settings" title={collapsed ? "Settings" : undefined}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `nav-link ${isActive ? 'active' : ''}`
            }
          >
            <Settings size={17} strokeWidth={1.8} />
            <span>Settings</span>
          </NavLink>

        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="nav-link signout-link" aria-label="Sign out" title="Sign out"
            disabled={signingOut}
            onClick={handleLogout}
          >
            <LogOut size={17} strokeWidth={1.8} />

            <span>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </span>
          </button>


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

      <main className="main-area" inert={mobileOpen}>
        <div className="page-wrap">
          <div className="shell-meta">
            <button className="icon-button mobile-menu" ref={menuTrigger} onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen} aria-controls="navigation" aria-label="Open navigation">
              <Menu size={19}/>
            </button>
            <div className="breadcrumb"><span>GCash Ledger</span><span aria-hidden="true">/</span>{page}</div>
            <div className="manila-time" aria-label="Manila time" title="Philippine time">
              <span className="date">
                {new Intl.DateTimeFormat('en-PH', {
                  timeZone: 'Asia/Manila',
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                }).format(now)}
              </span>
              <Clock3 size={14}/>
              <span className="clock" aria-label="Current time in Manila">
                {new Intl.DateTimeFormat('en-PH', {
                  timeZone: 'Asia/Manila',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                }).format(now)}
              </span>
            </div>
          </div>
          {children}
        </div>

      </main>

    </div>
  )
}

export default Shell

import { Headphones, Mic, Waves } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { useAuth } from '../lib/auth'
import { IconArrowUpRight, IconCalendarSm, IconClients, IconCollapse } from './staad/icons'

/* The STAAD app shell: floating rail on the left, pill bar on top. Same markup
   and classes as STAAD's own Shell, so styles/staad-design.css draws it. */

const lucide = (I: typeof Waves) =>
  function Icon({ size = 20 }: { size?: number }) {
    return <I size={size} strokeWidth={1.6} />
  }

const NAV = [
  { href: '/', label: 'Clients', Icon: IconClients, match: ['/clients', '/sessions'] },
  { href: '/descent', label: 'Sensory Descent', Icon: lucide(Waves) },
  { href: '/journeys', label: 'Guided Journeys', Icon: lucide(Headphones) },
  { href: '/studio', label: 'Recording Studio', Icon: lucide(Mic) },
]

const COLLAPSE_KEY = 'rs-sidebar-collapsed'
const AUTO_COLLAPSE_AT = 900

function initials(name?: string) {
  if (!name) return '—'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '—'
}

export function Layout() {
  const { me } = useAuth()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [autoCollapsed, setAutoCollapsed] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width:${AUTO_COLLAPSE_AT}px)`)
    const sync = () => setAutoCollapsed(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      } catch {}
      return !c
    })

  const isActive = (href: string, match: string[] = []) =>
    href === '/' ? pathname === '/' || match.some((m) => pathname.startsWith(m)) : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <div className={`staad-ui app${collapsed || autoCollapsed ? ' collapsed' : ''}`}>
      <nav className="sb" aria-label="Main">
        <Link to="/" className="sb-brand" aria-label="Home">
          <span className="sb-mark sb-mark--logo">
            <img src="/staad-emblem.svg" alt="" width={30} height={30} />
          </span>
          <span className="sb-word">STAAD</span>
        </Link>

        <div className="sb-prof">
          <span className="av av--user">{initials(me?.name)}</span>
          <span className="prof-text">
            <span style={{ display: 'block', fontSize: 13.5, lineHeight: '20px', fontWeight: 700, color: 'var(--ink)' }}>{me?.name ?? 'Therapist'}</span>
            <span style={{ fontSize: 11, lineHeight: '16px', fontWeight: 700, color: 'var(--muted)' }}>Relaxation modules</span>
          </span>
        </div>

        <div className="sb-nav">
          {NAV.map(({ href, label, Icon, match }) => (
            <Link key={href} to={href} className={`nav-item${isActive(href, match) ? ' active' : ''}`}>
              <span className="nav-ic">
                <Icon />
              </span>
              <span className="nav-label">{label}</span>
            </Link>
          ))}
        </div>

        <div className="sb-foot">
          <button className="nav-item collapse-row" type="button" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <span className="nav-ic collapse-ic">
              <IconCollapse />
            </span>
            <span className="nav-label">Collapse</span>
          </button>
        </div>
      </nav>

      <main className="main">
        <div className="wrap">
          <TopBar />
          <div>
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  )
}

/** STAAD's pill bar: today's date and a shortcut into a session. */
function TopBar() {
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <div className="topbar">
      <div className="pill-bar">
        <div className="date-chip">
          <span className="date-chip__ic">
            <IconCalendarSm />
          </span>
          <span className="date-chip__t">{today}</span>
        </div>
        <span className="ticks" aria-hidden="true" />
        <span style={{ flex: 1 }} />
        <span className="hidden pr-2 text-[13px] font-bold text-white/70 md:inline">Start a relaxation session</span>
        <Link className="round-btn" to="/descent" aria-label="Start Sensory Descent">
          <IconArrowUpRight />
        </Link>
      </div>
    </div>
  )
}

import { Headphones, Mic, Radio, Square, Waves } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, matchPath, Outlet, useLocation, useRoutes, type Location } from 'react-router'
import { confirmStop, KeepAliveContext, SessionVisibleContext, type KeptSession } from '../lib/keepAlive'
import { DescentPage } from '../pages/DescentPage'
import { JourneyRunPage } from '../pages/JourneyRunPage'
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

/** Pages that run a live session. They render in their own slots so a session
    keeps running when the therapist opens another page. */
const SESSION_ROUTES = [
  { path: '/descent', element: <DescentPage /> },
  { path: '/journeys/:id/run', element: <JourneyRunPage /> },
]
const isSessionPath = (p: string) => SESSION_ROUTES.some((r) => matchPath(r.path, p))

function SessionSlot({ location, visible }: { location: Location; visible: boolean }) {
  const el = useRoutes(SESSION_ROUTES, location)
  return (
    <SessionVisibleContext.Provider value={visible}>
      <div hidden={!visible}>{el}</div>
    </SessionVisibleContext.Provider>
  )
}

const COLLAPSE_KEY = 'rs-sidebar-collapsed'
const AUTO_COLLAPSE_AT = 900

function initials(name?: string) {
  if (!name) return '—'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '—'
}

export function Layout() {
  const { me } = useAuth()
  const location = useLocation()
  const { pathname } = location
  // Running sessions, by pathname, with what to call them in the return bar.
  const [kept, setKept] = useState<Map<string, { loc: Location } & KeptSession>>(() => new Map())
  const keep = useCallback((loc: Location, info: KeptSession) => {
    setKept((m) => {
      const was = m.get(loc.pathname)
      return was?.label === info.label && was.running === info.running ? m : new Map(m).set(loc.pathname, { loc, ...info })
    })
  }, [])
  const stops = useRef(new Map<string, () => void>())
  const setStop = useCallback((p: string, stop: (() => void) | null) => {
    if (stop) stops.current.set(p, stop)
    else stops.current.delete(p)
  }, [])
  const release = useCallback((p: string) => {
    setKept((m) => {
      if (!m.has(p)) return m
      const n = new Map(m)
      n.delete(p)
      return n
    })
  }, [])
  const keepAlive = useMemo(() => ({ keep, release, setStop }), [keep, release, setStop])
  const onSession = isSessionPath(pathname)
  const slots: Location[] = [...kept.values()].map((k) => k.loc)
  if (onSession && !kept.has(pathname)) slots.push(location)
  const away = [...kept.entries()].filter(([p]) => p !== pathname)

  // Closing or reloading the tab would end a running session.
  const anyRunning = [...kept.values()].some((k) => k.running)
  useEffect(() => {
    if (!anyRunning) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [anyRunning])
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
            {away.map(([p, k]) => (
              <div
                key={p}
                className="mb-6 flex flex-wrap items-center gap-3 rounded-[26px] bg-brand py-2 pl-5 pr-2 text-sm font-semibold text-white shadow-[var(--shadow-lift)]"
              >
                <Radio size={18} className={`flex-none text-lime ${k.running ? 'animate-pulse' : ''}`} />
                <span className="min-w-0 flex-1">
                  {k.running
                    ? `${k.label} is still running, and the client still sees and hears it.`
                    : `${k.label} has ended. Its after-session notes are waiting.`}
                </span>
                {k.running && (
                  <button
                    type="button"
                    onClick={() => confirmStop() && stops.current.get(p)?.()}
                    className="flex flex-none items-center gap-1.5 rounded-full bg-danger px-4 py-2 text-xs font-extrabold text-white"
                  >
                    <Square size={12} fill="currentColor" /> Stop session
                  </button>
                )}
                <Link to={k.loc.pathname + k.loc.search} className="flex-none rounded-full bg-lime px-4 py-2 text-xs font-extrabold text-[#0b0b0b]">
                  {k.running ? 'Return to session' : 'Open the notes'}
                </Link>
              </div>
            ))}
            <KeepAliveContext.Provider value={keepAlive}>
              {slots.map((loc) => (
                <SessionSlot key={loc.pathname} location={loc} visible={loc.pathname === pathname} />
              ))}
            </KeepAliveContext.Provider>
            {!onSession && <Outlet />}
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

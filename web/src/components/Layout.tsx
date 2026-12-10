import { ArrowUpRight, Headphones, Mic, PanelLeftClose, Radio, Waves } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, matchPath, Outlet, useLocation, useRoutes, type Location } from 'react-router'
import { KeepAliveContext, SessionVisibleContext } from '../lib/keepAlive'
import { DescentPage } from '../pages/DescentPage'
import { JourneyRunPage } from '../pages/JourneyRunPage'
import { useAuth } from '../lib/auth'
import { IconClients } from './staad/icons'

/* The shell: a dark pine rail on the left (a bottom bar on phones) and a light,
   airy work area with a quiet greeting strip on top. */

const NAV = [
  { href: '/', label: 'Clients', Icon: () => <IconClients size={20} />, match: ['/clients', '/sessions'] },
  { href: '/descent', label: 'Sensory Descent', Icon: () => <Waves size={20} strokeWidth={1.6} /> },
  { href: '/journeys', label: 'Guided Journeys', Icon: () => <Headphones size={20} strokeWidth={1.6} /> },
  { href: '/studio', label: 'Recording Studio', Icon: () => <Mic size={20} strokeWidth={1.6} /> },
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
const AUTO_COLLAPSE_AT = 980

function initials(name?: string) {
  if (!name) return '—'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '—'
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function Layout() {
  const { me } = useAuth()
  const location = useLocation()
  const { pathname } = location
  // Running sessions, by pathname, with what to call them in the return bar.
  const [kept, setKept] = useState<Map<string, { loc: Location; label: string }>>(() => new Map())
  const keep = useCallback((loc: Location, label: string) => {
    setKept((m) => (m.get(loc.pathname)?.label === label ? m : new Map(m).set(loc.pathname, { loc, label })))
  }, [])
  const release = useCallback((p: string) => {
    setKept((m) => {
      if (!m.has(p)) return m
      const n = new Map(m)
      n.delete(p)
      return n
    })
  }, [])
  const keepAlive = useMemo(() => ({ keep, release }), [keep, release])
  const onSession = isSessionPath(pathname)
  const slots: Location[] = [...kept.values()].map((k) => k.loc)
  if (onSession && !kept.has(pathname)) slots.push(location)
  const away = [...kept.entries()].filter(([p]) => p !== pathname)

  // Closing or reloading the tab would end a running session.
  useEffect(() => {
    if (!kept.size) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [kept.size])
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

  const isCollapsed = collapsed || autoCollapsed
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className={`rs-shell${isCollapsed ? ' is-collapsed' : ''}`}>
      <nav className="rs-rail" aria-label="Main">
        <Link to="/" className="rs-rail-only mb-6 flex items-center gap-3 px-1.5" aria-label="Home">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#f7f4ec] ring-4 ring-white/5">
            <img src="/staad-emblem.svg" alt="" width={26} height={26} />
          </span>
          <span className="rs-hide-collapsed leading-tight">
            <span className="block text-[17px] font-extrabold tracking-[0.18em] text-white">STAAD</span>
            <span className="block font-display text-[13px] italic text-white/55">Relaxation</span>
          </span>
        </Link>

        <div className="rs-rail-only rs-hide-collapsed mb-2 px-3 text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-white/35">Practice</div>
        {NAV.map(({ href, label, Icon, match }) => (
          <Link key={href} to={href} className={`rs-nav-item${isActive(href, match) ? ' is-active' : ''}`} aria-label={label} title={isCollapsed ? label : undefined}>
            <span className="rs-nav-ic">
              <Icon />
            </span>
            <span className="rs-hide-collapsed">{label}</span>
          </Link>
        ))}

        <div className="rs-rail-only flex-1" />

        <div className="rs-rail-only mb-2 flex items-center gap-3 rounded-2xl bg-white/[0.05] p-2.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-lime text-[12px] font-extrabold text-[#0b0b0b]">{initials(me?.name)}</span>
          <span className="rs-hide-collapsed min-w-0 leading-tight">
            <span className="block truncate text-[13.5px] font-bold text-white">{me?.name ?? 'Therapist'}</span>
            <span className="block text-[11.5px] font-semibold text-white/50">Relaxation modules</span>
          </span>
        </div>
        <button type="button" onClick={toggle} className="rs-nav-item rs-rail-only" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <span className="rs-nav-ic">
            <PanelLeftClose size={19} strokeWidth={1.6} className={`transition-transform ${isCollapsed ? 'rotate-180' : ''}`} />
          </span>
          <span className="rs-hide-collapsed">Collapse</span>
        </button>
      </nav>

      <main className="rs-main">
        <div className="mx-auto max-w-[1280px] px-5 pb-16 pt-5 sm:px-8 lg:px-12">
          <header className="mb-8 flex items-center justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0 text-[13px] font-semibold text-muted">
              <span className="text-ink">{greeting()}</span>
              <span className="mx-2 text-faint">·</span>
              {today}
            </div>
            <Link
              to="/descent"
              className="group inline-flex flex-none items-center gap-2 rounded-full bg-lime py-1.5 pl-4 pr-1.5 text-[13px] font-extrabold text-[#0b0b0b] shadow-[0_8px_20px_-12px_rgba(79,122,0,0.9)] transition hover:-translate-y-0.5"
            >
              Start a session
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0b0b0b] text-lime transition group-hover:rotate-45">
                <ArrowUpRight size={15} />
              </span>
            </Link>
          </header>
          {away.map(([p, k]) => (
            <Link
              key={p}
              to={k.loc.pathname + k.loc.search}
              className="mb-6 flex items-center gap-3 rounded-2xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-lg"
            >
              <Radio size={18} className="flex-none animate-pulse text-lime" />
              <span className="min-w-0 flex-1">{k.label} is still running. It carries on while you look at other pages.</span>
              <span className="flex-none rounded-full bg-lime px-3 py-1 text-xs font-extrabold text-[#0b0b0b]">Return to session</span>
            </Link>
          ))}
          <KeepAliveContext.Provider value={keepAlive}>
            {slots.map((loc) => (
              <SessionSlot key={loc.pathname} location={loc} visible={loc.pathname === pathname} />
            ))}
          </KeepAliveContext.Provider>
          {!onSession && <Outlet />}
        </div>
      </main>
    </div>
  )
}

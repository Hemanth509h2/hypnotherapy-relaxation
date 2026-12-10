/* Keeps a running session alive while the therapist looks at other pages.
   The session pages (Sensory Descent, a journey run) are rendered by Layout in
   their own slots; once a session starts, its slot stays mounted (hidden) when
   the therapist navigates away, so the sound, the client screen and the log
   carry on. Navigating back shows it again, exactly as it was. The bar Layout
   shows meanwhile can stop the session from any page. */
import { createContext, useContext, useEffect, useRef } from 'react'
import { useLocation, type Location } from 'react-router'

export type KeptSession = { label: string; running: boolean }

export type KeepAlive = {
  keep: (loc: Location, info: KeptSession) => void
  release: (pathname: string) => void
  setStop: (pathname: string, stop: (() => void) | null) => void
}

export const KeepAliveContext = createContext<KeepAlive>({ keep: () => {}, release: () => {}, setStop: () => {} })

/** False while the session is running hidden behind another page. */
export const SessionVisibleContext = createContext(true)

export function useSessionVisible() {
  return useContext(SessionVisibleContext)
}

/** Keep this page alive while `active` (a session has started and is not finished with). */
export function useKeepSessionAlive(active: boolean, running: boolean, label: string) {
  const { keep } = useContext(KeepAliveContext)
  const loc = useLocation()
  useEffect(() => {
    if (active) keep(loc, { label, running })
    // Released by the after-session form when it is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, running, loc.pathname, label])
}

/** Lets the bar on other pages stop this running session. */
export function useSessionStop(stop: () => void) {
  const { setStop } = useContext(KeepAliveContext)
  const { pathname } = useLocation()
  const ref = useRef(stop)
  ref.current = stop
  useEffect(() => {
    setStop(pathname, () => ref.current())
    return () => setStop(pathname, null)
  }, [pathname, setStop])
}

/** Let the session go: its page closes once the therapist is elsewhere. */
export function useReleaseSession() {
  const { release } = useContext(KeepAliveContext)
  const loc = useLocation()
  return () => release(loc.pathname)
}

/** Asks before stopping: everything going to the client stops at once. */
export function confirmStop() {
  return confirm('Stop the session now? The sound, your voice and camera, and the client’s screen all stop.')
}

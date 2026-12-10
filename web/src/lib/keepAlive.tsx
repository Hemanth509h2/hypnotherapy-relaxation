/* Keeps a running session alive while the therapist looks at other pages.
   The session pages (Sensory Descent, a journey run) are rendered by Layout in
   their own slots; once a session starts, its slot stays mounted (hidden) when
   the therapist navigates away, so the sound, the client screen and the log
   carry on. Navigating back shows it again, exactly as it was. */
import { createContext, useContext, useEffect } from 'react'
import { useLocation, type Location } from 'react-router'

export type KeepAlive = {
  keep: (loc: Location, label: string) => void
  release: (pathname: string) => void
}

export const KeepAliveContext = createContext<KeepAlive>({ keep: () => {}, release: () => {} })

/** False while the session is running hidden behind another page. */
export const SessionVisibleContext = createContext(true)

export function useSessionVisible() {
  return useContext(SessionVisibleContext)
}

/** Keep this page alive while `active` (a session has started and is not finished with). */
export function useKeepSessionAlive(active: boolean, label: string) {
  const { keep } = useContext(KeepAliveContext)
  const loc = useLocation()
  useEffect(() => {
    if (active) keep(loc, label)
    // Released by the after-session form when it is saved, or below when the page closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, loc.pathname, label])
}

/** Let the session go: its page closes once the therapist is elsewhere. */
export function useReleaseSession() {
  const { release } = useContext(KeepAliveContext)
  const loc = useLocation()
  return () => release(loc.pathname)
}

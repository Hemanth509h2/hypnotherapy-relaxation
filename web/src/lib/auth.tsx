import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Me } from './types'

/* No sign-in: this only loads the practice's therapist name for greetings. */
const Ctx = createContext<{ me: Me | null }>({ me: null })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  useEffect(() => {
    api<{ me: Me }>('/me')
      .then((r) => setMe(r.me))
      .catch(() => setMe(null))
  }, [])
  return <Ctx.Provider value={{ me }}>{children}</Ctx.Provider>
}

export function useAuth() {
  return useContext(Ctx)
}

/** Base address for client links: the server's PUBLIC_URL, else this page's address. */
export function usePublicBase() {
  const { me } = useContext(Ctx)
  return me?.publicUrl || window.location.origin
}

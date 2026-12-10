import type { Db } from './db'

export interface Env {
  DATABASE_URL: string
  THERAPIST_NAME?: string
  /** Optional: the site's public address, if it differs from the address it is opened at. */
  PUBLIC_URL?: string
  /** Narration and home-practice audio (too big for the database on the Workers Free plan). */
  AUDIO: KVNamespace
  /** Relays the therapist console to client screens on other devices. */
  SCREEN: DurableObjectNamespace
}

export interface Me {
  id: string
  email: string
  name: string
}

export type AppEnv = { Bindings: Env; Variables: { db: Db; me: Me } }

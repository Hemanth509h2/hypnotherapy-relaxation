import type { Db } from './db'

export interface Env {
  DATABASE_URL: string
  THERAPIST_NAME?: string
  /** Optional: the site's public address, if it differs from the address it is opened at. */
  PUBLIC_URL?: string
  /** Optional, local only: a Neon-compatible HTTP proxy for a plain Postgres (docker-compose.yml). */
  NEON_HTTP_ENDPOINT?: string
  /** Narration and home-practice audio (too big for the database on the Workers Free plan). */
  AUDIO: KVNamespace
  /** Relays the therapist console to client screens on other devices. */
  SCREEN: DurableObjectNamespace
  /** Optional: a Cloudflare Realtime TURN key (id and API token, set as secrets). With
      it, video and voice relay through Cloudflare when two devices cannot connect
      directly; without it they use STUN only. */
  TURN_KEY_ID?: string
  TURN_KEY_API_TOKEN?: string
}

export interface Me {
  id: string
  email: string
  name: string
}

export type AppEnv = { Bindings: Env; Variables: { db: Db; me: Me } }

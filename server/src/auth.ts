import type { MiddlewareHandler } from 'hono'
import type { Db } from './db'
import type { AppEnv, Me } from './types'

// No sign-in: the site works as one built-in therapist.
const DEFAULT_EMAIL = 'practice@relaxation.local'
let cached: Me | null = null

export async function practiceTherapist(db: Db, name?: string): Promise<Me> {
  if (cached) return cached
  const row = await db.one<Me>(
    `insert into relaxation.therapists (email, name, password_hash) values ($1, $2, '')
     on conflict (email) do update set name = excluded.name
     returning id, email, name`,
    [DEFAULT_EMAIL, name?.trim() || 'Therapist'],
  )
  cached = row!
  return cached
}

export const withTherapist: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('me', await practiceTherapist(c.get('db'), c.env.THERAPIST_NAME))
  await next()
}

/** Blocks cross-site writes: same-origin requests only, and only JSON or audio bodies. */
export const sameSiteOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next()
  const origin = c.req.header('origin')
  if (origin) {
    let ok = false
    try {
      ok = new URL(origin).host === new URL(c.req.url).host
    } catch {
      /* bad origin header */
    }
    const allowed = (c.env.PUBLIC_URL || '').replace(/\/$/, '')
    if (!ok && origin !== allowed) return c.json({ error: 'Cross-site request blocked.' }, 403)
  }
  const type = (c.req.header('content-type') || '').toLowerCase()
  const hasBody = Number(c.req.header('content-length') || 0) > 0 || !!c.req.header('transfer-encoding')
  if (hasBody && !type.startsWith('application/json') && !type.startsWith('audio/')) {
    return c.json({ error: 'Unsupported content type.' }, 415)
  }
  await next()
}

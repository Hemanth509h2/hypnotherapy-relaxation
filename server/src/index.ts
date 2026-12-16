import { Hono } from 'hono'
import { practiceTherapist, sameSiteOnly } from './auth'
import { makeDb } from './db'
import { HttpError } from './http'
import { clients } from './routes/clients'
import { homeTracks, listen } from './routes/homeTracks'
import { journeys } from './routes/journeys'
import { recordings } from './routes/recordings'
import { sessions } from './routes/sessions'
import type { AppEnv } from './types'

export { ScreenRoom } from './screenRoom'

// The API Worker. The website Worker forwards /api/* here through a service binding.
const app = new Hono<AppEnv>().basePath('/api')

// Client screen link: a WebSocket to the room for this code. Registered first so the
// header middleware below never touches the 101 response.
app.get('/screen/:code/ws', (c) => {
  const code = c.req.param('code')
  if (!/^[A-Z2-9]{8}$/.test(code)) return c.json({ error: 'Not found' }, 404)
  const origin = c.req.header('origin')
  if (origin) {
    let ok = false
    try {
      ok = new URL(origin).host === new URL(c.req.url).host || origin === (c.env.PUBLIC_URL || '').replace(/\/$/, '')
    } catch {
      /* bad origin */
    }
    if (!ok) return c.json({ error: 'Cross-site request blocked.' }, 403)
  }
  const room = c.env.SCREEN.get(c.env.SCREEN.idFromName(code))
  return room.fetch(c.req.raw)
})

app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
})
app.use('*', sameSiteOnly)
app.use('*', async (c, next) => {
  c.set('db', makeDb(c.env.DATABASE_URL, c.env.NEON_HTTP_ENDPOINT))
  await next()
})

app.get('/health', (c) => c.json({ ok: true }))
// Lets every device line its clock up with the server's (keeps screens in sync).
app.get('/time', (c) => {
  c.header('Cache-Control', 'no-store')
  return c.json({ now: Date.now() })
})
// Where the console and client devices find each other for video and voice. With a
// TURN key, short-lived relay credentials are added, so devices on different or
// strict networks (mobile data, offices) still connect.
type IceServer = { urls: string | string[]; username?: string; credential?: string }
const STUN: IceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
app.get('/ice', async (c) => {
  c.header('Cache-Control', 'no-store')
  const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = c.env
  if (!id || !token) return c.json({ iceServers: STUN, relay: false })
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }),
    })
    if (!r.ok) throw new Error(`TURN credentials: ${r.status}`)
    const body = (await r.json()) as { iceServers?: IceServer | IceServer[] }
    const list = Array.isArray(body.iceServers) ? body.iceServers : body.iceServers ? [body.iceServers] : []
    // Browsers wait a long time on port 53 and gain nothing from it: leave it out.
    const iceServers = list
      .map((s) => ({ ...s, urls: ([] as string[]).concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) }))
      .filter((s) => s.urls.length)
    if (!iceServers.length) throw new Error('TURN credentials: empty')
    return c.json({ iceServers, relay: true })
  } catch (e) {
    console.error(e)
    return c.json({ iceServers: STUN, relay: false })
  }
})
app.get('/me', async (c) => {
  const me = await practiceTherapist(c.get('db'), c.env.THERAPIST_NAME)
  return c.json({ me: { ...me, publicUrl: (c.env.PUBLIC_URL || '').replace(/\/$/, '') } })
})
app.route('/listen', listen)
app.route('/clients', clients)
app.route('/recordings', recordings)
app.route('/journeys', journeys)
app.route('/sessions', sessions)
app.route('/home-tracks', homeTracks)

app.notFound((c) => c.json({ error: 'Not found' }, 404))
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400)
  if ((err as { code?: string }).code === '22P02') return c.json({ error: 'Not found' }, 404)
  console.error(err)
  return c.json({ error: 'Something went wrong on the server.' }, 500)
})

export default app

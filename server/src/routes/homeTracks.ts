import { Hono } from 'hono'
import { dropAudio, putAudio, readAudio, sendAudio, trackKey } from '../audio'
import { withTherapist } from '../auth'
import { bad, body, idParam, notFound, rating, str, uuidOrNull } from '../http'
import type { AppEnv } from '../types'

export const homeTracks = new Hono<AppEnv>()
homeTracks.use('*', withTherapist)

const META = `t.id, t.client_id, t.journey_id, t.title, t.mime, t.duration_s, t.size_bytes, t.share_token,
  t.revoked, t.created_at`

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

homeTracks.get('/', async (c) => {
  const rows = await c.get('db').query(
    `select ${META},
       (select count(*)::int from relaxation.home_plays p where p.track_id = t.id) as play_count,
       (select json_agg(json_build_object('started_at', p.started_at, 'finished_at', p.finished_at,
                 'stress_before', p.stress_before, 'stress_after', p.stress_after) order by p.started_at desc)
          from (select * from relaxation.home_plays where track_id = t.id order by started_at desc limit 30) p) as plays
     from relaxation.home_tracks t
     where t.therapist_id = $1 and ($2::uuid is null or t.client_id = $2)
     order by t.created_at desc`,
    [c.get('me').id, uuidOrNull(c.req.query('clientId'))],
  )
  return c.json({ tracks: rows })
})

homeTracks.post('/', async (c) => {
  const db = c.get('db')
  const me = c.get('me').id
  const clientId = uuidOrNull(c.req.query('clientId'))
  if (!clientId) throw bad('Choose a client for this track.')
  const journeyId = uuidOrNull(c.req.query('journeyId'))
  const title = str(c.req.query('title'), 'Title', { min: 1, max: 160 })
  const duration = Math.max(0, Math.min(4 * 3600, Number(c.req.query('duration')) || 0))
  const { data, mime } = await readAudio(c, 1000)
  const ok = await db.one('select 1 from relaxation.clients where id = $1 and therapist_id = $2', [clientId, me])
  if (!ok) throw notFound('Client not found')
  const id = crypto.randomUUID()
  await putAudio(c.env, trackKey(id), data)
  try {
    const row = await db.one(
      `insert into relaxation.home_tracks (id, therapist_id, client_id, journey_id, title, mime, duration_s, size_bytes, share_token)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id, share_token`,
      [id, me, clientId, journeyId, title, mime, duration, data.byteLength, newToken()],
    )
    return c.json({ track: row }, 201)
  } catch (e) {
    dropAudio(c, [{ key: trackKey(id), size: data.byteLength }])
    throw e
  }
})

homeTracks.get('/:id/audio', async (c) => {
  const id = idParam(c.req.param('id'))
  const row = await c
    .get('db')
    .one<{ mime: string; title: string; size_bytes: number }>(
      'select mime, title, size_bytes from relaxation.home_tracks where id = $1 and therapist_id = $2',
      [id, c.get('me').id],
    )
  if (!row) throw notFound()
  return sendAudio(c, trackKey(id), row.mime, row.size_bytes, `${row.title}.mp3`)
})

homeTracks.patch('/:id', async (c) => {
  const revoked = (await body(c)).revoked
  if (typeof revoked !== 'boolean') throw bad('revoked must be true or false.')
  const row = await c
    .get('db')
    .one('update relaxation.home_tracks set revoked = $1 where id = $2 and therapist_id = $3 returning id', [
      revoked,
      idParam(c.req.param('id')),
      c.get('me').id,
    ])
  if (!row) throw notFound()
  return c.json({ ok: true })
})

homeTracks.delete('/:id', async (c) => {
  const id = idParam(c.req.param('id'))
  const row = await c
    .get('db')
    .one<{ size_bytes: number }>('delete from relaxation.home_tracks where id = $1 and therapist_id = $2 returning size_bytes', [id, c.get('me').id])
  if (!row) throw notFound()
  dropAudio(c, [{ key: trackKey(id), size: row.size_bytes }])
  return c.json({ ok: true })
})

/* ---------------------------------------------------------------- public listen page (no sign-in) */

export const listen = new Hono<AppEnv>()

const validToken = (t: string) => /^[A-Za-z0-9_-]{10,64}$/.test(t)

async function trackByToken(c: { get: (k: 'db') => AppEnv['Variables']['db'] }, token: string) {
  if (!validToken(token)) return undefined
  return c.get('db').one<{
    id: string
    title: string
    duration_s: number
    client_name: string
    therapist_name: string
    language: string
    mime: string
    size_bytes: number
  }>(
    `select t.id, t.title, t.duration_s, t.mime, t.size_bytes,
       coalesce(nullif(c.preferred_name, ''), split_part(c.name, ' ', 1)) as client_name,
       th.name as therapist_name, c.language
     from relaxation.home_tracks t join relaxation.clients c on c.id = t.client_id join relaxation.therapists th on th.id = t.therapist_id
     where t.share_token = $1 and not t.revoked`,
    [token],
  )
}

listen.get('/:token', async (c) => {
  const t = await trackByToken(c, c.req.param('token'))
  if (!t) throw notFound('This link is no longer active. Ask your therapist for a new one.')
  return c.json({
    track: { title: t.title, durationS: t.duration_s, clientName: t.client_name, therapistName: t.therapist_name, language: t.language },
  })
})

listen.get('/:token/audio', async (c) => {
  const t = await trackByToken(c, c.req.param('token'))
  if (!t) throw notFound()
  return sendAudio(c, trackKey(t.id), t.mime, t.size_bytes, `${t.title}.mp3`)
})

listen.post('/:token/plays', async (c) => {
  const t = await trackByToken(c, c.req.param('token'))
  if (!t) throw notFound()
  const row = await c
    .get('db')
    .one<{ id: string }>('insert into relaxation.home_plays (track_id, stress_before) values ($1, $2) returning id', [
      t.id,
      rating((await body(c)).stressBefore, 'Stress before'),
    ])
  return c.json({ playId: row!.id }, 201)
})

listen.patch('/:token/plays/:playId', async (c) => {
  const t = await trackByToken(c, c.req.param('token'))
  if (!t) throw notFound()
  const row = await c.get('db').one(
    `update relaxation.home_plays set stress_after = $1, finished_at = coalesce(finished_at, now())
     where id = $2 and track_id = $3 returning id`,
    [rating((await body(c)).stressAfter, 'Stress after'), idParam(c.req.param('playId')), t.id],
  )
  if (!row) throw notFound()
  return c.json({ ok: true })
})

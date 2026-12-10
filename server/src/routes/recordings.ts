import { Hono } from 'hono'
import { dropAudio, putAudio, readAudio, recKey, sendAudio } from '../audio'
import { withTherapist } from '../auth'
import { bad, idParam, lang, notFound, uuidOrNull } from '../http'
import type { AppEnv } from '../types'

export const recordings = new Hono<AppEnv>()
recordings.use('*', withTherapist)

const META = 'id, client_id, block_key, language, mime, duration_s, size_bytes, created_at'

/** Standard recordings, plus this client's personal ones when clientId is given. */
recordings.get('/', async (c) => {
  const rows = await c.get('db').query(
    `select ${META} from relaxation.recordings
     where therapist_id = $1 and (client_id is null or client_id = $2)
     order by block_key, language`,
    [c.get('me').id, uuidOrNull(c.req.query('clientId'))],
  )
  return c.json({ recordings: rows })
})

/** Saves a recording, replacing the previous take for the same block. */
recordings.put('/', async (c) => {
  const db = c.get('db')
  const me = c.get('me').id
  const blockKey = c.req.query('blockKey') || ''
  if (!/^[a-z0-9._-]{1,80}$/.test(blockKey)) throw bad('Invalid block.')
  const language = lang(c.req.query('language'))
  const clientId = uuidOrNull(c.req.query('clientId'))
  const duration = Math.max(0, Math.min(3600, Number(c.req.query('duration')) || 0))
  const { data, mime } = await readAudio(c, 100)
  if (clientId) {
    const owns = await db.one('select 1 from relaxation.clients where id = $1 and therapist_id = $2', [clientId, me])
    if (!owns) throw notFound('Client not found')
  }
  // Store the audio first, so a saved row always has its audio.
  const id = crypto.randomUUID()
  await putAudio(c.env, recKey(id), data)
  try {
    const old = await db.query<{ id: string; size_bytes: number }>(
      `delete from relaxation.recordings where therapist_id = $1 and block_key = $2 and language = $3
         and client_id is not distinct from $4 returning id, size_bytes`,
      [me, blockKey, language, clientId],
    )
    const row = await db.one(
      `insert into relaxation.recordings (id, therapist_id, client_id, block_key, language, mime, duration_s, size_bytes)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${META}`,
      [id, me, clientId, blockKey, language, mime, duration, data.byteLength],
    )
    dropAudio(c, old.map((r) => ({ key: recKey(r.id), size: r.size_bytes })))
    return c.json({ recording: row }, 201)
  } catch (e) {
    dropAudio(c, [{ key: recKey(id), size: data.byteLength }])
    throw e
  }
})

recordings.get('/:id/audio', async (c) => {
  const id = idParam(c.req.param('id'))
  const row = await c
    .get('db')
    .one<{ mime: string; size_bytes: number }>('select mime, size_bytes from relaxation.recordings where id = $1 and therapist_id = $2', [
      id,
      c.get('me').id,
    ])
  if (!row) throw notFound()
  return sendAudio(c, recKey(id), row.mime, row.size_bytes)
})

recordings.delete('/:id', async (c) => {
  const id = idParam(c.req.param('id'))
  const row = await c
    .get('db')
    .one<{ size_bytes: number }>('delete from relaxation.recordings where id = $1 and therapist_id = $2 returning size_bytes', [id, c.get('me').id])
  if (!row) throw notFound()
  dropAudio(c, [{ key: recKey(id), size: row.size_bytes }])
  return c.json({ ok: true })
})

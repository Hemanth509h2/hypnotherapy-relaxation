import { Hono } from 'hono'
import { dropAudio, recKey, trackKey } from '../audio'
import { withTherapist } from '../auth'
import { bad, body, idParam, lang, notFound, optStr, str } from '../http'
import type { AppEnv } from '../types'

export const clients = new Hono<AppEnv>()
clients.use('*', withTherapist)

const COLS = 'id, name, preferred_name, language, safe_place, notes, archived, created_at, updated_at'

clients.get('/', async (c) => {
  const rows = await c.get('db').query(
    `select ${COLS},
       (select max(started_at) from relaxation.sessions s where s.client_id = c.id) as last_session_at,
       (select count(*)::int from relaxation.sessions s where s.client_id = c.id) as session_count
     from relaxation.clients c where therapist_id = $1 order by archived, lower(name)`,
    [c.get('me').id],
  )
  return c.json({ clients: rows })
})

clients.post('/', async (c) => {
  const b = await body(c)
  const row = await c.get('db').one(
    `insert into relaxation.clients (therapist_id, name, preferred_name, language, safe_place, notes)
     values ($1, $2, $3, $4, $5, $6) returning ${COLS}`,
    [
      c.get('me').id,
      str(b.name, 'Name', { min: 1, max: 120 }),
      optStr(b.preferredName, 'Preferred name', 60) ?? '',
      b.language ? lang(b.language) : 'en',
      optStr(b.safePlace, 'Safe place', 1000) ?? '',
      optStr(b.notes, 'Notes', 10000) ?? '',
    ],
  )
  return c.json({ client: row }, 201)
})

clients.get('/:id', async (c) => {
  const client = await c
    .get('db')
    .one(`select ${COLS} from relaxation.clients where id = $1 and therapist_id = $2`, [idParam(c.req.param('id')), c.get('me').id])
  if (!client) throw notFound('Client not found')
  return c.json({ client })
})

clients.patch('/:id', async (c) => {
  const b = await body(c)
  const sets: string[] = []
  const vals: unknown[] = []
  const add = (col: string, v: unknown) => {
    vals.push(v)
    sets.push(`${col} = $${vals.length}`)
  }
  if (b.name !== undefined) add('name', str(b.name, 'Name', { min: 1, max: 120 }))
  if (b.preferredName !== undefined) add('preferred_name', optStr(b.preferredName, 'Preferred name', 60) ?? '')
  if (b.language !== undefined) add('language', lang(b.language))
  if (b.safePlace !== undefined) add('safe_place', optStr(b.safePlace, 'Safe place', 1000) ?? '')
  if (b.notes !== undefined) add('notes', optStr(b.notes, 'Notes', 10000) ?? '')
  if (b.archived !== undefined) {
    if (typeof b.archived !== 'boolean') throw bad('archived must be true or false.')
    add('archived', b.archived)
  }
  if (!sets.length) throw bad('Nothing to change.')
  vals.push(idParam(c.req.param('id')), c.get('me').id)
  const row = await c.get('db').one(
    `update relaxation.clients set ${sets.join(', ')}, updated_at = now()
     where id = $${vals.length - 1} and therapist_id = $${vals.length} returning ${COLS}`,
    vals,
  )
  if (!row) throw notFound('Client not found')
  return c.json({ client: row })
})

clients.delete('/:id', async (c) => {
  const db = c.get('db')
  const id = idParam(c.req.param('id'))
  const me = c.get('me').id
  // The database removes the client's rows; their audio lives in KV and is removed here.
  type Blob = { id: string; size_bytes: number }
  const recs = await db.query<Blob>('select id, size_bytes from relaxation.recordings where client_id = $1 and therapist_id = $2', [id, me])
  const tracks = await db.query<Blob>('select id, size_bytes from relaxation.home_tracks where client_id = $1 and therapist_id = $2', [id, me])
  const row = await db.one('delete from relaxation.clients where id = $1 and therapist_id = $2 returning id', [id, me])
  if (!row) throw notFound('Client not found')
  dropAudio(c, [
    ...recs.map((r) => ({ key: recKey(r.id), size: r.size_bytes })),
    ...tracks.map((t) => ({ key: trackKey(t.id), size: t.size_bytes })),
  ])
  return c.json({ ok: true })
})

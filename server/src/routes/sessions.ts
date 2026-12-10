import { Hono } from 'hono'
import { withTherapist } from '../auth'
import { bad, body, idParam, notFound, optStr, rating, uuidOrNull } from '../http'
import type { AppEnv } from '../types'

export const sessions = new Hono<AppEnv>()
sessions.use('*', withTherapist)

const COLS = `s.id, s.client_id, s.module, s.journey_id, s.started_at, s.ended_at, s.stress_before,
  s.stress_after, s.summary, s.notes, c.name as client_name, j.title as journey_title`

function checkEvents(v: unknown) {
  if (!Array.isArray(v)) throw bad('events must be a list.')
  if (v.length > 5000 || JSON.stringify(v).length > 500000) throw bad('The session log is too large.')
  return v
}

sessions.get('/', async (c) => {
  const limit = Math.min(200, Math.max(1, Number(c.req.query('limit')) || 50))
  const rows = await c.get('db').query(
    `select ${COLS} from relaxation.sessions s
       left join relaxation.clients c on c.id = s.client_id
       left join relaxation.journeys j on j.id = s.journey_id
     where s.therapist_id = $1 and ($2::uuid is null or s.client_id = $2)
     order by s.started_at desc limit $3`,
    [c.get('me').id, uuidOrNull(c.req.query('clientId')), limit],
  )
  return c.json({ sessions: rows })
})

sessions.get('/:id', async (c) => {
  const row = await c.get('db').one(
    `select ${COLS}, s.events from relaxation.sessions s
       left join relaxation.clients c on c.id = s.client_id
       left join relaxation.journeys j on j.id = s.journey_id
     where s.id = $1 and s.therapist_id = $2`,
    [idParam(c.req.param('id')), c.get('me').id],
  )
  if (!row) throw notFound('Session not found')
  return c.json({ session: row })
})

sessions.post('/', async (c) => {
  const b = await body(c)
  const db = c.get('db')
  const me = c.get('me').id
  const module = b.module
  if (module !== 'descent' && module !== 'journey') throw bad('module must be descent or journey.')
  const clientId = uuidOrNull(b.clientId)
  const journeyId = uuidOrNull(b.journeyId)
  if (clientId) {
    const ok = await db.one('select 1 from relaxation.clients where id = $1 and therapist_id = $2', [clientId, me])
    if (!ok) throw notFound('Client not found')
  }
  if (journeyId) {
    const ok = await db.one('select 1 from relaxation.journeys where id = $1 and therapist_id = $2', [journeyId, me])
    if (!ok) throw notFound('Journey not found')
  }
  const row = await db.one(
    `insert into relaxation.sessions (therapist_id, client_id, module, journey_id, stress_before)
     values ($1, $2, $3, $4, $5) returning id, started_at`,
    [me, clientId, module, journeyId, rating(b.stressBefore, 'Stress before')],
  )
  return c.json({ session: row }, 201)
})

sessions.patch('/:id', async (c) => {
  const b = await body(c)
  const sets: string[] = []
  const vals: unknown[] = []
  const add = (col: string, v: unknown) => {
    vals.push(v)
    sets.push(`${col} = $${vals.length}`)
  }
  if (b.events !== undefined) add('events', JSON.stringify(checkEvents(b.events)))
  if (b.summary !== undefined) {
    if (typeof b.summary !== 'object' || JSON.stringify(b.summary).length > 20000) throw bad('Invalid summary.')
    add('summary', JSON.stringify(b.summary))
  }
  if (b.stressBefore !== undefined) add('stress_before', rating(b.stressBefore, 'Stress before'))
  if (b.stressAfter !== undefined) add('stress_after', rating(b.stressAfter, 'Stress after'))
  if (b.notes !== undefined) add('notes', optStr(b.notes, 'Notes', 20000) ?? '')
  if (b.ended === true) sets.push('ended_at = coalesce(ended_at, now())')
  if (!sets.length) throw bad('Nothing to change.')
  vals.push(idParam(c.req.param('id')), c.get('me').id)
  const row = await c.get('db').one(
    `update relaxation.sessions set ${sets.join(', ')} where id = $${vals.length - 1} and therapist_id = $${vals.length}
     returning id`,
    vals,
  )
  if (!row) throw notFound('Session not found')
  return c.json({ ok: true })
})

sessions.delete('/:id', async (c) => {
  const row = await c
    .get('db')
    .one('delete from relaxation.sessions where id = $1 and therapist_id = $2 returning id', [idParam(c.req.param('id')), c.get('me').id])
  if (!row) throw notFound('Session not found')
  return c.json({ ok: true })
})

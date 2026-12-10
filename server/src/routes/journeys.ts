import { Hono } from 'hono'
import { withTherapist } from '../auth'
import type { Db } from '../db'
import { bad, body, idParam, lang, notFound, str, uuidOrNull } from '../http'
import type { AppEnv } from '../types'

export const journeys = new Hono<AppEnv>()
journeys.use('*', withTherapist)

const COLS = `j.id, j.client_id, j.title, j.protocol_key, j.language, j.plan, j.created_at, j.updated_at,
  c.name as client_name`

function checkPlan(plan: unknown) {
  const p = plan as { blocks?: unknown }
  if (!p || typeof p !== 'object' || !Array.isArray(p.blocks) || p.blocks.length === 0) {
    throw bad('A journey needs at least one block.')
  }
  if (p.blocks.length > 80) throw bad('Too many blocks.')
  if (JSON.stringify(plan).length > 100000) throw bad('The plan is too large.')
  return plan
}

async function checkClient(db: Db, clientId: string | null, therapistId: string) {
  if (!clientId) return
  const ok = await db.one('select 1 from relaxation.clients where id = $1 and therapist_id = $2', [clientId, therapistId])
  if (!ok) throw notFound('Client not found')
}

journeys.get('/', async (c) => {
  const rows = await c.get('db').query(
    `select ${COLS} from relaxation.journeys j left join relaxation.clients c on c.id = j.client_id
     where j.therapist_id = $1 and ($2::uuid is null or j.client_id = $2)
     order by j.updated_at desc`,
    [c.get('me').id, uuidOrNull(c.req.query('clientId'))],
  )
  return c.json({ journeys: rows })
})

journeys.get('/:id', async (c) => {
  const row = await c.get('db').one(
    `select ${COLS} from relaxation.journeys j left join relaxation.clients c on c.id = j.client_id
     where j.id = $1 and j.therapist_id = $2`,
    [idParam(c.req.param('id')), c.get('me').id],
  )
  if (!row) throw notFound('Journey not found')
  return c.json({ journey: row })
})

journeys.post('/', async (c) => {
  const b = await body(c)
  const db = c.get('db')
  const clientId = uuidOrNull(b.clientId)
  await checkClient(db, clientId, c.get('me').id)
  const row = await db.one<{ id: string }>(
    `insert into relaxation.journeys (therapist_id, client_id, title, protocol_key, language, plan)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [
      c.get('me').id,
      clientId,
      str(b.title, 'Title', { min: 1, max: 160 }),
      str(b.protocolKey, 'Protocol', { min: 1, max: 40 }),
      lang(b.language),
      JSON.stringify(checkPlan(b.plan)),
    ],
  )
  return c.json({ id: row!.id }, 201)
})

journeys.put('/:id', async (c) => {
  const b = await body(c)
  const db = c.get('db')
  const clientId = uuidOrNull(b.clientId)
  await checkClient(db, clientId, c.get('me').id)
  const row = await db.one<{ id: string }>(
    `update relaxation.journeys set client_id = $1, title = $2, protocol_key = $3, language = $4, plan = $5, updated_at = now()
     where id = $6 and therapist_id = $7 returning id`,
    [
      clientId,
      str(b.title, 'Title', { min: 1, max: 160 }),
      str(b.protocolKey, 'Protocol', { min: 1, max: 40 }),
      lang(b.language),
      JSON.stringify(checkPlan(b.plan)),
      idParam(c.req.param('id')),
      c.get('me').id,
    ],
  )
  if (!row) throw notFound('Journey not found')
  return c.json({ id: row.id })
})

journeys.delete('/:id', async (c) => {
  const row = await c
    .get('db')
    .one('delete from relaxation.journeys where id = $1 and therapist_id = $2 returning id', [idParam(c.req.param('id')), c.get('me').id])
  if (!row) throw notFound('Journey not found')
  return c.json({ ok: true })
})

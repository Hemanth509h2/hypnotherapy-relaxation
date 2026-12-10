import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, ErrorNote, PageHeader, Spinner } from '../components/ui'
import { BLOCKS } from '../data/protocols'
import { api } from '../lib/api'
import { dateTime, mmss } from '../lib/format'
import { EVENT_LABEL } from '../lib/sessionLog'
import { STAGE_INFO, type Stage } from '../lib/stages'
import type { SessionEvent, SessionRow } from '../lib/types'
import { useAsync } from '../lib/useAsync'

function describe(e: SessionEvent) {
  const label = EVENT_LABEL[e.type] ?? e.type
  switch (e.type) {
    case 'stage':
      return `${label}: ${STAGE_INFO[e.stage as Stage]?.label ?? e.stage}${e.why && e.why !== 'start' ? ` (${e.why})` : ''}`
    case 'deeper':
    case 'depth':
      return e.dial !== undefined ? `${label}: dial ${e.dial} of 10` : `${label}: depth ${e.depth}`
    case 'body':
    case 'kinesthetic':
    case 'sense':
      return `${label}${e.kind ? ` (${e.kind})` : e.sense ? ` (${e.sense})` : ''}: “${e.text}”`
    case 'imagery':
      return `${label}: ${e.label} at dial ${e.dial}${e.early ? ', before Deep' : ''}`
    case 'fraction':
      return `${label} cycle ${e.cycle}: dial ${e.from} → brightened → ${e.to}`
    case 'signal':
      return e.sig === 'seen' ? 'Signal seen in the room' : `${label} from their device: ${e.sig === 'pause' ? 'pause' : 'yes'}`
    case 'fixation':
      return `${label}: ${e.action === 'fade' ? 'eyelids heavy, fading' : e.action === 'hide' ? 'hidden' : 'shown'}`
    case 'script':
    case 'script-end':
      return `${label}: ${e.title}`
    case 'camera':
      return `${label} ${e.on ? 'requested' : 'stopped'}`
    case 'breath':
      return `${label}: ${e.what}`
    case 'pause':
      return e.by === 'client' ? 'Paused at the client’s signal' : label
    case 'dip':
      return `${label} for ${e.seconds} s`
    case 'block':
    case 'live':
      return `${label}: ${BLOCKS[e.key as string]?.title ?? e.key}`
    case 'skip':
      return `${label} to ${BLOCKS[e.to as string]?.title ?? e.to}`
    case 'ground':
      return `${label}${e.atStage ? ` from ${STAGE_INFO[e.atStage as Stage]?.label}` : ''}`
    case 'autopilot':
      return `${label} ${e.on ? 'on' : 'off'}`
    case 'end':
      return `${label} (${e.reason})`
    default:
      return label
  }
}

export function SessionPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const s = useAsync(() => api<{ session: SessionRow }>(`/sessions/${id}`), [id])
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(true)
  useEffect(() => {
    if (s.data) setNotes(s.data.session.notes)
  }, [s.data])

  if (s.loading && !s.data) return <Spinner />
  if (s.error || !s.data) return <ErrorNote>{s.error}</ErrorNote>
  const x = s.data.session
  const events = (x.events ?? []).filter((e) => e.type !== 'start')
  const grounded = events.some((e) => e.type === 'ground')

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={x.module === 'descent' ? 'Sensory Descent' : x.journey_title ?? 'Guided Journey'}
        sub={
          <>
            {x.client_id ? <Link className="font-semibold text-brand-2" to={`/clients/${x.client_id}`}>{x.client_name}</Link> : 'Practice run'} · {dateTime(x.started_at)}
            {x.ended_at ? ` · ${mmss((new Date(x.ended_at).getTime() - new Date(x.started_at).getTime()) / 1000)}` : ' · not finished'}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Tile label="Stress before" value={x.stress_before ?? '–'} />
        <Tile label="Stress after" value={x.stress_after ?? '–'} />
        <Tile
          label="Change"
          value={x.stress_before !== null && x.stress_after !== null ? `${x.stress_after - x.stress_before > 0 ? '+' : ''}${x.stress_after - x.stress_before}` : '–'}
        />
      </div>
      {grounded && <div className="mb-6 rounded-[20px] bg-danger-soft px-4 py-3 text-sm text-danger">The grounding button was used in this session.</div>}

      <div className="rs-card mb-6 p-5">
        <label className="rs-label" htmlFor="n">Notes</label>
        <textarea
          id="n"
          className="rs-field"
          rows={4}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value)
            setSaved(false)
          }}
        />
        <div className="mt-2 flex justify-end">
          <Button
            size="sm"
            variant="secondary"
            disabled={saved}
            onClick={async () => {
              await api(`/sessions/${x.id}`, { method: 'PATCH', body: { notes } })
              setSaved(true)
            }}
          >
            {saved ? 'Saved' : 'Save notes'}
          </Button>
        </div>
      </div>

      <h2 className="mb-3 text-xl font-semibold">Session log</h2>
      <div className="rs-card divide-y divide-line">
        {events.length === 0 && <div className="px-4 py-3 text-sm text-muted">Nothing was logged.</div>}
        {events.map((e, i) => (
          <div key={i} className="flex gap-4 px-4 py-2 text-sm">
            <span className="w-14 shrink-0 font-mono text-muted tabular-nums">{mmss(e.t / 1000)}</span>
            <span className={e.type === 'ground' ? 'font-semibold text-danger' : e.type === 'stage' ? 'font-semibold' : ''}>{describe(e)}</span>
          </div>
        ))}
      </div>

      <Button
        variant="ghost"
        className="mt-8 text-danger"
        onClick={async () => {
          if (!confirm('Delete this session and its log?')) return
          await api(`/sessions/${x.id}`, { method: 'DELETE' })
          nav(x.client_id ? `/clients/${x.client_id}` : '/')
        }}
      >
        <Trash2 className="h-4 w-4" /> Delete session
      </Button>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rs-card p-4">
      <div className="rs-label">{label}</div>
      <div className="font-display text-3xl font-semibold">{value}</div>
    </div>
  )
}

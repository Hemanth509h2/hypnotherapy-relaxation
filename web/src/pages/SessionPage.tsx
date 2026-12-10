import { Anchor, ArrowLeft, ArrowRight, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, ErrorNote, PageHeader, SectionHead, Spinner } from '../components/ui'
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
      return `${label}: ${BLOCKS[e.key as string]?.title ?? (e.title as string) ?? e.key}`
    case 'skip':
      return `${label} to ${BLOCKS[e.to as string]?.title ?? (e.title as string) ?? e.to}`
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

  const before = x.stress_before
  const after = x.stress_after
  const change = before !== null && after !== null ? after - before : null
  const who = x.client_id ? (
    <Link className="font-bold text-ink underline decoration-line underline-offset-4 hover:decoration-ink" to={`/clients/${x.client_id}`}>
      {x.client_name}
    </Link>
  ) : (
    'Practice run'
  )

  return (
    <div className="mx-auto max-w-5xl">
      <Link to={x.client_id ? `/clients/${x.client_id}` : '/'} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {x.client_id ? x.client_name : 'Home'}
      </Link>
      <PageHeader
        eyebrow={x.module === 'descent' ? 'Sensory Descent session' : 'Guided Journey session'}
        title={x.module === 'descent' ? 'Sensory Descent' : x.journey_title ?? 'Guided Journey'}
        sub={
          <>
            {who} · {dateTime(x.started_at)}
            {x.ended_at ? ` · ${mmss((new Date(x.ended_at).getTime() - new Date(x.started_at).getTime()) / 1000)}` : ' · not finished'}
          </>
        }
      />

      {/* Stress: before and after on one 0–10 scale. */}
      <section className="rs-card mb-8 grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-10 sm:p-7">
        <div className="flex items-end gap-5">
          <Big label="Before" value={before} />
          <ArrowRight className="mb-3 h-5 w-5 text-faint" />
          <Big label="After" value={after} strong />
          {change !== null && (
            <span
              className={`mb-2.5 rounded-full px-3 py-1 text-sm font-extrabold ${change < 0 ? 'bg-ok-soft text-ok' : change > 0 ? 'bg-danger-soft text-danger' : 'bg-sand text-muted'}`}
            >
              {change > 0 ? '+' : change < 0 ? '−' : '±'}
              {Math.abs(change)}
            </span>
          )}
        </div>
        <div>
          <div className="relative h-3 rounded-full bg-gradient-to-r from-[#dfe9c6] via-[#f1e5c6] to-[#f3d5c8]">
            {before !== null && <Marker at={before} hollow />}
            {after !== null && <Marker at={after} />}
          </div>
          <div className="mt-2 flex justify-between text-xs font-semibold text-faint">
            <span>0 · completely calm</span>
            <span>10 · extremely stressed</span>
          </div>
          {before === null && after === null && <p className="mt-3 text-sm text-muted">No stress ratings were given in this session.</p>}
        </div>
      </section>

      {grounded && (
        <div className="mb-8 flex items-center gap-3 rounded-2xl border border-danger/15 bg-danger-soft px-5 py-3.5 text-sm font-semibold text-danger">
          <Anchor className="h-4 w-4 flex-none" /> The grounding button was used in this session.
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section>
          <SectionHead title="Session log" sub="Every button press and stage change, by time into the session." />
          <div className="rs-card px-6 py-5">
            {events.length === 0 && <div className="py-2 text-sm text-muted">Nothing was logged.</div>}
            <ol className="relative">
              {events.length > 1 && <span className="absolute bottom-3 left-[67px] top-3 w-px bg-line" aria-hidden="true" />}
              {events.map((e, i) => {
                const st = e.type === 'stage' ? STAGE_INFO[e.stage as Stage] : undefined
                return (
                  <li key={i} className="relative flex items-start gap-4 py-1.5 text-sm">
                    <span className="w-12 shrink-0 pt-px text-right font-mono text-xs text-faint tabular-nums">{mmss(e.t / 1000)}</span>
                    <span
                      className={`relative mt-1 h-2.5 w-2.5 flex-none rounded-full ring-4 ring-surface ${e.type === 'ground' ? 'bg-danger' : st ? '' : 'bg-[var(--line-2)]'}`}
                      style={st ? { background: st.color } : undefined}
                    />
                    <span className={e.type === 'ground' ? 'font-bold text-danger' : e.type === 'stage' ? 'font-bold' : 'text-ink/85'}>{describe(e)}</span>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rs-card p-5">
            <label className="rs-label" htmlFor="n">Your notes</label>
            <textarea
              id="n"
              className="rs-field"
              rows={7}
              placeholder="What you noticed, what to try next time…"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value)
                setSaved(false)
              }}
            />
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                variant={saved ? 'quiet' : 'primary'}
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
          <Button
            variant="ghost"
            className="text-danger"
            onClick={async () => {
              if (!confirm('Delete this session and its log?')) return
              await api(`/sessions/${x.id}`, { method: 'DELETE' })
              nav(x.client_id ? `/clients/${x.client_id}` : '/')
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete session
          </Button>
        </aside>
      </div>
    </div>
  )
}

function Big({ label, value, strong }: { label: string; value: number | null; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs font-bold text-muted">{label}</div>
      <div className={`font-display text-[56px] leading-none ${strong ? 'text-ink' : 'text-muted'}`}>{value ?? '–'}</div>
    </div>
  )
}

function Marker({ at, hollow }: { at: number; hollow?: boolean }) {
  return (
    <span
      className={`absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[var(--shadow-sm)] ${hollow ? 'border-[3px] border-muted bg-surface' : 'bg-brand ring-4 ring-surface'}`}
      style={{ left: `${at * 10}%` }}
      title={hollow ? `Before: ${at}` : `After: ${at}`}
    />
  )
}

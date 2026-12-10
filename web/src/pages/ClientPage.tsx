import { Archive, Copy, Headphones, Mic, Pencil, Play, Trash2, Waves } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BlockRecorder } from '../components/BlockRecorder'
import { StressChart } from '../components/StressChart'
import { Button, Empty, ErrorNote, PageHeader, Pill, Spinner } from '../components/ui'
import { BLOCK_LIST, BLOCKS } from '../data/protocols'
import { api } from '../lib/api'
import { usePublicBase } from '../lib/auth'
import { dateTime, firstName, minutes, mmss } from '../lib/format'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME } from '../lib/stages'
import type { Client, HomeTrack, Journey, SessionRow } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { ClientForm } from './ClientsPage'

export function ClientPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const client = useAsync(() => api<{ client: Client }>(`/clients/${id}`), [id])
  const sessions = useAsync(() => api<{ sessions: SessionRow[] }>('/sessions', { query: { clientId: id, limit: 100 } }), [id])
  const journeys = useAsync(() => api<{ journeys: Journey[] }>('/journeys', { query: { clientId: id } }), [id])
  const tracks = useAsync(() => api<{ tracks: HomeTrack[] }>('/home-tracks', { query: { clientId: id } }), [id])
  const recs = useRecordings(id)
  const [editing, setEditing] = useState(false)
  const [recording, setRecording] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const publicBase = usePublicBase()

  if (client.loading && !client.data) return <Spinner />
  if (client.error || !client.data) return <ErrorNote>{client.error}</ErrorNote>
  const c = client.data.client
  const s = sessions.data?.sessions ?? []
  const rated = s.filter((x) => x.stress_before !== null && x.stress_after !== null)
  const avgDrop = rated.length ? rated.reduce((a, x) => a + (x.stress_before! - x.stress_after!), 0) / rated.length : null
  const homePlays = (tracks.data?.tracks ?? []).flatMap((t) => (t.plays ?? []).map((p) => ({ ...p, title: t.title })))
  const personalBlocks = BLOCK_LIST.filter((b) => b.kind === 'personal')

  const shareUrl = (t: HomeTrack) => `${publicBase}/listen/${t.share_token}`
  const copy = async (t: HomeTrack) => {
    await navigator.clipboard.writeText(shareUrl(t)).catch(() => {})
    setCopied(t.id)
    setTimeout(() => setCopied(null), 1800)
  }

  return (
    <>
      <PageHeader
        title={c.name}
        sub={
          <>
            {LANG_NAME[c.language]} · called “{firstName(c)}” in sessions {c.archived && '· archived'}
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
            <Button variant="secondary" onClick={() => nav(`/journeys/new?client=${c.id}`)}>
              <Headphones className="h-4 w-4" /> New journey
            </Button>
            <Button onClick={() => nav(`/descent?client=${c.id}`)}>
              <Waves className="h-4 w-4" /> Start Sensory Descent
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rs-card p-5 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold">Stress before and after</h2>
            <div className="flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-muted" /> before</span>
              <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> after</span>
            </div>
          </div>
          <StressChart
            points={[...s].reverse().map((x) => ({
              at: x.started_at,
              before: x.stress_before,
              after: x.stress_after,
              label: x.module === 'descent' ? 'Sensory Descent' : x.journey_title ?? 'Journey',
            }))}
          />
        </div>
        <div className="rs-card space-y-4 p-5">
          <Stat label="Sessions" value={String(s.length)} />
          <Stat
            label="Average change in a session"
            value={avgDrop === null ? '–' : `${avgDrop > 0 ? '−' : avgDrop < 0 ? '+' : ''}${Math.abs(avgDrop).toFixed(1)} points`}
            hint={avgDrop !== null && avgDrop > 0 ? 'Stress lower after sessions' : undefined}
          />
          <Stat label="Home practice plays" value={String(homePlays.length)} />
          <div>
            <div className="rs-label">Safe place</div>
            <p className="text-sm">{c.safe_place || <span className="text-faint">Not set yet</span>}</p>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-2xl font-semibold">Sessions</h2>
          {s.length === 0 ? (
            <Empty>No sessions yet.</Empty>
          ) : (
            <div className="rs-card divide-y divide-line">
              {s.map((x) => (
                <Link key={x.id} to={`/sessions/${x.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-paper">
                  <div className="flex-1">
                    <div className="font-semibold">{x.module === 'descent' ? 'Sensory Descent' : x.journey_title ?? 'Guided Journey'}</div>
                    <div className="text-muted">
                      {dateTime(x.started_at)}
                      {x.ended_at && ` · ${minutes((new Date(x.ended_at).getTime() - new Date(x.started_at).getTime()) / 1000)}`}
                      {x.summary?.groundings ? ` · grounded ${x.summary.groundings}×` : ''}
                    </div>
                  </div>
                  <div className="text-right text-muted">
                    {x.stress_before ?? '–'} → <b className="text-ink">{x.stress_after ?? '–'}</b>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-2xl font-semibold">Journeys</h2>
          {journeys.data?.journeys.length ? (
            <div className="rs-card divide-y divide-line">
              {journeys.data.journeys.map((j) => (
                <div key={j.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                  <div className="mr-auto">
                    <div className="font-semibold">{j.title}</div>
                    <div className="text-muted">{LANG_NAME[j.language]} · {j.plan.blocks.length} blocks</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => nav(`/journeys/${j.id}/edit`)}>Edit</Button>
                  <Button size="sm" variant="secondary" onClick={() => nav(`/journeys/${j.id}/home`)}>Home audio</Button>
                  <Button size="sm" onClick={() => nav(`/journeys/${j.id}/run`)}><Play className="h-3.5 w-3.5" /> Run</Button>
                </div>
              ))}
            </div>
          ) : (
            <Empty>
              No journeys for {firstName(c)} yet. <Link className="font-semibold text-brand-2" to={`/journeys/new?client=${c.id}`}>Build one</Link>
            </Empty>
          )}

          <h2 className="mt-8 mb-3 text-2xl font-semibold">Home practice</h2>
          {tracks.data?.tracks.length ? (
            <div className="space-y-3">
              {tracks.data.tracks.map((t) => (
                <div key={t.id} className="rs-card p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-auto">
                      <div className="font-semibold">{t.title}</div>
                      <div className="text-muted">
                        {mmss(t.duration_s)} · made {dateTime(t.created_at)} · played {t.play_count}×
                      </div>
                    </div>
                    {t.revoked ? (
                      <Pill>Link turned off</Pill>
                    ) : (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => copy(t)}>
                          <Copy className="h-3.5 w-3.5" /> {copied === t.id ? 'Copied' : 'Copy link'}
                        </Button>
                        <a
                          className="rounded-[20px] bg-[#25d366] px-3 py-1.5 text-sm font-semibold text-white"
                          target="_blank"
                          rel="noreferrer"
                          href={`https://wa.me/?text=${encodeURIComponent(`Your relaxation practice: ${shareUrl(t)}`)}`}
                        >
                          WhatsApp
                        </a>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      title={t.revoked ? 'Turn the link back on' : 'Turn the link off'}
                      onClick={async () => {
                        await api(`/home-tracks/${t.id}`, { method: 'PATCH', body: { revoked: !t.revoked } })
                        tracks.reload()
                      }}
                    >
                      <Archive className="h-3.5 w-3.5" /> {t.revoked ? 'Turn on' : 'Turn off'}
                    </Button>
                  </div>
                  {t.plays?.length ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {t.plays.slice(0, 12).map((p, i) => (
                        <span key={i} className="rounded-lg bg-paper px-2 py-1 text-xs text-muted" title={dateTime(p.started_at)}>
                          {new Date(p.started_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: {p.stress_before ?? '–'} → {p.stress_after ?? '–'}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <Empty>Make home practice audio from one of {firstName(c)}’s journeys and send the link.</Empty>
          )}
        </section>
      </div>

      <section className="mt-10">
        <h2 className="mb-1 text-2xl font-semibold">Personal recordings</h2>
        <p className="mb-3 text-sm text-muted">
          The short parts only {firstName(c)} hears: their name and their safe place. Everything else uses your standard recordings.
        </p>
        <div className="rs-card divide-y divide-line">
          {personalBlocks.map((b) => {
            const r = recs.map.get(recKey(b.key, c.language))
            return (
              <div key={b.key} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="mr-auto">
                  <div className="font-semibold">{b.title}</div>
                  <div className="text-muted">{LANG_NAME[c.language]}</div>
                </div>
                {r ? (
                  <>
                    <audio controls preload="none" src={`/api/recordings/${r.id}/audio`} className="h-9" />
                    <Button size="sm" variant="ghost" onClick={() => setRecording(b.key)}><Mic className="h-3.5 w-3.5" /> Re-record</Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => setRecording(b.key)}><Mic className="h-3.5 w-3.5" /> Record</Button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <div className="mt-10 border-t border-line pt-6">
        <Button
          variant="ghost"
          onClick={async () => {
            await api(`/clients/${c.id}`, { method: 'PATCH', body: { archived: !c.archived } })
            client.reload()
          }}
        >
          <Archive className="h-4 w-4" /> {c.archived ? 'Restore client' : 'Archive client'}
        </Button>
        <Button
          variant="ghost"
          className="text-danger"
          onClick={async () => {
            if (!confirm(`Delete ${c.name} and all their sessions, recordings and home audio? This can’t be undone.`)) return
            await api(`/clients/${c.id}`, { method: 'DELETE' })
            nav('/')
          }}
        >
          <Trash2 className="h-4 w-4" /> Delete client
        </Button>
      </div>

      {editing && (
        <ClientForm
          client={c}
          onClose={() => setEditing(false)}
          onSaved={(nc) => {
            setEditing(false)
            client.setData({ client: nc })
          }}
        />
      )}
      {recording && (
        <BlockRecorder
          block={BLOCKS[recording]}
          lang={c.language}
          client={c}
          existing={recs.map.get(recKey(recording, c.language))}
          onClose={() => setRecording(null)}
          onSaved={() => {
            setRecording(null)
            recs.reload()
          }}
        />
      )}
    </>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="rs-label">{label}</div>
      <div className="font-display text-2xl font-semibold">{value}</div>
      {hint && <div className="text-xs text-ok">{hint}</div>}
    </div>
  )
}

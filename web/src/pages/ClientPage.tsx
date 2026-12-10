import { Archive, ArrowLeft, Copy, Headphones, Mic, Pencil, Play, Trash2, Waves } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BlockRecorder } from '../components/BlockRecorder'
import { StressChart } from '../components/StressChart'
import { Button, Empty, ErrorNote, Pill, SectionHead, Spinner } from '../components/ui'
import { BLOCK_LIST, BLOCKS } from '../data/protocols'
import { api } from '../lib/api'
import { usePublicBase } from '../lib/auth'
import { dateTime, firstName, minutes, mmss } from '../lib/format'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME } from '../lib/stages'
import type { Client, HomeTrack, Journey, SessionRow } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { avatarTint, ClientForm } from './ClientsPage'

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
      <Link to="/" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> All clients
      </Link>

      {/* Profile hero: who they are, how they're doing, and the two ways to begin. */}
      <section className="rs-card mb-8 overflow-hidden">
        <div className="flex flex-wrap items-center gap-6 p-6 sm:p-7">
          <div
            className="flex h-20 w-20 flex-none items-center justify-center rounded-full font-display text-[34px] text-ink ring-8 ring-[var(--bg)]"
            style={{ background: avatarTint(c.id) }}
          >
            {c.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="rs-eyebrow mb-2">Client{c.archived ? ' · archived' : ''}</div>
            <h1 className="truncate font-display text-[36px] leading-tight tracking-[-0.02em]">{c.name}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill>{LANG_NAME[c.language]}</Pill>
              <Pill>Called “{firstName(c)}” in sessions</Pill>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
            <Button variant="secondary" onClick={() => nav(`/journeys/new?client=${c.id}`)}>
              <Headphones className="h-4 w-4" /> New journey
            </Button>
            <Button onClick={() => nav(`/descent?client=${c.id}`)}>
              <Waves className="h-4 w-4" /> Start Sensory Descent
            </Button>
          </div>
        </div>
        <div className="grid border-t border-line bg-[color-mix(in_srgb,var(--surface)_55%,var(--surface-2))] sm:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.6fr)] sm:divide-x sm:divide-line">
          <Stat label="Sessions" value={String(s.length)} />
          <Stat
            label="Average change"
            value={avgDrop === null ? '–' : `${avgDrop > 0 ? '−' : avgDrop < 0 ? '+' : ''}${Math.abs(avgDrop).toFixed(1)}`}
            hint={avgDrop === null ? undefined : avgDrop > 0 ? 'points lower after sessions' : 'points per session'}
          />
          <Stat label="Home practice plays" value={String(homePlays.length)} />
          <div className="px-6 py-4">
            <div className="text-xs font-bold text-muted">Safe place</div>
            {c.safe_place ? (
              <p className="mt-1 font-display text-[17px] italic leading-snug">“{c.safe_place}”</p>
            ) : (
              <p className="mt-1 text-sm text-faint">Not set yet. Add it with Edit.</p>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <section className="rs-card p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="rs-h2">Stress, before and after</h2>
                <p className="mt-1 text-sm text-muted">Each line is one session: from the rating before to the rating after.</p>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold text-muted">
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-muted" /> before</span>
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-brand" /> after</span>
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
          </section>

          <section>
            <SectionHead title="Sessions" sub={s.length ? `${s.length} logged, newest first.` : undefined} />
            {s.length === 0 ? (
              <Empty>No sessions yet.</Empty>
            ) : (
              <div className="rs-card rs-rows overflow-hidden">
                {s.map((x) => (
                  <Link key={x.id} to={`/sessions/${x.id}`} className="group flex items-center gap-4 px-5 py-3.5 text-sm transition hover:bg-paper">
                    <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-full ${x.module === 'descent' ? 'bg-[var(--strong-bg)] text-lime' : 'bg-lime text-[#0b0b0b]'}`}>
                      {x.module === 'descent' ? <Waves className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{x.module === 'descent' ? 'Sensory Descent' : x.journey_title ?? 'Guided Journey'}</div>
                      <div className="text-[13px] text-muted">
                        {dateTime(x.started_at)}
                        {x.ended_at && ` · ${minutes((new Date(x.ended_at).getTime() - new Date(x.started_at).getTime()) / 1000)}`}
                        {x.summary?.groundings ? ` · grounded ${x.summary.groundings}×` : ''}
                      </div>
                    </div>
                    {(x.stress_before !== null || x.stress_after !== null) && (
                      <span className="flex-none rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-muted">
                        {x.stress_before ?? '–'} → <b className="text-ink">{x.stress_after ?? '–'}</b>
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-8">
          <section>
            <SectionHead title="Journeys" />
            {journeys.data?.journeys.length ? (
              <div className="space-y-3">
                {journeys.data.journeys.map((j) => (
                  <div key={j.id} className="rs-card p-4 text-sm">
                    <div className="font-bold">{j.title}</div>
                    <div className="text-[13px] text-muted">{LANG_NAME[j.language]} · {j.plan.blocks.length} blocks</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => nav(`/journeys/${j.id}/run`)}><Play className="h-3.5 w-3.5" /> Run</Button>
                      <Button size="sm" variant="secondary" onClick={() => nav(`/journeys/${j.id}/home`)}>Home audio</Button>
                      <Button size="sm" variant="ghost" onClick={() => nav(`/journeys/${j.id}/edit`)}>Edit</Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>
                No journeys for {firstName(c)} yet.{' '}
                <Link className="font-bold text-ink underline underline-offset-4" to={`/journeys/new?client=${c.id}`}>Build one</Link>
              </Empty>
            )}
          </section>

          <section>
            <SectionHead title="Home practice" sub="Audio links they play at home, with their own ratings." />
            {tracks.data?.tracks.length ? (
              <div className="space-y-3">
                {tracks.data.tracks.map((t) => (
                  <div key={t.id} className="rs-card p-4 text-sm">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">{t.title}</div>
                        <div className="text-[13px] text-muted">
                          {mmss(t.duration_s)} · made {dateTime(t.created_at)} · played {t.play_count}×
                        </div>
                      </div>
                      {t.revoked && <Pill>Link off</Pill>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {!t.revoked && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => copy(t)}>
                            <Copy className="h-3.5 w-3.5" /> {copied === t.id ? 'Copied' : 'Copy link'}
                          </Button>
                          <a
                            className="inline-flex h-9 items-center rounded-full bg-[#25d366] px-4 text-[12.5px] font-bold text-white transition hover:-translate-y-0.5"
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
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                        {t.plays.slice(0, 12).map((p, i) => (
                          <span key={i} className="rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-muted" title={dateTime(p.started_at)}>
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

          <section>
            <SectionHead
              title="Personal recordings"
              sub={`The short parts only ${firstName(c)} hears: their name and their safe place.`}
            />
            <div className="rs-card rs-rows overflow-hidden">
              {personalBlocks.map((b) => {
                const r = recs.map.get(recKey(b.key, c.language))
                return (
                  <div key={b.key} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm">
                    <span className={`h-2 w-2 flex-none rounded-full ${r ? 'bg-ok' : 'bg-[var(--line-2)]'}`} title={r ? 'Recorded' : 'Not recorded yet'} />
                    <div className="mr-auto min-w-0">
                      <div className="font-bold">{b.title}</div>
                      <div className="text-[13px] text-muted">{LANG_NAME[c.language]}{r ? '' : ' · not recorded yet'}</div>
                    </div>
                    {r ? (
                      <>
                        <audio controls preload="none" src={`/api/recordings/${r.id}/audio`} className="h-9 max-w-full" />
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
        </div>
      </div>

      <div className="mt-12 flex flex-wrap gap-2 border-t border-line pt-6">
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
    <div className="px-6 py-4">
      <div className="text-xs font-bold text-muted">{label}</div>
      <div className="mt-1 font-display text-[30px] leading-none">{value}</div>
      {hint && <div className="mt-1 text-xs font-semibold text-ok">{hint}</div>}
    </div>
  )
}

import { ArrowRight, Headphones, Plus, Search, Waves } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Empty, ErrorNote, Modal, PageHeader, SectionHead, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { dateTime } from '../lib/format'
import { LANG_NAME } from '../lib/stages'
import type { Client, SessionRow } from '../lib/types'
import { useAsync } from '../lib/useAsync'

/** A soft, stable colour for a client's initial, so each one is easy to spot. */
const AVATAR_TINTS = ['#dde5d6', '#e8dfcf', '#dfe3ee', '#efdcd3', '#e3eae8', '#ece3c8']
export function avatarTint(seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TINTS[h % AVATAR_TINTS.length]
}

/** Slow concentric ripples, drawn behind the module tiles. */
function Ripples({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true" fill="none" stroke="currentColor">
      {[18, 38, 58, 78, 98].map((r, i) => (
        <circle key={r} cx="100" cy="100" r={r} strokeWidth={1.2} opacity={1 - i * 0.17} />
      ))}
    </svg>
  )
}

export function ClientsPage() {
  const { me } = useAuth()
  const nav = useNavigate()
  const clients = useAsync(() => api<{ clients: Client[] }>('/clients'), [])
  const recent = useAsync(() => api<{ sessions: SessionRow[] }>('/sessions', { query: { limit: 6 } }), [])
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const all = clients.data?.clients ?? []
  const list = all.filter((c) => (showArchived || !c.archived) && c.name.toLowerCase().includes(q.trim().toLowerCase()))
  const active = all.filter((c) => !c.archived).length
  const logged = all.reduce((n, c) => n + (c.session_count ?? 0), 0)

  return (
    <>
      <PageHeader
        eyebrow="Your practice"
        title={me && me.name !== 'Therapist' ? `Hello, ${me.name.split(' ')[0]}` : 'Welcome back'}
        sub="Choose a module to begin a session, or open a client to see their progress."
        actions={
          clients.data && (
            <div className="flex divide-x divide-line rounded-2xl border border-line bg-surface/70">
              <Stat n={active} label={active === 1 ? 'client' : 'clients'} />
              <Stat n={logged} label={logged === 1 ? 'session logged' : 'sessions logged'} />
            </div>
          )
        }
      />

      <div className="mb-12 grid gap-5 md:grid-cols-[1.15fr_1fr]">
        <Link
          to="/descent"
          className="group relative isolate flex min-h-[230px] flex-col justify-between overflow-hidden rounded-[26px] bg-[var(--strong-bg)] p-7 text-[var(--strong-fg)] shadow-[var(--shadow-lift)] transition hover:-translate-y-0.5"
        >
          <Ripples className="absolute -right-16 -top-16 -z-10 h-80 w-80 text-lime/25 transition duration-700 group-hover:scale-110" />
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lime text-[#0b0b0b]">
              <Waves className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/55">Module 1</span>
          </div>
          <div>
            <h2 className="font-display text-[32px] leading-tight">Sensory Descent</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/70">
              Nature scene, sound mixer and breath pacer on autopilot. Four big buttons while you work, a grounding button, and an automatic log.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-lime">
              Set up a session <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </span>
          </div>
        </Link>
        <Link
          to="/journeys"
          className="group relative isolate flex min-h-[230px] flex-col justify-between overflow-hidden rounded-[26px] border border-line bg-sage p-7 transition hover:-translate-y-0.5"
        >
          <Ripples className="absolute -bottom-20 -right-14 -z-10 h-80 w-80 text-[var(--strong-bg)]/15 transition duration-700 group-hover:scale-110" />
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--strong-bg)] text-lime">
              <Headphones className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-muted">Module 2</span>
          </div>
          <div>
            <h2 className="font-display text-[32px] leading-tight">Guided Journeys</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              PMR, autogenic training and safe-place imagery in your own voice, in English or Hindi, plus home practice audio for every day.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-ink">
              Open the library <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </span>
          </div>
        </Link>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <section>
          <SectionHead
            title="Clients"
            sub="Open a client to see their stress ratings, journeys and home practice."
            actions={
              <>
                <label className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                  <span className="sr-only">Search clients</span>
                  <input className="rs-field w-52 pl-10" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
                </label>
                <Button onClick={() => setAdding(true)}>
                  <Plus className="h-4 w-4" /> Add client
                </Button>
              </>
            }
          />
          {clients.loading && !clients.data ? (
            <Spinner />
          ) : clients.error ? (
            <ErrorNote>{clients.error}</ErrorNote>
          ) : list.length === 0 ? (
            <Empty>{q ? 'No client matches that search.' : 'No clients yet. Add your first client to personalise journeys and track stress ratings.'}</Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((c) => (
                <Link key={c.id} to={`/clients/${c.id}`} className="rs-card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:border-[var(--line-2)]">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-xl text-ink"
                    style={{ background: avatarTint(c.id) }}
                  >
                    {c.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold">
                      {c.name} {c.archived && <span className="text-xs font-semibold text-faint">(archived)</span>}
                    </div>
                    <div className="mt-0.5 text-[13px] text-muted">
                      {LANG_NAME[c.language]} · {c.session_count ?? 0} session{c.session_count === 1 ? '' : 's'}
                    </div>
                    <div className="mt-0.5 text-xs text-faint">{c.last_session_at ? `Last seen ${dateTime(c.last_session_at)}` : 'No sessions yet'}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 flex-none text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
                </Link>
              ))}
            </div>
          )}
          {all.some((c) => c.archived) && (
            <button className="mt-4 text-sm font-semibold text-muted underline underline-offset-4" onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? 'Hide archived clients' : 'Show archived clients'}
            </button>
          )}
        </section>

        <aside>
          <SectionHead title="Recent sessions" />
          {recent.data?.sessions.length ? (
            <ol className="rs-card relative px-5 py-3">
              <span className="absolute bottom-7 left-[25px] top-7 w-px bg-line" aria-hidden="true" />
              {recent.data.sessions.map((s) => (
                <li key={s.id}>
                  <Link to={`/sessions/${s.id}`} className="group relative flex gap-4 rounded-xl py-3 text-sm">
                    <span
                      className={`relative mt-1 h-2.5 w-2.5 flex-none rounded-full ring-4 ring-surface ${s.module === 'descent' ? 'bg-[var(--strong-bg)]' : 'bg-lime'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold group-hover:underline group-hover:underline-offset-4">{s.client_name ?? 'Practice run'}</span>
                      <span className="block text-[13px] text-muted">
                        {s.module === 'descent' ? 'Sensory Descent' : s.journey_title ?? 'Guided Journey'}
                      </span>
                      <span className="block text-xs text-faint">{dateTime(s.started_at)}</span>
                    </span>
                    {(s.stress_before !== null || s.stress_after !== null) && (
                      <span className="flex-none self-center rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-muted">
                        {s.stress_before ?? '–'} → <b className="text-ink">{s.stress_after ?? '–'}</b>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>Sessions you run appear here.</Empty>
          )}
        </aside>
      </div>

      {adding && (
        <ClientForm
          onClose={() => setAdding(false)}
          onSaved={(c) => {
            setAdding(false)
            nav(`/clients/${c.id}`)
          }}
        />
      )}
    </>
  )
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="px-5 py-3">
      <div className="font-display text-[28px] leading-none">{n}</div>
      <div className="mt-1 text-xs font-semibold text-muted">{label}</div>
    </div>
  )
}

export function ClientForm({ client, onClose, onSaved }: { client?: Client; onClose: () => void; onSaved: (c: Client) => void }) {
  const [f, setF] = useState({
    name: client?.name ?? '',
    preferredName: client?.preferred_name ?? '',
    language: client?.language ?? 'en',
    safePlace: client?.safe_place ?? '',
    notes: client?.notes ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const r = client
        ? await api<{ client: Client }>(`/clients/${client.id}`, { method: 'PATCH', body: f })
        : await api<{ client: Client }>('/clients', { body: f })
      onSaved(r.client)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title={client ? 'Edit client' : 'Add a client'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="rs-label" htmlFor="cn">Full name</label>
            <input id="cn" className="rs-field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div>
            <label className="rs-label" htmlFor="cp">Name used in sessions</label>
            <input id="cp" className="rs-field" placeholder="e.g. Asha" value={f.preferredName} onChange={(e) => setF({ ...f, preferredName: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="rs-label" htmlFor="cl">Session language</label>
          <select id="cl" className="rs-field" value={f.language} onChange={(e) => setF({ ...f, language: e.target.value as 'en' | 'hi' })}>
            <option value="en">{LANG_NAME.en}</option>
            <option value="hi">{LANG_NAME.hi}</option>
          </select>
        </div>
        <div>
          <label className="rs-label" htmlFor="cs">Safe place, in the client’s own words</label>
          <textarea
            id="cs"
            className="rs-field"
            rows={3}
            placeholder="e.g. a quiet beach at sunrise, warm sand, the sound of small waves"
            value={f.safePlace}
            onChange={(e) => setF({ ...f, safePlace: e.target.value })}
          />
          <p className="mt-1 text-xs text-muted">Used in the safe-place journey. You record this part yourself, in a few seconds.</p>
        </div>
        <div>
          <label className="rs-label" htmlFor="cno">Private notes</label>
          <textarea id="cno" className="rs-field" rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>{client ? 'Save' : 'Add client'}</Button>
        </div>
      </form>
    </Modal>
  )
}

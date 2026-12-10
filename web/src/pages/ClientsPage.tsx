import { Headphones, Plus, Sparkles, Waves } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Empty, ErrorNote, Modal, PageHeader, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { dateTime } from '../lib/format'
import { LANG_NAME } from '../lib/stages'
import type { Client, SessionRow } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export function ClientsPage() {
  const { me } = useAuth()
  const nav = useNavigate()
  const clients = useAsync(() => api<{ clients: Client[] }>('/clients'), [])
  const recent = useAsync(() => api<{ sessions: SessionRow[] }>('/sessions', { query: { limit: 6 } }), [])
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const list = (clients.data?.clients ?? []).filter(
    (c) => (showArchived || !c.archived) && c.name.toLowerCase().includes(q.trim().toLowerCase()),
  )

  return (
    <>
      <PageHeader title={me && me.name !== 'Therapist' ? `Hello, ${me.name.split(' ')[0]}` : 'Welcome'} sub="Choose a module to start a session, or open a client." />

      <div className="mb-10 grid gap-4 md:grid-cols-2">
        <Link to="/descent" className="rs-card group flex gap-4 p-5 transition hover:border-brand-2">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[28px] bg-[var(--strong-bg)] text-lime">
            <Waves className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-semibold group-hover:text-brand-2">Module 1 · Sensory Descent</h2>
            <p className="mt-1 text-sm text-muted">
              Nature scene, sound mixer and breath pacer on autopilot. Four big buttons while you work, a grounding button, and an automatic log.
            </p>
          </div>
        </Link>
        <Link to="/journeys" className="rs-card group flex gap-4 p-5 transition hover:border-brand-2">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[28px] bg-lime text-[#0b0b0b]">
            <Headphones className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-semibold group-hover:text-brand-2">Module 2 · Guided Journeys</h2>
            <p className="mt-1 text-sm text-muted">
              PMR, autogenic training and safe-place imagery in your own voice, in English or Hindi, plus home practice audio clients can play every day.
            </p>
          </div>
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="mr-auto text-2xl font-semibold">Clients</h2>
            <input className="rs-field max-w-56" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <Button onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Add client
            </Button>
          </div>
          {clients.loading && !clients.data ? (
            <Spinner />
          ) : clients.error ? (
            <ErrorNote>{clients.error}</ErrorNote>
          ) : list.length === 0 ? (
            <Empty>{q ? 'No client matches that search.' : 'No clients yet. Add your first client to personalise journeys and track stress ratings.'}</Empty>
          ) : (
            <div className="rs-card divide-y divide-line">
              {list.map((c) => (
                <Link key={c.id} to={`/clients/${c.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-paper">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand font-semibold text-brand">
                    {c.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {c.name} {c.archived && <span className="text-xs font-normal text-faint">(archived)</span>}
                    </div>
                    <div className="text-sm text-muted">
                      {LANG_NAME[c.language]} · {c.session_count ?? 0} session{c.session_count === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="hidden text-right text-sm text-faint sm:block">
                    {c.last_session_at ? `Last: ${dateTime(c.last_session_at)}` : 'No sessions yet'}
                  </div>
                </Link>
              ))}
            </div>
          )}
          {(clients.data?.clients ?? []).some((c) => c.archived) && (
            <button className="mt-3 text-sm text-muted underline" onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? 'Hide archived clients' : 'Show archived clients'}
            </button>
          )}
        </section>

        <aside>
          <h2 className="mb-3 flex items-center gap-2 text-2xl font-semibold">
            <Sparkles className="h-5 w-5 text-alert" /> Recent sessions
          </h2>
          {recent.data?.sessions.length ? (
            <div className="space-y-2">
              {recent.data.sessions.map((s) => (
                <Link key={s.id} to={`/sessions/${s.id}`} className="rs-card block px-4 py-3 text-sm transition hover:border-brand-2">
                  <div className="font-semibold">{s.client_name ?? 'Practice run'}</div>
                  <div className="text-muted">
                    {s.module === 'descent' ? 'Sensory Descent' : s.journey_title ?? 'Guided Journey'} · {dateTime(s.started_at)}
                  </div>
                  {(s.stress_before !== null || s.stress_after !== null) && (
                    <div className="mt-1 text-muted">
                      Stress {s.stress_before ?? '–'} → <b className="text-ink">{s.stress_after ?? '–'}</b>
                    </div>
                  )}
                </Link>
              ))}
            </div>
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

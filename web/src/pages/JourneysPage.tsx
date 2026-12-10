import { Headphones, Play, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button, Empty, PageHeader, Pill, Spinner } from '../components/ui'
import { BLOCKS, PROTOCOLS } from '../data/protocols'
import { api } from '../lib/api'
import { date } from '../lib/format'
import { LANG_NAME, STAGE_INFO } from '../lib/stages'
import type { Journey } from '../lib/types'
import { useAsync } from '../lib/useAsync'

export function JourneysPage() {
  const nav = useNavigate()
  const journeys = useAsync(() => api<{ journeys: Journey[] }>('/journeys'), [])
  return (
    <>
      <PageHeader
        title="Guided Journeys"
        sub="Ready-made protocols in your own voice. Record each standard part once; record only the short personal parts for each client."
        actions={
          <Button variant="secondary" onClick={() => nav('/studio')}>
            Recording studio
          </Button>
        }
      />

      <h2 className="mb-3 text-2xl font-semibold">Protocol library</h2>
      <div className="mb-10 grid gap-4 md:grid-cols-3">
        {PROTOCOLS.map((p) => (
          <div key={p.key} className="rs-card flex flex-col p-5">
            <h3 className="text-xl font-semibold">{p.title}</h3>
            <p className="hi text-sm text-muted">{p.titleHi}</p>
            <p className="mt-2 flex-1 text-sm">{p.summary}</p>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full">
              {p.blocks.map((k, i) => (
                <div key={i} className="flex-1" style={{ background: STAGE_INFO[BLOCKS[k].stage].color }} title={BLOCKS[k].title} />
              ))}
            </div>
            <p className="mt-2 text-xs text-faint">
              {p.blocks.length} blocks · {p.basis}
            </p>
            <Button className="mt-4" onClick={() => nav(`/journeys/new?protocol=${p.key}`)}>
              <Plus className="h-4 w-4" /> Build a journey
            </Button>
          </div>
        ))}
      </div>

      <h2 className="mb-3 text-2xl font-semibold">Saved journeys</h2>
      {journeys.loading && !journeys.data ? (
        <Spinner />
      ) : !journeys.data?.journeys.length ? (
        <Empty>Journeys you build appear here, ready to run in session or to send as home practice.</Empty>
      ) : (
        <div className="rs-card divide-y divide-line">
          {journeys.data.journeys.map((j) => (
            <div key={j.id} className="flex flex-wrap items-center gap-2 px-5 py-3.5">
              <div className="mr-auto min-w-0">
                <Link to={`/journeys/${j.id}/edit`} className="font-semibold hover:text-brand-2">
                  {j.title}
                </Link>
                <div className="text-sm text-muted">
                  {j.client_name ?? 'No client'} · {LANG_NAME[j.language]} · {j.plan.blocks.length} blocks · updated {date(j.updated_at)}
                </div>
              </div>
              <Pill>{PROTOCOLS.find((p) => p.key === j.protocol_key)?.title ?? 'Custom'}</Pill>
              <Button size="sm" variant="ghost" onClick={() => nav(`/journeys/${j.id}/home`)} disabled={!j.client_id} title={j.client_id ? '' : 'Choose a client first'}>
                <Headphones className="h-3.5 w-3.5" /> Home audio
              </Button>
              <Button size="sm" onClick={() => nav(`/journeys/${j.id}/run`)}>
                <Play className="h-3.5 w-3.5" /> Run
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Delete"
                onClick={async () => {
                  if (!confirm(`Delete “${j.title}”? Sessions already run keep their logs.`)) return
                  await api(`/journeys/${j.id}`, { method: 'DELETE' })
                  journeys.reload()
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

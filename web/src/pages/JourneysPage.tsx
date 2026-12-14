import { ChevronDown, Headphones, Mic, Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Empty, PageHeader, Pill, SectionHead, Spinner } from '../components/ui'
import { BLOCKS, PROTOCOLS } from '../data/protocols'
import { api } from '../lib/api'
import { date } from '../lib/format'
import { LANG_NAME, STAGE_INFO } from '../lib/stages'
import type { Journey } from '../lib/types'
import { useAsync } from '../lib/useAsync'

/** Saved journeys shown before "Show all" is pressed. */
const SAVED_PREVIEW = 4

export function JourneysPage() {
  const nav = useNavigate()
  const journeys = useAsync(() => api<{ journeys: Journey[] }>('/journeys'), [])
  const [showAll, setShowAll] = useState(false)
  const saved = journeys.data?.journeys ?? []
  const shown = showAll ? saved : saved.slice(0, SAVED_PREVIEW)
  return (
    <>
      <PageHeader
        eyebrow="Module 2"
        title="Guided Journeys"
        sub="Ready-made protocols in your own voice. Record each standard part once; record only the short personal parts for each client."
        actions={
          <Button variant="secondary" onClick={() => nav('/studio')}>
            <Mic className="h-4 w-4" /> Recording studio
          </Button>
        }
      />

      <SectionHead title="Protocol library" sub="Start from a protocol, then shape it for one client." />
      <div className="mb-12 grid gap-5 md:grid-cols-3">
        {PROTOCOLS.map((p, n) => (
          <div key={p.key} className="rs-card group flex flex-col overflow-hidden">
            {/* The protocol's arc: one band per block, coloured by stage. */}
            <div className="flex h-24 items-end gap-[3px] bg-[var(--strong-bg)] px-5 pb-5 pt-4">
              {p.blocks.map((k, i) => {
                const st = STAGE_INFO[BLOCKS[k].stage]
                return (
                  <div
                    key={i}
                    className="flex-1 rounded-full opacity-90 transition-all duration-500 group-hover:opacity-100"
                    style={{ background: st.color, height: `${22 + st.depth * 62}%` }}
                    title={BLOCKS[k].title}
                  />
                )
              })}
            </div>
            <div className="flex flex-1 flex-col p-5">
              <div className="font-display text-sm italic text-faint">No. {String(n + 1).padStart(2, '0')}</div>
              <h3 className="mt-1 font-display text-[23px] leading-tight">{p.title}</h3>
              <p className="hi mt-0.5 text-sm text-muted">{p.titleHi}</p>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-ink/85">{p.summary}</p>
              <p className="mt-3 text-xs font-semibold text-faint">
                {p.blocks.length} blocks · {p.basis}
              </p>
              <Button className="mt-5 w-full" onClick={() => nav(`/journeys/new?protocol=${p.key}`)}>
                <Plus className="h-4 w-4" /> Build a journey
              </Button>
            </div>
          </div>
        ))}
      </div>

      <SectionHead
        title="Saved journeys"
        sub="Run them in session, or turn them into home practice audio."
        actions={
          saved.length > SAVED_PREVIEW && (
            <Button variant="secondary" size="sm" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
              {showAll ? 'Show fewer' : `Show all ${saved.length}`}
              <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? 'rotate-180' : ''}`} />
            </Button>
          )
        }
      />
      {journeys.loading && !journeys.data ? (
        <Spinner />
      ) : !journeys.data?.journeys.length ? (
        <Empty>Journeys you build appear here, ready to run in session or to send as home practice.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((j) => (
            <div key={j.id} className="rs-card flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-lime text-[#0b0b0b]">
                  <Headphones className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link to={`/journeys/${j.id}/edit`} className="block truncate text-[15px] font-bold hover:underline hover:underline-offset-4">
                    {j.title}
                  </Link>
                  <div className="text-[13px] text-muted">
                    {j.client_name ?? 'No client'} · {LANG_NAME[j.language]} · {j.plan.blocks.length} blocks
                  </div>
                </div>
                <Pill>{PROTOCOLS.find((p) => p.key === j.protocol_key)?.title ?? 'Custom'}</Pill>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <Button size="sm" onClick={() => nav(PROTOCOLS.some((p) => p.key === j.protocol_key) ? `/journeys/${j.id}/edit` : `/journeys/${j.id}/run`)}>
                  <Play className="h-3.5 w-3.5" /> Run
                </Button>
                <Button size="sm" variant="secondary" onClick={() => nav(`/journeys/${j.id}/home`)} disabled={!j.client_id} title={j.client_id ? '' : 'Choose a client first'}>
                  <Headphones className="h-3.5 w-3.5" /> Home audio
                </Button>
                <span className="ml-auto text-xs font-semibold text-faint">updated {date(j.updated_at)}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  title="Delete"
                  aria-label={`Delete ${j.title}`}
                  onClick={async () => {
                    if (!confirm(`Delete “${j.title}”? Sessions already run keep their logs.`)) return
                    await api(`/journeys/${j.id}`, { method: 'DELETE' })
                    journeys.reload()
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

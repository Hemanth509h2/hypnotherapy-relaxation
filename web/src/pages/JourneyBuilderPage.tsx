import { ArrowDown, ArrowLeft, ArrowUp, Check, Headphones, Mic, Play, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { SOUND_SCENES } from '../audio/ambient'
import { BlockRecorder } from '../components/BlockRecorder'
import { ClientPicker } from '../components/ClientPicker'
import { StageMap } from '../components/StageMap'
import { Button, ErrorNote, PageHeader, Pill, Spinner } from '../components/ui'
import { BLOCK_LIST, BLOCKS, GROUP_NAME, PROTOCOL_BY_KEY, PROTOCOLS, fillScript } from '../data/protocols'
import { api } from '../lib/api'
import { firstName, mmss } from '../lib/format'
import { blockSeconds, missingRecordings, planFromProtocol, planSeconds, stageSeconds } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME, STAGE_INFO, type Lang } from '../lib/stages'
import type { Client, Journey, JourneyPlan } from '../lib/types'

/** The session builder: a protocol's blocks, in order, for one client. */
export function JourneyBuilderPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [loading, setLoading] = useState(!!id)
  const [protocolKey, setProtocolKey] = useState(params.get('protocol') || 'pmr')
  const [title, setTitle] = useState('')
  const [clientId, setClientId] = useState<string | null>(params.get('client'))
  const [client, setClient] = useState<Client | null>(null)
  const [lang, setLang] = useState<Lang>('en')
  const [plan, setPlan] = useState<JourneyPlan>(() => planFromProtocol(params.get('protocol') || 'pmr'))
  const [open, setOpen] = useState<number | null>(null)
  const [recording, setRecording] = useState<string | null>(null)
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const recs = useRecordings(clientId)

  useEffect(() => {
    if (!id) return
    api<{ journey: Journey }>(`/journeys/${id}`)
      .then(({ journey: j }) => {
        setTitle(j.title)
        setProtocolKey(j.protocol_key)
        setClientId(j.client_id)
        setLang(j.language)
        setPlan(j.plan)
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (!clientId) return setClient(null)
    api<{ client: Client }>(`/clients/${clientId}`)
      .then((r) => {
        setClient(r.client)
        if (!id) setLang(r.client.language)
      })
      .catch(() => setClient(null))
  }, [clientId, id])

  const protocol = PROTOCOL_BY_KEY[protocolKey]
  const defaultTitle = `${protocol?.title ?? 'Journey'}${client ? ` for ${firstName(client)}` : ''}`
  const change = (p: JourneyPlan) => {
    setPlan(p)
    setDirty(true)
  }
  const move = (i: number, d: -1 | 1) => {
    const b = [...plan.blocks]
    const j = i + d
    if (j < 0 || j >= b.length) return
    ;[b[i], b[j]] = [b[j], b[i]]
    change({ ...plan, blocks: b })
  }
  const missing = missingRecordings(plan, lang, recs.map)
  const total = planSeconds(plan, lang, recs.map)

  const save = async (then?: 'run' | 'home') => {
    setBusy(true)
    setError(null)
    try {
      const body = { title: title.trim() || defaultTitle, protocolKey, clientId, language: lang, plan }
      const r = id ? await api<{ id: string }>(`/journeys/${id}`, { method: 'PUT', body }) : await api<{ id: string }>('/journeys', { body })
      setDirty(false)
      if (then) nav(`/journeys/${r.id}/${then}`)
      else if (!id) nav(`/journeys/${r.id}/edit`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner />

  return (
    <>
      <Link to="/journeys" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Guided Journeys
      </Link>
      <PageHeader
        eyebrow={protocol?.title ?? 'Journey'}
        title={id ? 'Edit journey' : 'Build a journey'}
        sub="Change the order, leave blocks out, or add any block from the library. The length updates as you record."
        actions={
          <>
            <Button variant="secondary" busy={busy} onClick={() => save()} disabled={!dirty && !!id}>
              {dirty || !id ? 'Save' : <><Check className="h-4 w-4" /> Saved</>}
            </Button>
            <Button variant="secondary" onClick={() => save('home')} disabled={!clientId} title={clientId ? '' : 'Choose a client first'}>
              <Headphones className="h-4 w-4" /> Home audio
            </Button>
            <Button onClick={() => save('run')}>
              <Play className="h-4 w-4" /> Run in session
            </Button>
          </>
        }
      />
      <ErrorNote>{error}</ErrorNote>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="rs-card grid gap-5 p-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="rs-label" htmlFor="jt">Title</label>
              <input id="jt" className="rs-field" placeholder={defaultTitle} value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true) }} />
            </div>
            <div>
              <div className="rs-label">Client</div>
              <ClientPicker value={clientId} onChange={(cid) => { setClientId(cid); setDirty(true) }} allowNone />
            </div>
            <div>
              <div className="rs-label">Language</div>
              <select className="rs-field" value={lang} onChange={(e) => { setLang(e.target.value as Lang); setDirty(true) }}>
                <option value="en">{LANG_NAME.en}</option>
                <option value="hi">{LANG_NAME.hi}</option>
              </select>
            </div>
            <div>
              <div className="rs-label">Protocol</div>
              <select
                className="rs-field"
                value={protocolKey}
                onChange={(e) => {
                  if (plan.blocks.length && !confirm('Start again from this protocol’s blocks?')) return
                  setProtocolKey(e.target.value)
                  change(planFromProtocol(e.target.value))
                }}
              >
                {PROTOCOLS.map((p) => (
                  <option key={p.key} value={p.key}>{p.title}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="rs-label">Nature sound under the voice</div>
              <select className="rs-field" value={plan.scene} onChange={(e) => change({ ...plan, scene: e.target.value })}>
                {SOUND_SCENES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-baseline justify-between px-1 pt-4">
            <h2 className="rs-h2">The journey, block by block</h2>
            <span className="text-sm font-semibold text-muted">{plan.blocks.length} blocks</span>
          </div>
          <div className="rs-card relative px-2 py-2">
            {plan.blocks.length > 1 && <span className="absolute bottom-8 left-[35px] top-8 w-px bg-line" aria-hidden="true" />}
            {plan.blocks.map((b, i) => {
              const def = BLOCKS[b.key]
              if (!def) return null
              const rec = recs.map.get(recKey(b.key, lang))
              const personal = def.kind === 'personal'
              return (
                <div key={`${b.key}-${i}`} className={`relative rounded-2xl px-3 py-2.5 transition ${open === i ? 'bg-paper' : 'hover:bg-paper/60'}`}>
                  <div className="flex items-center gap-3">
                    <span
                      className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ring-4 ring-surface"
                      style={{ background: STAGE_INFO[def.stage].color }}
                      title={STAGE_INFO[def.stage].label}
                    >
                      {i + 1}
                    </span>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === i ? null : i)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{def.title}</span>
                        {personal && <Pill color="var(--color-return)">personal</Pill>}
                      </div>
                      <div className="text-xs text-muted">
                        {STAGE_INFO[def.stage].label} · about {mmss(blockSeconds(b, lang, recs.map))} with the pause
                        {def.caution && <span className="text-danger"> · caution</span>}
                      </div>
                    </button>
                    {rec ? (
                      <span className="flex items-center gap-1 text-xs font-semibold text-ok"><Check className="h-3.5 w-3.5" /> recorded</span>
                    ) : (
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => setRecording(b.key)}
                        disabled={personal && !client}
                        title={personal && !client ? 'Choose a client to record personal parts' : ''}
                      >
                        <Mic className="h-3.5 w-3.5" /> Record
                      </Button>
                    )}
                    <div className="flex">
                      <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Move down" onClick={() => move(i, 1)} disabled={i === plan.blocks.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Remove" onClick={() => change({ ...plan, blocks: plan.blocks.filter((_, k) => k !== i) })}><X className="h-4 w-4" /></IconBtn>
                    </div>
                  </div>
                  {open === i && (
                    <div className="mb-1 ml-11 mt-3 space-y-4 rounded-2xl border border-line bg-surface p-5 text-sm">
                      {def.caution && <p className="text-danger">{def.caution}</p>}
                      <div>
                        <div className="rs-label">Cue card</div>
                        <ul className={lang === 'hi' ? 'hi' : ''}>
                          {def.cue[lang].map((c) => (
                            <li key={c}>• {fillScript(c, { name: client ? firstName(client) : undefined, safePlace: client?.safe_place })}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="rs-label">Script</div>
                        <p className={`font-display text-[16px] leading-relaxed ${lang === 'hi' ? 'hi' : ''}`}>
                          {fillScript(def.script[lang], { name: client ? firstName(client) : undefined, safePlace: client?.safe_place })}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2">
                          Quiet after this block
                          <input
                            type="number"
                            min={0}
                            max={300}
                            className="rs-field w-20"
                            value={b.pauseAfterS}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(300, Number(e.target.value) || 0))
                              change({ ...plan, blocks: plan.blocks.map((x, k) => (k === i ? { ...x, pauseAfterS: v } : x)) })
                            }}
                          />
                          s
                        </label>
                        {rec && (
                          <>
                            <audio controls preload="none" src={`/api/recordings/${rec.id}/audio`} className="h-9" />
                            <Button size="sm" variant="ghost" onClick={() => setRecording(b.key)}><Mic className="h-3.5 w-3.5" /> Re-record</Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-[var(--line-2)] px-3 py-3">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-sand text-muted">
                <Plus className="h-4 w-4" />
              </span>
              <select className="rs-field max-w-sm" value={adding} onChange={(e) => setAdding(e.target.value)}>
                <option value="">Add a block from the library…</option>
                {(['common', 'pmr', 'autogenic', 'safeplace'] as const).map((g) => (
                  <optgroup key={g} label={GROUP_NAME[g]}>
                    {BLOCK_LIST.filter((b) => b.group === g).map((b) => (
                      <option key={b.key} value={b.key}>{b.title} ({STAGE_INFO[b.stage].label})</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <Button
                variant="secondary"
                disabled={!adding}
                onClick={() => {
                  // Add before the closing blocks, so it lands where it is most likely wanted.
                  const blocks = [...plan.blocks]
                  const def = BLOCKS[adding]
                  let at = blocks.length
                  if (def.stage !== 'return') {
                    const firstReturn = blocks.findIndex((x) => BLOCKS[x.key]?.stage === 'return')
                    if (firstReturn >= 0) at = firstReturn
                  }
                  blocks.splice(at, 0, { key: adding, pauseAfterS: def.pauseAfterS })
                  change({ ...plan, blocks })
                  setAdding('')
                }}
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rs-card p-6">
            <div className="text-xs font-bold text-muted">Length</div>
            <div className="mt-1 font-display text-[44px] leading-none">{mmss(total)}</div>
            <div className="mt-4">
              <StageMap durations={stageSeconds(plan, lang, recs.map)} current="alert" progress={0} showWaves={false} />
            </div>
          </div>
          <div className="rs-card p-6 text-sm">
            <div className="mb-2 text-xs font-bold text-muted">Recordings · {LANG_NAME[lang]}</div>
            {missing.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2 font-semibold text-ok"><Check className="h-4 w-4" /> Every block is recorded. Ready for home audio.</p>
            ) : (
              <>
                <p className="mb-2">
                  {missing.length} of {plan.blocks.length} blocks not recorded yet. In session you can speak those live; home audio needs them all.
                </p>
                <ul className="space-y-1 text-muted">
                  {missing.slice(0, 8).map((m, i) => (
                    <li key={`${m.key}-${i}`}>• {m.title}</li>
                  ))}
                  {missing.length > 8 && <li>… and {missing.length - 8} more</li>}
                </ul>
              </>
            )}
            {!client && plan.blocks.some((b) => BLOCKS[b.key]?.kind === 'personal') && (
              <p className="mt-3 text-muted">Choose a client to record the personal parts (their name and safe place).</p>
            )}
          </div>
        </aside>
      </div>

      {recording && (
        <BlockRecorder
          block={BLOCKS[recording]}
          lang={lang}
          client={client}
          existing={recs.map.get(recKey(recording, lang))}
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

function IconBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} disabled={disabled} className="rounded-full p-1.5 text-muted transition hover:bg-sand hover:text-ink disabled:opacity-30">
      {children}
    </button>
  )
}

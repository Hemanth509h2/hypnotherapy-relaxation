import { ArrowDown, ArrowLeft, ArrowUp, Check, GripVertical, Headphones, Mic, PenLine, Play, Plus, RotateCcw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { BlockRecorder } from '../components/BlockRecorder'
import { SimpleJourneyPage } from './SimpleJourneyPage'
import { ClientPicker } from '../components/ClientPicker'
import { StageMap } from '../components/StageMap'
import { Button, ErrorNote, PageHeader, Pill, Spinner } from '../components/ui'
import { BLOCK_LIST, BLOCKS, GROUP_NAME, PROTOCOL_BY_KEY, PROTOCOLS, fillScript } from '../data/protocols'
import { api } from '../lib/api'
import { firstName, mmss } from '../lib/format'
import { blockDef, blockSeconds, missingRecordings, newCustomKey, planFromProtocol, planSeconds, stageSeconds } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME, STAGE_INFO, STAGES, type Lang, type Stage } from '../lib/stages'
import type { Client, CustomStep, Journey, JourneyPlan, PlanBlock } from '../lib/types'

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
  const [editing, setEditing] = useState<{ at: number; draft: CustomStep } | null>(null)
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null)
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
    setOpen(null)
    setEditing(null)
  }
  /** Move block `from` so it lands at position `to`. */
  const moveTo = (from: number, to: number) => {
    if (from === to) return
    const b = [...plan.blocks]
    const [x] = b.splice(from, 1)
    b.splice(to, 0, x)
    change({ ...plan, blocks: b })
    setOpen(null)
    setEditing(null)
  }
  /** Where a new block of this stage most likely belongs: before the closing blocks. */
  const insertAt = (stage: Stage) => {
    if (stage === 'return') return plan.blocks.length
    const firstReturn = plan.blocks.findIndex((x) => blockDef(x)?.stage === 'return')
    return firstReturn >= 0 ? firstReturn : plan.blocks.length
  }
  const startEdit = (i: number) => {
    const b = plan.blocks[i]
    const def = blockDef(b)!
    setOpen(i)
    setEditing({
      at: i,
      draft: b.custom ?? { title: def.title, stage: def.stage, text: def.script[lang], video: def.video, from: b.key },
    })
  }
  const saveEdit = () => {
    if (!editing) return
    const d = { ...editing.draft, title: editing.draft.title.trim(), text: editing.draft.text.trim() }
    const blocks = plan.blocks.map((b, k): PlanBlock =>
      // A library step that is reworded becomes this journey's own step, with its own recording.
      k === editing.at ? { key: b.custom ? b.key : newCustomKey(), pauseAfterS: b.pauseAfterS, custom: d } : b,
    )
    change({ ...plan, blocks })
    setEditing(null)
  }
  const writeNew = () => {
    const stage: Stage = 'deep'
    const at = insertAt(stage)
    const draft: CustomStep = { title: '', stage, text: '' }
    const blocks = [...plan.blocks]
    blocks.splice(at, 0, { key: newCustomKey(), pauseAfterS: 6, custom: draft })
    change({ ...plan, blocks })
    setOpen(at)
    setEditing({ at, draft })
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
      else if (!id) nav(`/journeys/${r.id}/edit${params.get('advanced') ? '?advanced=1' : ''}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner />
  // Each library protocol is one simple page that builds and starts the session; ?advanced=1 opens the full editor.
  if (PROTOCOL_BY_KEY[protocolKey] && !params.get('advanced'))
    return <SimpleJourneyPage key={id ?? 'new'} protocolKey={protocolKey} id={id} initial={{ title, clientId, lang, plan }} />

  return (
    <>
      <Link to="/journeys" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Guided Journeys
      </Link>
      <PageHeader
        eyebrow={protocol?.title ?? 'Journey'}
        title={id ? 'Edit journey' : 'Build a journey'}
        sub="Drag steps to change the order, reword any step, write your own, or add one from the library. The length updates as you record."
        actions={
          <>
            <Button variant="secondary" busy={busy} onClick={() => save()} disabled={!dirty && !!id}>
              {dirty || !id ? 'Save' : <><Check className="h-4 w-4" /> Saved</>}
            </Button>
            <Button variant="secondary" onClick={() => save('home')} disabled={!clientId} title={clientId ? '' : 'Choose a client first'}>
              <Headphones className="h-4 w-4" /> Home audio
            </Button>
            <Button onClick={() => save('run')} disabled={!clientId} title={clientId ? '' : 'Choose a client first'}>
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
          </div>

          <div className="flex items-baseline justify-between px-1 pt-4">
            <h2 className="rs-h2">The journey, block by block</h2>
            <span className="text-sm font-semibold text-muted">{plan.blocks.length} blocks</span>
          </div>
          <div className="rs-card relative px-2 py-2">
            {plan.blocks.length > 1 && <span className="absolute bottom-8 left-[35px] top-8 w-px bg-line" aria-hidden="true" />}
            {plan.blocks.map((b, i) => {
              const def = blockDef(b)
              if (!def) return null
              const rec = recs.map.get(recKey(b.key, lang))
              const personal = def.kind === 'personal'
              const isEditing = editing?.at === i
              return (
                <div
                  key={`${b.key}-${i}`}
                  onDragOver={(e) => {
                    if (!drag) return
                    e.preventDefault()
                    if (drag.over !== i) setDrag({ ...drag, over: i })
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (drag) moveTo(drag.from, i)
                    setDrag(null)
                  }}
                  className={`relative rounded-2xl px-3 py-2.5 transition ${open === i ? 'bg-paper' : 'hover:bg-paper/60'} ${
                    drag?.from === i ? 'opacity-40' : ''
                  } ${drag && drag.over === i && drag.from !== i ? (drag.from < i ? 'shadow-[inset_0_-3px_0_var(--color-brand)]' : 'shadow-[inset_0_3px_0_var(--color-brand)]') : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', String(i))
                        setDrag({ from: i, over: i })
                      }}
                      onDragEnd={() => setDrag(null)}
                      title="Drag to move"
                      aria-hidden="true"
                      className="-ml-1 hidden cursor-grab text-faint hover:text-ink active:cursor-grabbing sm:block"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <span
                      className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ring-4 ring-surface"
                      style={{ background: STAGE_INFO[def.stage].color }}
                      title={STAGE_INFO[def.stage].label}
                    >
                      {i + 1}
                    </span>
                    <button className="min-w-0 flex-1 text-left" onClick={() => { setOpen(open === i ? null : i); setEditing(null) }}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{def.title}</span>
                        {personal && <Pill color="var(--color-return)">personal</Pill>}
                        {b.custom && <Pill color="var(--color-brand)">{b.custom.from ? 'reworded' : 'your step'}</Pill>}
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
                      <IconBtn label="Remove" onClick={() => { change({ ...plan, blocks: plan.blocks.filter((_, k) => k !== i) }); setOpen(null); setEditing(null) }}><X className="h-4 w-4" /></IconBtn>
                    </div>
                  </div>
                  {open === i && isEditing && editing && (
                    <StepEditor
                      draft={editing.draft}
                      lang={lang}
                      recorded={!!rec && !!b.custom}
                      onChange={(draft) => setEditing({ ...editing, draft })}
                      onSave={saveEdit}
                      onCancel={() => {
                        // A new step left empty is taken out again.
                        if (b.custom && !b.custom.text) change({ ...plan, blocks: plan.blocks.filter((_, k) => k !== i) })
                        setEditing(null)
                      }}
                    />
                  )}
                  {open === i && !isEditing && (
                    <div className="mb-1 ml-11 mt-3 space-y-4 rounded-2xl border border-line bg-surface p-5 text-sm">
                      {def.caution && <p className="text-danger">{def.caution}</p>}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => startEdit(i)}>
                          <PenLine className="h-3.5 w-3.5" /> Edit the words
                        </Button>
                        {b.custom?.from && BLOCKS[b.custom.from] && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => change({ ...plan, blocks: plan.blocks.map((x, k) => (k === i ? { key: b.custom!.from!, pauseAfterS: x.pauseAfterS } : x)) })}
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Back to the library words
                          </Button>
                        )}
                      </div>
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
                  blocks.splice(insertAt(def.stage), 0, { key: adding, pauseAfterS: def.pauseAfterS })
                  change({ ...plan, blocks })
                  setAdding('')
                }}
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
              <span className="px-1 text-xs font-semibold text-faint">or</span>
              <Button variant="secondary" onClick={writeNew}>
                <PenLine className="h-4 w-4" /> Write your own step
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
            {!client && plan.blocks.some((b) => blockDef(b)?.kind === 'personal') && (
              <p className="mt-3 text-muted">Choose a client to record the personal parts (their name and safe place).</p>
            )}
          </div>
        </aside>
      </div>

      {recording && (
        <BlockRecorder
          block={blockDef(plan.blocks.find((x) => x.key === recording))!}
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

/** Write or reword one step: its name, its stage and the words you will say. */
function StepEditor({
  draft,
  lang,
  recorded,
  onChange,
  onSave,
  onCancel,
}: {
  draft: CustomStep
  lang: Lang
  recorded: boolean
  onChange: (d: CustomStep) => void
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <div className="mb-1 ml-11 mt-3 space-y-4 rounded-2xl border border-line bg-surface p-5 text-sm">
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <div>
          <label className="rs-label" htmlFor="st-title">Name of the step</label>
          <input
            id="st-title"
            className="rs-field"
            placeholder="For example: Warm light in the hands"
            value={draft.title}
            onChange={(e) => onChange({ ...draft, title: e.target.value })}
            autoFocus
          />
        </div>
        <div>
          <label className="rs-label" htmlFor="st-stage">Stage</label>
          <select id="st-stage" className="rs-field" value={draft.stage} onChange={(e) => onChange({ ...draft, stage: e.target.value as Stage })}>
            {STAGES.map((st) => (
              <option key={st} value={st}>{STAGE_INFO[st].label}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="rs-label" htmlFor="st-text">What you will say ({LANG_NAME[lang]})</label>
        <textarea
          id="st-text"
          rows={5}
          className={`rs-field leading-relaxed ${lang === 'hi' ? 'hi' : ''}`}
          placeholder="Write it as you would say it. {name} and {safePlace} are filled in from the client's record."
          value={draft.text}
          onChange={(e) => onChange({ ...draft, text: e.target.value })}
        />
        <p className="mt-1.5 text-xs text-muted">
          In session it is read aloud by the computer until you record it in your own voice.
          {recorded && ' This step is already recorded: record it again if you change the words.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onSave} disabled={!draft.text.trim()}>
          <Check className="h-3.5 w-3.5" /> Save step
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

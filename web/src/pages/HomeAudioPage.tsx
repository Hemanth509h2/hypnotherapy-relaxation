/* Home practice: the journey mixed into one MP3, saved, and sent as a link the
   client opens on their phone. */
import { ArrowLeft, Check, Copy, Download, Mic, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { encodeMp3, renderJourney, type RenderBlock } from '../audio/render'
import { BlockRecorder } from '../components/BlockRecorder'
import { Button, ErrorNote, PageHeader, Spinner } from '../components/ui'
import { api, fetchAudio } from '../lib/api'
import { usePublicBase } from '../lib/auth'
import { bytes, firstName, mmss } from '../lib/format'
import { blockDef, missingRecordings, planSeconds } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME } from '../lib/stages'
import type { Client, Journey } from '../lib/types'

type Step = { kind: 'idle' } | { kind: 'working'; msg: string; pct?: number } | { kind: 'ready'; blob: Blob; url: string; durationS: number } | { kind: 'saved'; link: string }

export function HomeAudioPage() {
  const { id } = useParams()
  const [journey, setJourney] = useState<Journey | null>(null)
  const [client, setClient] = useState<Client | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const [title, setTitle] = useState('')
  const [recording, setRecording] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const publicBase = usePublicBase()
  const recs = useRecordings(journey?.client_id ?? null)

  useEffect(() => {
    api<{ journey: Journey }>(`/journeys/${id}`)
      .then(async ({ journey: j }) => {
        setJourney(j)
        setTitle(j.title)
        if (j.client_id) setClient((await api<{ client: Client }>(`/clients/${j.client_id}`)).client)
      })
      .catch((e) => setError((e as Error).message))
  }, [id])
  useEffect(() => () => void (step.kind === 'ready' && URL.revokeObjectURL(step.url)), [step])

  if (error && !journey) return <ErrorNote>{error}</ErrorNote>
  if (!journey || recs.loading) return <Spinner />
  const lang = journey.language
  const missing = missingRecordings(journey.plan, lang, recs.map)
  const uniqueMissing = [...new Map(missing.map((m) => [m.key, m])).values()]

  const make = async () => {
    setError(null)
    try {
      setStep({ kind: 'working', msg: 'Loading recordings…' })
      const blocks: RenderBlock[] = []
      const cache = new Map<string, ArrayBuffer>()
      for (const b of journey.plan.blocks) {
        const r = recs.map.get(recKey(b.key, lang))!
        if (!cache.has(r.id)) cache.set(r.id, await fetchAudio(`/api/recordings/${r.id}/audio`))
        blocks.push({ audio: cache.get(r.id)!, stage: blockDef(b)!.stage, pauseAfterS: b.pauseAfterS })
      }
      const buf = await renderJourney({ blocks, scene: 'none', leadInS: journey.plan.leadInS }, (msg) =>
        setStep({ kind: 'working', msg }),
      )
      const blob = await encodeMp3(buf, (p) => setStep({ kind: 'working', msg: 'Making the MP3…', pct: p }))
      setStep({ kind: 'ready', blob, url: URL.createObjectURL(blob), durationS: buf.duration })
    } catch (e) {
      setError(`The audio could not be made: ${(e as Error).message}`)
      setStep({ kind: 'idle' })
    }
  }

  const save = async () => {
    if (step.kind !== 'ready' || !client) return
    const ready = step
    setStep({ kind: 'working', msg: 'Uploading…' })
    try {
      const r = await api<{ track: { share_token: string } }>('/home-tracks', {
        blob: ready.blob,
        query: { clientId: client.id, journeyId: journey.id, title: title.trim() || journey.title, duration: ready.durationS.toFixed(1) },
      })
      URL.revokeObjectURL(ready.url)
      setStep({ kind: 'saved', link: `${publicBase}/listen/${r.track.share_token}` })
    } catch (e) {
      setError((e as Error).message)
      setStep(ready)
    }
  }

  const stage = uniqueMissing.length > 0 ? 1 : step.kind === 'saved' ? 3 : 2
  const STEPS = ['Record the missing parts', 'Make and listen', 'Send the link']

  return (
    <div className="mx-auto max-w-3xl">
      <Link to={`/journeys/${journey.id}/edit`} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {journey.title}
      </Link>
      <PageHeader
        eyebrow="Home practice"
        title="Home practice audio"
        sub={`${journey.title} · ${client ? `for ${client.name}` : 'no client'} · ${LANG_NAME[lang]}`}
      />
      <ol className="mb-6 grid grid-cols-3 gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1
          const state = n < stage ? 'done' : n === stage ? 'now' : 'next'
          return (
            <li
              key={label}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-[13px] font-bold ${state === 'now' ? 'bg-[var(--strong-bg)] text-[var(--strong-fg)]' : state === 'done' ? 'bg-ok-soft text-ok' : 'bg-sand text-muted'}`}
            >
              <span
                className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs ${state === 'now' ? 'bg-lime text-[#0b0b0b]' : state === 'done' ? 'bg-ok text-white' : 'bg-surface text-muted'}`}
              >
                {state === 'done' ? <Check className="h-3.5 w-3.5" /> : n}
              </span>
              <span className="min-w-0 leading-tight">{label}</span>
            </li>
          )
        })}
      </ol>
      {!client && (
        <ErrorNote>
          Home audio is made for one client. <Link className="underline" to={`/journeys/${journey.id}/edit`}>Choose a client for this journey</Link> first.
        </ErrorNote>
      )}
      <div className="rs-card space-y-6 p-6 sm:p-8">
        <p className="text-sm leading-relaxed text-muted">
          The whole journey, your voice with no background sound, is made into a single MP3. One ordinary file keeps playing when an iPhone screen locks, which live layered sound does not. About {mmss(planSeconds(journey.plan, lang, recs.map))}, roughly{' '}
          {bytes(planSeconds(journey.plan, lang, recs.map) * 8000)}.
        </p>

        {uniqueMissing.length > 0 ? (
          <div>
            <div className="rs-label">Record these first ({uniqueMissing.length})</div>
            <div className="rs-rows overflow-hidden rounded-2xl border border-line">
              {uniqueMissing.map((b) => (
                <div key={b.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="mr-auto">{b.title} {b.kind === 'personal' && <span className="text-xs text-faint">(personal)</span>}</span>
                  <Button size="sm" onClick={() => setRecording(b.key)} disabled={b.kind === 'personal' && !client}>
                    <Mic className="h-3.5 w-3.5" /> Record
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {step.kind === 'idle' && (
              <Button size="lg" className="w-full sm:w-auto" onClick={make} disabled={!client}>
                <Wand2 className="h-5 w-5" /> Make the audio file
              </Button>
            )}
            {step.kind === 'working' && (
              <div>
                <div className="mb-2 text-sm font-semibold">{step.msg}</div>
                <div className="h-2.5 overflow-hidden rounded-full bg-sand">
                  <div
                    className={`h-full bg-brand-2 ${step.pct === undefined ? 'w-1/3 animate-pulse' : 'transition-[width]'}`}
                    style={step.pct === undefined ? undefined : { width: `${Math.round(step.pct * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {step.kind === 'ready' && (
              <div className="space-y-4">
                <audio controls src={step.url} className="w-full" />
                <p className="text-sm text-muted">
                  {mmss(step.durationS)} · {bytes(step.blob.size)}. Listen through before sending.
                </p>
                <div>
                  <label className="rs-label" htmlFor="tt">Title the client sees</label>
                  <input id="tt" className="rs-field" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={save}>Save and get a link</Button>
                  <a
                    href={step.url}
                    download={`${(title || journey.title).replace(/[^\w\- ]+/g, '')}.mp3`}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-[var(--line-2)] bg-surface px-5 text-[13.5px] font-bold transition hover:-translate-y-0.5 hover:border-ink"
                  >
                    <Download className="h-4 w-4" /> Download MP3
                  </a>
                  <Button variant="ghost" onClick={make}>Make again</Button>
                </div>
              </div>
            )}
            {step.kind === 'saved' && (
              <div className="space-y-4">
                <p className="flex items-center gap-2 font-semibold text-ok">
                  <Check className="h-5 w-5" /> Saved. Send this link to {client ? firstName(client) : 'your client'}:
                </p>
                <div className="flex gap-2">
                  <input className="rs-field font-mono text-sm" readOnly value={step.link} onFocus={(e) => e.target.select()} />
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(step.link).catch(() => {})
                      setCopied(true)
                      setTimeout(() => setCopied(false), 1800)
                    }}
                  >
                    <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <a
                  className="inline-flex h-11 items-center rounded-full bg-[#25d366] px-5 text-[13.5px] font-bold text-white transition hover:-translate-y-0.5"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/?text=${encodeURIComponent(`Your relaxation practice: ${step.link}`)}`}
                >
                  Send on WhatsApp
                </a>
                <p className="text-sm text-muted">
                  The client rates their stress before and after each listen; you see it on their page. You can turn the link off there at any time.
                </p>
              </div>
            )}
          </>
        )}
        <ErrorNote>{error}</ErrorNote>
      </div>
      {recording && (
        <BlockRecorder
          block={blockDef(journey.plan.blocks.find((x) => x.key === recording))!}
          lang={lang}
          client={client}
          onClose={() => setRecording(null)}
          onSaved={() => {
            setRecording(null)
            recs.reload()
          }}
        />
      )}
    </div>
  )
}

/* A Guided Journey on one page (PMR, autogenic training, safe-place imagery):
   choose the client and language, see the steps, rate stress, open the client
   screen and start. Building the
   journey and getting ready to run it are the same screen, so there is nothing
   to save first: "Start" saves and goes straight into the live session. */
import { ArrowLeft, Check, FlaskConical, MonitorUp, PenLine, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ClientPicker } from '../components/ClientPicker'
import { ClientScreenLink } from '../components/ClientScreenLink'
import { StressRating } from '../components/StressRating'
import { VoiceLanguageSelect } from '../components/VoiceLanguageSelect'
import { AiVoiceSwitch } from '../components/AiVoiceSwitch'
import { Button, ErrorNote, PageHeader } from '../components/ui'
import { PROTOCOL_BY_KEY, fillScript } from '../data/protocols'
import { api } from '../lib/api'
import { firstName, mmss } from '../lib/format'
import { blockDef, planFromProtocol, planSeconds, withProtocolClips } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { openScreenWindow } from '../lib/screenChannel'
import type { Lang } from '../lib/stages'
import type { Client, Journey, JourneyPlan } from '../lib/types'
import { VOICE_LANGUAGES, voiceLanguageFor, type VoiceLanguage } from '../lib/voice/staadVoice'

/** What the run page needs to skip its own setup and begin at once. */
export interface JourneyStart {
  stressBefore: number | null
  readAloud: boolean
  stepLang: VoiceLanguage
}

export function SimpleJourneyPage({
  protocolKey,
  id,
  initial,
}: {
  protocolKey: string
  id?: string
  initial: { title: string; clientId: string | null; lang: Lang; plan: JourneyPlan }
}) {
  const nav = useNavigate()
  const protocol = PROTOCOL_BY_KEY[protocolKey]
  // Journeys saved before PMR was simplified point at steps that no longer exist: start them fresh.
  const [plan] = useState<JourneyPlan>(() =>
    initial.plan.blocks.length && initial.plan.blocks.every((b) => blockDef(b)) ? withProtocolClips(protocolKey, initial.plan) : planFromProtocol(protocolKey),
  )
  const [clientId, setClientId] = useState(initial.clientId)
  const [client, setClient] = useState<Client | null>(null)
  const [stepLang, setStepLang] = useState<VoiceLanguage>(voiceLanguageFor(initial.lang))
  // Speech is off until the therapist turns it on (here, or during the session).
  const [readAloud, setReadAloud] = useState(false)
  const [stress, setStress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recs = useRecordings(clientId)

  // Recordings and cue cards exist in English and Hindi; any other spoken language uses English cards.
  const lang: Lang = stepLang === 'hi-IN' ? 'hi' : 'en'

  useEffect(() => {
    if (!clientId) return setClient(null)
    api<{ client: Client }>(`/clients/${clientId}`)
      .then((r) => setClient(r.client))
      .catch(() => setClient(null))
  }, [clientId])

  const steps = plan.blocks.filter((b) => blockDef(b))
  const vars = { name: client ? firstName(client) : undefined, safePlace: client?.safe_place }
  // English and Hindi always work. Another language is offered when every one of this
  // protocol's own steps is written in it; the shared welcome, return and closing steps
  // are then read in the journey's language.
  const ownSteps = steps.map((b) => blockDef(b)!).filter((d) => d.group !== 'common')
  const languages = VOICE_LANGUAGES.filter(
    (l) => l.code === 'en-IN' || l.code === 'hi-IN' || (ownSteps.length > 0 && ownSteps.every((d) => d.spoken?.[l.code])),
  )
  const needsSafePlace = steps.some((b) => /\{safePlace\}/.test(blockDef(b)!.script.en))

  /** A try run: the journey as it stands, with or without a client. Nothing is saved:
      not the journey, not a session record. */
  const tryIt = () => {
    const now = new Date().toISOString()
    const title = initial.title.trim() || protocol.title
    const trial: Journey = { id: 'try', client_id: clientId, client_name: client?.name ?? null, title, protocol_key: protocolKey, language: lang, plan, created_at: now, updated_at: now }
    const go: JourneyStart = { stressBefore: stress, readAloud, stepLang }
    nav('/journeys/try/run', { state: { start: go, trial } })
  }

  const start = async () => {
    if (!clientId) return setError('Choose a client before starting the session.')
    setBusy(true)
    setError(null)
    try {
      const title = initial.title.trim() || `${protocol.title}${client ? ` for ${firstName(client)}` : ''}`
      const body = { title, protocolKey, clientId, language: lang, plan }
      const r = id ? await api<{ id: string }>(`/journeys/${id}`, { method: 'PUT', body }) : await api<{ id: string }>('/journeys', { body })
      const go: JourneyStart = { stressBefore: stress, readAloud, stepLang }
      nav(`/journeys/${r.id}/run`, { state: { start: go } })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/journeys" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Guided Journeys
      </Link>
      <PageHeader
        eyebrow="Guided Journey"
        title={protocol.title}
        sub={`${steps.length} steps · about ${mmss(planSeconds(plan, lang, recs.map))}. ${protocol.summary}`}
      />
      <ErrorNote>{error}</ErrorNote>

      <div className="rs-card space-y-8 p-6 sm:p-8">
        {/* 1. Who and in which language */}
        <section className="grid gap-5 sm:grid-cols-2">
          <div>
            <div className="rs-label">Client</div>
            <ClientPicker value={clientId} onChange={(cid) => setClientId(cid)} allowNone={false} />
          </div>
          <div>
            <label className="rs-label" htmlFor="pmr-lang">Language</label>
            <VoiceLanguageSelect id="pmr-lang" value={stepLang} onChange={setStepLang} options={languages} />
          </div>
          <div className="sm:col-span-2">
            <AiVoiceSwitch />
          </div>
          {needsSafePlace && !client?.safe_place && (
            <p className="text-sm text-muted sm:col-span-2">
              {client ? `Add ${firstName(client)}’s safe place to their record` : 'Choose a client with a safe place on their record'} so the journey can describe it.
            </p>
          )}
        </section>

        {/* 2. The steps */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="rs-h2">The steps</h2>
            <Link
              to={id ? `/journeys/${id}/edit?advanced=1` : `/journeys/new?protocol=${protocolKey}&advanced=1`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"
            >
              <PenLine className="h-3.5 w-3.5" /> Record or change steps
            </Link>
          </div>
          <ol className="space-y-2">
            {steps.map((b, i) => {
              const def = blockDef(b)!
              const recorded = !!recs.map.get(recKey(b.key, lang))
              return (
                <li key={`${b.key}-${i}`} className="flex gap-3 rounded-2xl bg-paper px-4 py-3">
                  <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-lime text-xs font-extrabold text-[#0b0b0b]">{i + 1}</span>
                  {def.video && <ClipPreview src={def.video} />}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold">{stepName(def.title)}</div>
                    <p className={`text-sm leading-relaxed text-muted ${lang === 'hi' ? 'hi' : ''}`}>
                      {def.cue[lang].map((c) => fillScript(c, vars)).join(' · ')}
                    </p>
                  </div>
                  {recorded && <Check className="mt-1 h-4 w-4 flex-none text-ok" aria-label="Recorded in your voice" />}
                </li>
              )
            })}
          </ol>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
            Speech: read the steps aloud (unless I’ve recorded them). Off by default; you can also turn it on during the session.
          </label>
        </section>

        {/* 3. Ready */}
        <section className="space-y-5">
          <div>
            <div className="rs-label">{client ? `${firstName(client)}’s` : 'The client’s'} stress right now, 0 to 10</div>
            <StressRating value={stress} onChange={setStress} lang={lang} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
              <MonitorUp className="h-4 w-4" /> Open client screen
            </Button>
            <ClientScreenLink compact />
          </div>
          <Button size="lg" className="w-full" busy={busy} onClick={start} disabled={!clientId}>
            <Play className="h-5 w-5" /> Start
          </Button>
          <Button size="lg" variant="secondary" className="w-full" onClick={tryIt}>
            <FlaskConical className="h-5 w-5" /> Try it
          </Button>
          <p className="text-center text-xs text-muted">
            {!clientId && <span className="font-semibold text-danger">Choose a client above to start the session. </span>}
            “Try it” runs the journey as a practice: no client needed, and nothing is saved.
          </p>
        </section>
      </div>
    </div>
  )
}

/** A small still of the step's clip; it plays while the pointer is over it. */
function ClipPreview({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  // Its own address (?preview) and released on leaving: a preview still downloading would
  // make the session's video of the same clip wait for it.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.src = `${src}?preview#t=1`
    return () => {
      v.removeAttribute('src')
      v.load()
    }
  }, [src])
  return (
    <video
      ref={ref}
      className="h-[54px] w-24 flex-none rounded-lg bg-night object-cover"
      preload="metadata"
      muted
      loop
      playsInline
      title="Shown on the client screen during this step"
      onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
      onMouseLeave={(e) => e.currentTarget.pause()}
    />
  )
}

/** A step's name without its protocol prefix ("Safe place: the senses" -> "The senses"). */
function stepName(title: string) {
  const t = title.replace(/^(PMR \d+ · |Autogenic: |Safe place: )/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

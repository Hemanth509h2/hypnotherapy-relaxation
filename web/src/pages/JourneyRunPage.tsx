/* Module 2 in session: plays the journey (your recorded voice, with no
   background sound), block by block. Cue cards by default; the full-script teleprompter is
   optional. A block that is not recorded yet is spoken live: its card shows,
   and you press "Done" to carry on. */
import { FileText, Film, LifeBuoy, Mic, MonitorUp, Pause, Play, SkipBack, SkipForward, Square, StickyNote, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import type { JourneyStart } from './SimpleJourneyPage'
import { PROTOCOL_BY_KEY } from '../data/protocols'
import { Ambient, sceneLevels } from '../audio/ambient'
import { liveContext, playBuffer, recordedVoiceTrack } from '../audio/live'
import { AfterSession } from '../components/AfterSession'
import { ClientCameraPanel, useConsoleCamera } from '../components/ClientCamera'
import { HoldToDip } from '../components/HoldToDip'
import { useConsoleVoice, VoicePanel } from '../components/VoiceLink'
import { StageMap } from '../components/StageMap'
import { StressRating } from '../components/StressRating'
import { ClientScreenLink } from '../components/ClientScreenLink'
import { Button, ErrorNote, PageHeader, Pill, Spinner } from '../components/ui'
import { GROUNDING_SCRIPT, fillScript, type BlockDef } from '../data/protocols'
import { api, fetchAudio } from '../lib/api'
import { backdropLabel, loadBackdrop, type Backdrop } from '../lib/backdrop'
import { firstName, mmss } from '../lib/format'
import { blockDef, planSeconds, stageSeconds } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { openScreenWindow, screenSender, type ScreenState, type SpokenLine } from '../lib/screenChannel'
import { VoiceLanguageSelect } from '../components/VoiceLanguageSelect'
import { SpeechToggle, TrialBadge, TryButton } from '../components/SpeechToggle'
import { AiVoiceSwitch } from '../components/AiVoiceSwitch'
import { useZonos3 } from '../lib/voice/zonos3'
import { TrialEnded } from '../components/TrialEnded'
import { randomId } from '../lib/camera'
import { StepClip } from '../components/StepClip'
import { preloadClips } from '../lib/clipCache'
import { confirmStop, useKeepSessionAlive, useSessionStop } from '../lib/keepAlive'
import { pickSpeakable, staadCancel, staadSpeak, usesAiVoice, VOICE_LANGUAGES, voiceLanguageFor, type VoiceLanguage } from '../lib/voice/staadVoice'
import { SessionLog } from '../lib/sessionLog'
import { BREATH_FOR_STAGE, STAGE_INFO, STAGES, type Lang, type Stage } from '../lib/stages'
import type { Client, Journey, PlanBlock } from '../lib/types'

export function JourneyRunPage() {
  const { id } = useParams()
  const [journey, setJourney] = useState<Journey | null>(null)
  const [client, setClient] = useState<Client | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Started from the one-page PMR screen: its choices come along and setup is skipped.
  const location = useLocation()
  const nav = useNavigate()
  const [go] = useState(() => (location.state as { start?: JourneyStart } | null)?.start ?? null)
  // A try run brings its journey along (it is never saved) and saves nothing.
  const [trialJourney] = useState(() => (location.state as { trial?: Journey } | null)?.trial ?? null)
  // A session always has a client; a journey saved without one waits on the setup screen.
  const [phase, setPhase] = useState<'setup' | 'live' | 'after'>(go ? 'live' : 'setup')
  const [stressBefore, setStressBefore] = useState<number | null>(go?.stressBefore ?? null)
  // Speech is off until the therapist turns it on.
  const [readAloud, setReadAloud] = useState(go?.readAloud ?? false)
  const [stepLang, setStepLang] = useState<VoiceLanguage>(go?.stepLang ?? 'en-IN')
  // Forget the start request, so reloading the page does not start the session again.
  useEffect(() => {
    if (go) nav(location.pathname, { replace: true, state: null })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [result, setResult] = useState<{ log: SessionLog; summary: Record<string, unknown> } | null>(null)
  useKeepSessionAlive(phase !== 'setup', phase === 'live', 'A Guided Journey session')
  const recs = useRecordings(journey?.client_id ?? null)
  const backdrop = useMemo(loadBackdrop, [])

  useEffect(() => {
    if (trialJourney) {
      setJourney(trialJourney)
      if (trialJourney.client_id) api<{ client: Client }>(`/clients/${trialJourney.client_id}`).then((r) => setClient(r.client)).catch(() => {})
      return
    }
    // A try run's page reloaded: its journey was never saved, so go back to the journeys.
    if (id === 'try') return void nav('/journeys', { replace: true })
    api<{ journey: Journey }>(`/journeys/${id}`)
      .then(async ({ journey: j }) => {
        setJourney(j)
        if (j.client_id) setClient((await api<{ client: Client }>(`/clients/${j.client_id}`)).client)
      })
      .catch((e) => setError((e as Error).message))
  }, [id])

  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!journey || recs.loading) return <Spinner />
  const lang = journey.language

  if (phase === 'live')
    return (
      <LivePlayer
        journey={journey}
        client={client}
        recs={recs.map}
        stressBefore={stressBefore}
        // Guided Journeys have no background sound: only the voice. The video plays silent.
        backdrop={backdrop.kind === 'file' ? { ...backdrop, sound: false } : backdrop}
        readAloud={readAloud}
        stepLang={stepLang}
        trial={!!trialJourney}
        onEnd={(log, summary) => {
          setResult({ log, summary })
          setPhase('after')
        }}
      />
    )
  if (phase === 'after' && trialJourney)
    return <TrialEnded title={journey.title} onAgain={() => nav(-1)} backTo="/journeys" backLabel="Guided Journeys" />
  if (phase === 'after' && result) {
    const m = result.summary
    return (
      <AfterSession
        log={result.log}
        summary={m}
        stressBefore={stressBefore}
        lang={lang}
        clientId={journey.client_id}
        title={journey.title}
        lines={[
          `${mmss(Number(m.durationS))}; ${m.blocksPlayed} blocks played from recordings, ${m.blocksLive} spoken live, ${m.skipped} skipped.`,
          `${m.groundings} grounding, ${m.dips} times speaking over the sound.`,
        ]}
      />
    )
  }

  // Library protocols get ready on their own one-page screen.
  if (PROTOCOL_BY_KEY[journey.protocol_key]) return <Navigate to={`/journeys/${journey.id}/edit`} replace />

  const recorded = journey.plan.blocks.filter((b) => recs.map.get(recKey(b.key, lang))).length
  const withVideo = journey.plan.blocks.filter((b) => blockDef(b)?.video).length
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Ready to begin"
        title={journey.title}
        sub={`${client ? client.name : 'No client'} · about ${mmss(planSeconds(journey.plan, lang, recs.map))} · ${journey.plan.blocks.length} steps`}
      />
      <div className="rs-card space-y-6 p-6 sm:p-8">
        <div>
          <div className="rs-label">Before you start: {client ? `${firstName(client)}’s` : 'the client’s'} stress right now, 0 to 10</div>
          <StressRating value={stressBefore} onChange={setStressBefore} lang={lang} />
        </div>
        <div className="rs-well p-4 text-sm leading-relaxed">
          {recorded === journey.plan.blocks.length ? (
            <p>Every block is recorded: the journey plays on its own. You can watch the client, hold the speak button to add a word, or ground at any time.</p>
          ) : (
            <p>
              {recorded} of {journey.plan.blocks.length} blocks play from your recordings. For the other {journey.plan.blocks.length - recorded}, the cue card appears and you speak live, then press “Done”.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Client screen: {backdropLabel(backdrop)}</span>
          <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
            <MonitorUp className="h-4 w-4" /> Open client screen
          </Button>
          <ClientScreenLink compact />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
          <span>
            Read the steps you haven’t recorded aloud (text-to-speech)
            <span className="block text-xs text-muted">
              Spoken once when the step starts, on the console and on the client’s own device.
              {withVideo > 0 && ` ${withVideo} steps also show their own silent video clip on a loop.`}
            </span>
          </span>
        </label>
        {readAloud && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="rs-label !mb-0" htmlFor="sl">Read the steps in</label>
            <div className="min-w-0 flex-1">
              <VoiceLanguageSelect id="sl" className="rs-field !w-auto" value={stepLang} onChange={setStepLang} />
            </div>
          </div>
        )}
        <Button size="lg" className="w-full" onClick={() => setPhase('live')} disabled={!client}>
          <Play className="h-5 w-5" /> Start the journey
        </Button>
        {!client && (
          <p className="text-center text-sm font-semibold text-danger">
            This journey has no client. <a className="underline" href={`/journeys/${journey.id}/edit?advanced=1`}>Choose a client</a> to start it.
          </p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ live */

type Status = 'loading' | 'voice' | 'quiet' | 'live' | 'grounding' | 'done'

function LivePlayer({
  journey,
  client,
  recs,
  stressBefore,
  backdrop,
  readAloud: initialReadAloud,
  stepLang: initialStepLang,
  trial,
  onEnd,
}: {
  journey: Journey
  client: Client | null
  recs: Map<string, import('../lib/types').Recording>
  stressBefore: number | null
  backdrop: Backdrop
  readAloud: boolean
  stepLang: VoiceLanguage
  trial: boolean
  onEnd: (log: SessionLog, summary: Record<string, unknown>) => void
}) {
  useZonos3() // re-render when the AI voices come on, so the step box updates
  // Speech (reading the steps aloud) can be switched on and off during the session.
  const [speech, setSpeechState] = useState(initialReadAloud)
  const speechRef = useRef(initialReadAloud)
  const lang = journey.language
  const blocks = useMemo(() => journey.plan.blocks.filter((b) => blockDef(b)), [journey])
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [paused, setPaused] = useState(false)
  const [prompter, setPrompter] = useState(false)
  const [breathOn, setBreathOn] = useState(false)
  const [loadMsg, setLoadMsg] = useState('Loading your recordings…')
  const [quietLeft, setQuietLeft] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [screenOpen, setScreenOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stepLang, setStepLangState] = useState<VoiceLanguage>(initialStepLang)
  const stepLangRef = useRef(initialStepLang)
  const setStepLang = (l: VoiceLanguage) => {
    stepLangRef.current = l
    setStepLangState(l)
  }

  const ctxRef = useRef<AudioContext | null>(null)
  const ambient = useRef<Ambient | null>(null)
  const buffers = useRef(new Map<string, AudioBuffer>())
  const log = useRef(new SessionLog(trial))
  const sender = useRef<ReturnType<typeof screenSender> | null>(null)
  const gen = useRef(0) // bumps on every jump, so an older run of the sequence stops
  const stopVoice = useRef<() => void>(() => {})
  const liveDone = useRef<() => void>(() => {})
  const skipQuiet = useRef<() => void>(() => {})
  const live = useRef({ stage: 'alert' as Stage, dip: false, dipStart: 0, breathOn: false, grounding: false, voice: false, epoch: Date.now(), videoEpoch: Date.now(), pausedAt: null as number | null, camera: null as { want: boolean; room: string } | null, speak: null as ScreenState['speak'], clip: null as string | null, clipEpoch: Date.now(), preload: firstClips(blocks) })
  // Fetch the opening steps' clips during the quiet lead-in (the client's screen does too).
  useEffect(() => preloadClips(live.current.preload), [])
  const counts = useRef({ played: 0, live: 0, skipped: 0, ground: 0, dip: 0 })
  const timeIn = useRef<Record<Stage, number>>({ alert: 0, relaxed: 0, deep: 0, return: 0 })
  const ended = useRef(false)

  // The client's camera, to this console only (one way).
  const camera = useConsoleCamera((m) => sender.current?.rtc(m))
  const askCamera = (on: boolean) => {
    live.current.camera = { want: on, room: camera.room }
    camera.ask(on)
    log.current.log('camera', { on })
    push()
  }
  // The recorded blocks and the therapist's live mic, to the client's own device.
  const voice = useConsoleVoice((m) => sender.current?.voice(m), true)
  const screenVoice = voice.screenVoice
  const setMic = (on: boolean) => {
    voice.setMic(on)
    log.current.log('mic', { on })
  }
  const setHear = (on: boolean) => {
    voice.setHear(on)
    log.current.log('hear client', { on })
    push()
  }

  const vars = { name: client ? firstName(client) : undefined, safePlace: client?.safe_place }
  const cur: BlockDef | undefined = blockDef(blocks[idx])
  const next: BlockDef | undefined = blockDef(blocks[idx + 1])

  const screenState = useCallback((): ScreenState => {
    const l = live.current
    const d = l.grounding ? 0 : STAGE_INFO[l.stage].depth
    return {
      scene: journey.plan.scene,
      // A step with its own clip shows it on a loop, silent; otherwise the chosen backdrop.
      backdrop: l.clip && !l.grounding ? { kind: 'file', url: l.clip, sound: false, label: 'Step video', fit: 'contain' } : backdrop,
      videoVolume: l.grounding ? 0.5 : 0.75 * (1 - 0.45 * d) * (l.dip ? 0.18 : 1),
      depth: d,
      stage: l.stage,
      lang,
      breathOn: l.breathOn,
      breath: BREATH_FOR_STAGE[l.stage],
      breathEpoch: l.epoch,
      videoEpoch: l.clip && !l.grounding ? l.clipEpoch : l.videoEpoch,
      sound: ambient.current ? { levels: ambient.current.getLevels(), duck: l.pausedAt ? 0 : l.grounding ? 1 : l.dip ? 0.15 : l.voice ? 0.45 : 1 } : null,
      pausedAt: l.pausedAt,
      camera: l.camera,
      voice: screenVoice(),
      speak: l.speak,
      preload: l.preload,
      grounding: l.grounding,
      running: !l.pausedAt,
      ended: false,
    }
  }, [backdrop, journey.plan.scene, lang, screenVoice])
  const push = useCallback(() => sender.current?.send(screenState()), [screenState])

  /** Say a step on the client's screen and the console. Each device says the first
      version (chosen language, then the journey's, then English) it has a voice for. */
  const sayLines = (lines: SpokenLine[], interrupt = false) => {
    if (!lines.length) return
    const [first, ...alt] = lines
    const here = pickSpeakable(lines)
    // Made by the AI voice here: its sound also goes to the client's device over the voice link.
    const viaVoice = usesAiVoice(here.lang as VoiceLanguage)
    live.current.speak = { id: randomId(), text: first.text, lang: first.lang, interrupt, alt, viaVoice }
    staadSpeak({ text: here.text, language: here.lang as VoiceLanguage, type: 'instruction' })
    push()
  }

  /** The therapist typed a line: speak it on the client's screen and the console. */
  const speakToClient = (text: string, vlang: VoiceLanguage, interrupt = false) => {
    const t = text.trim()
    if (t) sayLines([{ text: t, lang: vlang }], interrupt)
  }

  /** Read the current step aloud now, in the chosen language. */
  const readNow = () => {
    if (!cur) return
    staadCancel()
    sayLines(spokenLines(cur, stepLangRef.current, lang, vars), true)
  }

  /** Hear the current step read aloud once, on this computer only (never the client's
      screen), whether Speech is on or off: to check how it sounds before using it. */
  const tryStep = () => {
    if (!cur) return
    const here = pickSpeakable(spokenLines(cur, stepLangRef.current, lang, vars))
    staadCancel()
    staadSpeak({ text: here.text, language: here.lang as VoiceLanguage, type: 'instruction', localOnly: true })
    log.current.log('try', { key: blocks[idx]?.key })
  }

  /** Turn speech on or off. On reads the current step (if it is not recorded);
      off stops whatever is being said, here and on the client's screen. */
  const setSpeech = (on: boolean) => {
    setSpeechState(on)
    speechRef.current = on
    log.current.log('speech', { on })
    if (on) {
      if (status === 'live' && !paused) readNow()
    } else {
      staadCancel()
      live.current.speak = null
      push()
    }
  }

  const finish = useCallback(
    (reason: string) => {
      if (ended.current) return
      ended.current = true
      gen.current++
      stopVoice.current()
      // Nothing more goes to the client: no reading aloud, mic, camera or face.
      staadCancel()
      live.current.speak = null
      voice.voice.close()
      camera.cam.close()
      log.current.log('end', { reason })
      ambient.current?.stop(2.5)
      sender.current?.send({ ...screenState(), ended: true })
      onEnd(log.current, {
        durationS: Math.round(log.current.now() / 1000),
        timeInStageS: Object.fromEntries(STAGES.map((k) => [k, Math.round(timeIn.current[k])])),
        blocksPlayed: counts.current.played,
        blocksLive: counts.current.live,
        skipped: counts.current.skipped,
        groundings: counts.current.ground,
        dips: counts.current.dip,
        backdrop: backdropLabel(backdrop),
        endedBy: reason,
      })
    },
    [backdrop, onEnd, screenState, voice.voice, camera.cam],
  )
  useSessionStop(() => finish('stopped'))

  /** Plays the journey from block `from` to the end. */
  const runFrom = useCallback(
    async (from: number) => {
      const my = ++gen.current
      const ctx = ctxRef.current!
      const alive = () => gen.current === my && !ended.current
      for (let i = from; i < blocks.length; i++) {
        if (!alive()) return
        const b = blocks[i]
        const def = blockDef(b)!
        setIdx(i)
        staadCancel()
        live.current.speak = null // the client stops reading the previous step at once
        live.current.stage = def.stage
        live.current.epoch = Date.now()
        live.current.clip = def.video ?? null
        live.current.clipEpoch = Date.now()
        // The next two steps' clips, fetched ahead here and on the client's screen.
        live.current.preload = blocks
          .slice(i + 1, i + 3)
          .map((x) => blockDef(x)?.video)
          .filter((v): v is string => !!v)
        preloadClips(live.current.preload)
        ambient.current?.setDepth(STAGE_INFO[def.stage].depth, undefined, 4)
        push()
        const buf = buffers.current.get(b.key)
        if (buf) {
          setStatus('voice')
          log.current.log('block', { key: b.key, title: def.title, recorded: true })
          ambient.current?.duck(0.45, undefined, 0.25)
          live.current.voice = true
          push()
          const p = playBuffer(ctx, buf)
          stopVoice.current = p.stop
          await p.done
          live.current.voice = false
          if (!alive()) return
          counts.current.played++
          ambient.current?.duck(live.current.dip ? 0.15 : 1, undefined, 0.8)
          push()
        } else {
          setStatus('live')
          log.current.log('live', { key: b.key, title: def.title })
          if (speechRef.current) {
            // Read the step once; the clip keeps looping until you move on.
            sayLines(spokenLines(def, stepLangRef.current, lang, { name: client ? firstName(client) : undefined, safePlace: client?.safe_place }), true)
          }
          await new Promise<void>((r) => (liveDone.current = r))
          if (!alive()) return
          counts.current.live++
        }
        // the quiet after the block, measured on the audio clock so Pause holds it
        if (b.pauseAfterS > 0) {
          setStatus('quiet')
          const start = ctx.currentTime
          let skip = false
          skipQuiet.current = () => (skip = true)
          while (alive() && !skip && ctx.currentTime - start < b.pauseAfterS) {
            setQuietLeft(b.pauseAfterS - (ctx.currentTime - start))
            await new Promise((r) => setTimeout(r, 200))
          }
          if (!alive()) return
        }
      }
      if (alive()) finish('journey complete')
    },
    [blocks, finish, push, lang, client],
  )

  // Load and decode every recording up front, so there are no gaps between blocks.
  useEffect(() => {
    const ctx = liveContext()
    ctxRef.current = ctx
    recordedVoiceTrack() // ready before the first block, so the client hears every block
    let cancelled = false
    ;(async () => {
      const toLoad = blocks.filter((b) => recs.get(recKey(b.key, lang)))
      let n = 0
      for (const b of toLoad) {
        if (buffers.current.has(b.key)) continue
        const r = recs.get(recKey(b.key, lang))!
        try {
          buffers.current.set(b.key, await ctx.decodeAudioData(await fetchAudio(`/api/recordings/${r.id}/audio`)))
        } catch {
          setError(`“${blockDef(b)!.title}” could not be loaded; you will speak it live.`)
        }
        n++
        if (!cancelled) setLoadMsg(`Loading your recordings… ${n} of ${toLoad.length}`)
      }
      if (cancelled) return
      ambient.current = new Ambient(ctx, ctx.destination, sceneLevels('none')) // no background sound in journeys
      sender.current = screenSender(
        screenState,
        setScreenOpen,
        undefined,
        (m) => void camera.cam.handle(m),
        (m) => void voice.voice.handle(m),
      )
      if (!log.current.id) {
        try {
          await log.current.start({ module: 'journey', clientId: journey.client_id, journeyId: journey.id, stressBefore })
        } catch (e) {
          setError(`The session log could not be started: ${(e as Error).message}. The journey still plays.`)
        }
        if (cancelled) return
        log.current.log('start', { blocks: blocks.length })
      }
      // a few quiet seconds before the voice starts
      setStatus('quiet')
      const t0 = ctx.currentTime
      while (!cancelled && ctx.currentTime - t0 < journey.plan.leadInS) {
        setQuietLeft(journey.plan.leadInS - (ctx.currentTime - t0))
        await new Promise((r) => setTimeout(r, 200))
      }
      if (!cancelled) void runFrom(0)
    })()
    return () => {
      cancelled = true
      gen.current++
      stopVoice.current()
      staadCancel()
      ambient.current?.stop()
      sender.current?.close()
      log.current.stopAutosave()
      void log.current.save()
      if (ctx.state === 'suspended') void ctx.resume()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // clock for the header, time per stage, and the client screen
  useEffect(() => {
    const id = setInterval(() => {
      if (status === 'loading' || paused) return
      setElapsed(log.current.now() / 1000)
      timeIn.current[live.current.stage] += 0.5
      push()
    }, 500)
    return () => clearInterval(id)
  }, [status, paused, push])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const jump = (to: number) => {
    if (to < 0 || to >= blocks.length) return
    stopVoice.current()
    staadCancel()
    liveDone.current = () => {}
    if (to > idx) {
      counts.current.skipped++
      log.current.log('skip', { from: blocks[idx].key, to: blocks[to].key, title: blockDef(blocks[to])!.title })
    }
    if (paused) togglePause()
    void runFrom(to)
  }
  const togglePause = () => {
    const ctx = ctxRef.current!
    const l = live.current
    if (paused) {
      void ctx.resume()
      // Reading aloud stopped at the pause: read the step again from its start.
      const b = blocks[idx]
      if (speechRef.current && b && !buffers.current.get(b.key) && status === 'live') readNow()
      // Shift the shared timelines by the pause, so every screen carries on where it stopped.
      const gap = Date.now() - (l.pausedAt ?? Date.now())
      l.videoEpoch += gap
      l.clipEpoch += gap
      l.epoch += gap
      l.pausedAt = null
      log.current.log('resume')
    } else {
      void ctx.suspend()
      // Stop reading aloud here and on the client's device.
      staadCancel()
      l.speak = null
      l.pausedAt = Date.now()
      log.current.log('pause')
    }
    setPaused(!paused)
    push() // the clock stops pushing while paused: tell the client screen now
  }
  const ground = () => {
    gen.current++
    stopVoice.current()
    staadCancel()
    live.current.speak = null
    if (paused) {
      void ctxRef.current?.resume()
      const gap = Date.now() - (live.current.pausedAt ?? Date.now())
      live.current.videoEpoch += gap
      live.current.epoch += gap
      live.current.pausedAt = null
      setPaused(false)
    }
    live.current.grounding = true
    live.current.stage = 'return'
    counts.current.ground++
    log.current.log('ground', { atBlock: blocks[idx]?.key })
    ambient.current?.setDepth(0, undefined, 0.8)
    ambient.current?.duck(1)
    setStatus('grounding')
    push()
    void log.current.save()
  }
  const setDip = (held: boolean) => {
    live.current.dip = held
    voice.hold(held)
    ambient.current?.duck(held ? 0.15 : status === 'voice' ? 0.45 : 1, undefined, held ? 0.08 : 0.4)
    if (held) {
      live.current.dipStart = Date.now()
      counts.current.dip++
    } else log.current.log('dip', { seconds: Math.round((Date.now() - live.current.dipStart) / 100) / 10 })
    push()
  }

  if (status === 'loading')
    return (
      <div className="py-20 text-center">
        <Spinner label={loadMsg} />
      </div>
    )

  const stage = cur?.stage ?? 'return'
  const durations = stageSeconds(journey.plan, lang, recs)
  const before = blocks.slice(0, idx).reduce((a, b) => a + (blockDef(b)!.stage === stage ? 1 : 0), 0)
  const inStage = blocks.filter((b) => blockDef(b)!.stage === stage).length || 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="flex items-center gap-2 text-sm text-muted">
            {journey.title}
            {trial && <TrialBadge />}
          </div>
          <div className="font-display text-[40px] leading-none tabular-nums">{mmss(elapsed)}</div>
        </div>
        <span className={`flex items-center gap-1.5 text-sm ${screenOpen ? 'text-ok' : 'text-faint'}`}>
          <span className={`h-2 w-2 rounded-full ${screenOpen ? 'bg-ok' : 'bg-faint'}`} />
          {screenOpen ? 'Client screen open' : 'Client screen not open'}
        </span>
        {!screenOpen && (
          <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
            <MonitorUp className="h-4 w-4" /> Open
          </Button>
        )}
        <ClientScreenLink compact />
        <Button size="sm" variant="quiet" onClick={() => setPrompter(!prompter)}>
          {prompter ? <StickyNote className="h-4 w-4" /> : <FileText className="h-4 w-4" />} {prompter ? 'Cue cards' : 'Teleprompter'}
        </Button>
        <SpeechToggle on={speech} onChange={setSpeech} />
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input
            type="checkbox"
            checked={breathOn}
            onChange={(e) => {
              setBreathOn(e.target.checked)
              live.current.breathOn = e.target.checked
              push()
            }}
          />
          Breath pacer
        </label>
        <Button size="sm" variant="danger" onClick={() => confirmStop() && finish('stopped')}>
          <Square className="h-3.5 w-3.5" fill="currentColor" /> Stop session
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>

      <div className="rs-card p-5">
        <StageMap durations={durations} current={status === 'grounding' ? 'return' : stage} progress={(before + 0.5) / inStage} />
      </div>

      {status === 'grounding' ? (
        <div className="rounded-[22px] border-2 border-danger bg-danger-soft p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-danger">Grounding: bring the client back now</h2>
            <Button variant="danger" onClick={() => finish('grounding')}>
              Client is back: finish session
            </Button>
          </div>
          <ol className={`list-decimal space-y-1 pl-5 text-xl ${lang === 'hi' ? 'hi' : ''}`}>
            {GROUNDING_SCRIPT[lang].map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
          <div className="rs-card p-6">
            {cur?.video && (
              <div className="relative mb-5 overflow-hidden rounded-2xl bg-night">
                <StepClip key={`${cur.video}-${idx}`} url={cur.video} className="aspect-video w-full object-cover" />
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                  <Film className="h-3 w-3" /> On the client screen · looping, silent
                </span>
              </div>
            )}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-muted">
                Step {idx + 1} of {blocks.length}
              </span>
              {cur && <Pill color={STAGE_INFO[cur.stage].color}>{STAGE_INFO[cur.stage].label}</Pill>}
              {status === 'voice' && <Pill color="var(--color-ok)">Playing your recording</Pill>}
              {status === 'live' && <Pill color="var(--color-return)">Speak this block live</Pill>}
              {status === 'quiet' && <Pill>Quiet · {Math.ceil(quietLeft)} s</Pill>}
              {paused && <Pill color="var(--color-danger)">Paused</Pill>}
            </div>
            <h2 className="mb-3 font-display text-[30px] leading-tight">{cur?.title}</h2>
            {cur && (prompter ? (
              <p className={`max-h-[50vh] overflow-y-auto text-2xl leading-relaxed ${lang === 'hi' ? 'hi' : ''}`}>{fillScript(cur.script[lang], vars)}</p>
            ) : (
              <ul className={`space-y-2 text-2xl ${lang === 'hi' ? 'hi' : ''}`}>
                {cur.cue[lang].map((c) => (
                  <li key={c}>• {fillScript(c, vars)}</li>
                ))}
              </ul>
            ))}
            {cur && (
              <div className="mt-5 rounded-2xl bg-sand p-4 text-sm">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-bold">Read aloud in</span>
                  <VoiceLanguageSelect className="rs-field !min-h-0 !w-auto !py-1.5 !text-sm" value={stepLang} onChange={setStepLang} showNote={false} />
                  {!recs.get(recKey(blocks[idx].key, lang)) && (
                    <Button size="sm" variant="secondary" onClick={() => readNow()}>
                      <Volume2 className="h-3.5 w-3.5" /> Read again
                    </Button>
                  )}
                </div>
                {(() => {
                  // What this computer actually says: the chosen language if it has a voice for it.
                  const lines = spokenLines(cur, stepLang, lang, vars)
                  const here = pickSpeakable(lines)
                  const name = (code: string) => VOICE_LANGUAGES.find((l) => l.code === code)?.english ?? code
                  return (
                    <>
                      <p className={`leading-relaxed text-muted ${lines[0].lang === 'hi-IN' ? 'hi' : ''}`}>{lines[0].text}</p>
                      {here.lang !== lines[0].lang && (
                        <>
                          <p className="mt-1.5 text-xs font-semibold text-danger">
                            No {name(lines[0].lang)} voice on this computer yet: read here in {name(here.lang)}. Turn on the AI voices to hear it in {name(lines[0].lang)}.
                          </p>
                          <div className="mt-2 bg-surface rounded-2xl">
                            <AiVoiceSwitch compact />
                          </div>
                        </>
                      )}
                    </>
                  )
                })()}
              </div>
            )}
            {status === 'live' && (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={() => liveDone.current()}>
                  Done, carry on
                </Button>
                <TryButton onClick={tryStep} />
              </div>
            )}
            {status === 'quiet' && (
              <button className="mt-6 text-sm text-muted underline" onClick={() => skipQuiet.current()}>
                Shorten the quiet
              </button>
            )}
            {next && (
              <div className="mt-6 border-t border-line pt-4 text-sm text-muted">
                Next: <b className="text-ink">{next.title}</b>
              </div>
            )}
          </div>

          {/* Every step: click one to go straight to it (its clip and voice start again). */}
          <div className="rs-card p-3">
            <div className="flex items-baseline justify-between px-3 pb-2 pt-2">
              <h3 className="rs-h2 !text-[19px]">All steps</h3>
              <span className="text-xs font-semibold text-muted">Click a step to play it</span>
            </div>
            <ol className="max-h-[420px] space-y-0.5 overflow-y-auto pr-1">
              {blocks.map((b, i) => {
                const d = blockDef(b)!
                const on = i === idx
                return (
                  <li key={`${b.key}-${i}`}>
                    <button
                      onClick={() => jump(i)}
                      aria-current={on ? 'step' : undefined}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${on ? 'bg-[var(--strong-bg)] text-[var(--strong-fg)]' : 'hover:bg-paper'}`}
                    >
                      <span
                        className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[10.5px] font-extrabold ${on ? 'bg-lime text-[#0b0b0b]' : i < idx ? 'bg-ok-soft text-ok' : 'bg-sand text-muted'}`}
                      >
                        {i + 1}
                      </span>
                      <span className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: STAGE_INFO[d.stage].color }} />
                      <span className={`min-w-0 flex-1 truncate ${on ? 'font-bold' : 'font-semibold'}`}>{d.title}</span>
                      {d.video && <Film className={`h-3.5 w-3.5 flex-none ${on ? 'text-lime' : 'text-faint'}`} aria-label="Has a video clip" />}
                      {recs.get(recKey(b.key, lang)) && <Mic className={`h-3.5 w-3.5 flex-none ${on ? 'text-lime' : 'text-faint'}`} aria-label="Recorded" />}
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
          </div>

          <div className="space-y-3">
            <ClientCameraPanel camera={camera} onAsk={askCamera} />
            <div className="grid grid-cols-3 gap-2">
              <Button variant="secondary" onClick={() => jump(idx - 1)} disabled={idx === 0} title="Previous block">
                <SkipBack className="h-4 w-4" />
              </Button>
              <Button variant="secondary" onClick={togglePause}>
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </Button>
              <Button variant="secondary" onClick={() => jump(idx + 1)} disabled={idx >= blocks.length - 1} title="Next block">
                <SkipForward className="h-4 w-4" />
              </Button>
            </div>
            <HoldToDip onChange={setDip} className="w-full py-4" />
            <button
              onClick={ground}
              className="flex w-full flex-col items-center gap-1 rounded-[22px] border-2 border-danger bg-surface py-6 text-danger transition hover:bg-danger-soft"
            >
              <LifeBuoy className="h-8 w-8" />
              <span className="text-xl font-semibold">Ground / Stop</span>
              <span className="text-sm text-muted">one-press safety exit</span>
            </button>
            <Button variant="ghost" className="w-full" onClick={() => finish('ended early')}>
              End session now
            </Button>
            <VoicePanel voice={voice} onMic={setMic} onHear={setHear} onSpeak={speakToClient} speakLang={voiceLanguageFor(lang)} />
          </div>
        </div>
      )}
    </div>
  )
}

/** The step as read aloud: in the chosen language if the step is written in it,
    then in the journey's own language, then in English, so a device with no voice
    for one of them can say the next. */
function spokenLines(def: BlockDef, want: VoiceLanguage, lang: Lang, vars: { name?: string; safePlace?: string }): SpokenLine[] {
  const out: SpokenLine[] = []
  const add = (text: string | undefined, l: VoiceLanguage) => {
    if (text && !out.some((x) => x.lang === l)) out.push({ text: fillScript(text, vars), lang: l })
  }
  add(def.spoken?.[want], want)
  add(def.spoken?.[voiceLanguageFor(lang)] ?? def.script[lang], voiceLanguageFor(lang))
  add(def.spoken?.['en-IN'] ?? def.script.en, 'en-IN')
  return out
}

/** The first two steps' clips, to fetch before the journey starts. */
function firstClips(blocks: PlanBlock[]) {
  return blocks
    .slice(0, 2)
    .map((b) => blockDef(b)?.video)
    .filter((v): v is string => !!v)
}

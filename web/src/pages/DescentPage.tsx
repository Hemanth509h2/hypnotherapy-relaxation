/* Module 1: Sensory Descent (simplified, as recommended).

   The planned session runs on its own timeline (autopilot): alert → relaxed →
   deep → return. Depth (a 0 to 10 dial) drives sound and visuals together. While
   working, the therapist has four large buttons: Deeper, Next stage, Body prompt
   and Ground / Stop, plus quick tools (fractionation, kinesthetic prompts, senses,
   imagery, client signals) and a teleprompter. Everything else is under
   "Advanced". Every press is logged.

   Pause holds everything still on every screen (video, nature sound, breath
   circle, teleprompter, autopilot); Resume continues from the same point. */
import { ChevronsDown, Eye, EyeOff, FlaskConical, Hand, LifeBuoy, Mic, Monitor, MonitorUp, Pause, Play, Repeat, SkipForward, Smartphone, Square, ThumbsUp } from 'lucide-react'
import { SpeechToggle, TrialBadge, TryButton } from '../components/SpeechToggle'
import { TrialEnded } from '../components/TrialEnded'
import { AiVoiceSwitch } from '../components/AiVoiceSwitch'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Ambient, DEFAULT_SCENE, SCENE_BY_KEY, sceneLevels, type Layer, type Levels } from '../audio/ambient'
import { liveContext } from '../audio/live'
import { randomId } from '../lib/camera'
import { confirmStop, useKeepSessionAlive, useSessionStop } from '../lib/keepAlive'
import { staadCancel, staadSpeak, usesAiVoice, voiceLanguageFor, type VoiceLanguage } from '../lib/voice/staadVoice'
import { AfterSession } from '../components/AfterSession'
import { BackdropPicker } from '../components/BackdropPicker'
import { BreathPacer } from '../components/BreathPacer'
import { ClientCameraPanel, useConsoleCamera } from '../components/ClientCamera'
import { ClientPicker } from '../components/ClientPicker'
import { ClientScreenLink } from '../components/ClientScreenLink'
import { HoldToDip } from '../components/HoldToDip'
import { useConsoleVoice, VoicePanel } from '../components/VoiceLink'
import { Mixer } from '../components/Mixer'
import { SceneView } from '../components/SceneView'
import { StageMap } from '../components/StageMap'
import { StressRating } from '../components/StressRating'
import { Teleprompter } from '../components/Teleprompter'
import { Button, ErrorNote, PageHeader } from '../components/ui'
import {
  FRACTIONATION_LINES,
  IMAGERY,
  KINESTHETIC,
  SCRIPT_BY_KEY,
  SCRIPT_KIND_LABEL,
  SCRIPTS,
  SENSE_NUDGE_S,
  SENSES,
  type Script,
  type Sense,
} from '../data/descentScripts'
import { BODY_PROMPTS, GROUNDING_SCRIPT, STAGE_CUES } from '../data/protocols'
import { api } from '../lib/api'
import { backdropLabel, loadBackdrop, saveBackdrop, type Backdrop } from '../lib/backdrop'
import { bpmAt, glidePlan, rampTo, TARGET_BPM, type BreathMode, type BreathPlan } from '../lib/breath'
import { firstName, mmss } from '../lib/format'
import { openScreenWindow, screenSender, type ClientSignal, type ScreenState } from '../lib/screenChannel'
import { SessionLog } from '../lib/sessionLog'
import { BREATH_FOR_STAGE, DEPTH_BANDS, dial, LANG_NAME, STAGE_INFO, STAGES, stageForDepth, type Lang, type Stage } from '../lib/stages'
import type { Client } from '../lib/types'

const LENGTHS = [10, 15, 20, 30, 45]
const SHARE: Record<Stage, number> = { alert: 0.12, relaxed: 0.3, deep: 0.43, return: 0.15 }
const GROUNDING_RETURN_S = 60
/** Fractionation: the scene brightens for this long, then returns deeper. */
const LIFT_S = 10
const LIFT_TO = 0.35 // brighten to 35 % of the depth it started from
const LIFT_GAIN = 8 // and come back this much deeper (0.8 on the dial)
const FIX_FADE_S = 20
const SAY_MS = 15000

interface Setup {
  clientId: string | null
  client: Client | null
  stressBefore: number | null
  scene: string
  backdrop: Backdrop
  lengthMin: number
  breathOn: boolean
  bpm: number
  breathMode: BreathMode
  haptics: boolean
  script: string
  lang: Lang
  speakAloud: boolean
  /** A try run: no client needed, nothing is saved. */
  trial: boolean
}

function plan(lengthMin: number): Record<Stage, number> {
  const total = lengthMin * 60
  return { alert: total * SHARE.alert, relaxed: total * SHARE.relaxed, deep: total * SHARE.deep, return: total * SHARE.return }
}

export function DescentPage() {
  const [params] = useSearchParams()
  const [phase, setPhase] = useState<'setup' | 'live' | 'after'>('setup')
  const initialBackdrop = useMemo(loadBackdrop, [])
  const [setup, setSetup] = useState<Setup>({
    clientId: params.get('client'),
    client: null,
    stressBefore: null,
    scene: initialBackdrop.kind === 'file' && initialBackdrop.sound ? 'none' : DEFAULT_SCENE,
    backdrop: initialBackdrop,
    lengthMin: 20,
    breathOn: true,
    bpm: 12,
    breathMode: 'even',
    haptics: true,
    script: '',
    lang: 'en',
    speakAloud: false,
    trial: false,
  })
  const [result, setResult] = useState<{ log: SessionLog; summary: Record<string, unknown> } | null>(null)
  useKeepSessionAlive(phase !== 'setup', phase === 'live', 'A Sensory Descent session')

  // Load the client named in the link, to use their language.
  useEffect(() => {
    if (!setup.clientId || setup.client) return
    api<{ client: Client }>(`/clients/${setup.clientId}`)
      .then((r) => setSetup((s) => ({ ...s, client: r.client, lang: r.client.language })))
      .catch(() => setSetup((s) => ({ ...s, clientId: null })))
  }, [setup.clientId, setup.client])

  if (phase === 'live')
    return (
      <LiveConsole
        setup={setup}
        onEnd={(log, summary) => {
          setResult({ log, summary })
          setPhase('after')
        }}
      />
    )
  if (phase === 'after' && setup.trial)
    return <TrialEnded title="Sensory Descent" onAgain={() => setPhase('setup')} backTo="/" backLabel="Done" />
  if (phase === 'after' && result) {
    const m = result.summary
    return (
      <AfterSession
        log={result.log}
        summary={m}
        stressBefore={setup.stressBefore}
        lang={setup.lang}
        clientId={setup.clientId}
        title="Sensory Descent"
        lines={[
          `${mmss(Number(m.durationS))} of a ${m.plannedMin}-minute plan; deepest point ${dial(Number(m.maxDepth))} of 10.`,
          `${m.deeper} × deeper, ${m.nextStage} × next stage, ${m.bodyPrompts} body prompts, ${m.kinesthetic} kinesthetic.`,
          `${m.fractionations} fractionation, ${m.imagery} imagery, ${m.signals} client signals.`,
          `${m.groundings} grounding, ${m.dips} times speaking over the sound.`,
        ]}
      />
    )
  }
  return (
    <SetupView
      setup={setup}
      setSetup={setSetup}
      onStart={(trial) => {
        setSetup((s) => ({ ...s, trial }))
        setPhase('live')
      }}
    />
  )
}

/* ------------------------------------------------------------------ setup */

/** One numbered part of the setup form. */
function SetupStep({ n, title, aside, children }: { n: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rs-card p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[var(--strong-bg)] font-display text-sm text-lime">{n}</span>
        <h2 className="rs-h2 mr-auto !text-[21px]">{title}</h2>
        {aside}
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  )
}

/** A segment in a pill-shaped choice group. */
const choiceClass = (on: boolean) =>
  `rounded-full px-4 py-2 text-sm font-bold transition ${on ? 'bg-[var(--strong-bg)] text-[var(--strong-fg)] shadow-[var(--shadow-sm)]' : 'text-muted hover:text-ink'}`

function SetupView({ setup, setSetup, onStart }: { setup: Setup; setSetup: (f: (s: Setup) => Setup) => void; onStart: (trial: boolean) => void }) {
  const set = (p: Partial<Setup>) => setSetup((s) => ({ ...s, ...p }))
  const durations = plan(setup.lengthMin)
  const [epoch] = useState(Date.now())
  const preview = useMemo(() => glidePlan(setup.bpm, setup.breathMode, epoch), [setup.bpm, setup.breathMode, epoch])
  return (
    <>
      <PageHeader
        eyebrow="Module 1"
        title="Sensory Descent"
        sub="Set up in under a minute. During the session the plan runs on autopilot, and you have four large buttons."
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <SetupStep n={1} title="The client and the plan">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="rs-label">Client</div>
                <ClientPicker
                  value={setup.clientId}
                  onChange={(id, c) => set({ clientId: id, client: c, lang: c?.language ?? setup.lang })}
                />
              </div>
              <div>
                <div className="rs-label">Language on the client screen</div>
                <select className="rs-field" value={setup.lang} onChange={(e) => set({ lang: e.target.value as Lang })}>
                  <option value="en">{LANG_NAME.en}</option>
                  <option value="hi">{LANG_NAME.hi}</option>
                </select>
              </div>
            </div>
            <div>
              <div className="rs-label">Before you start: {setup.client ? `${firstName(setup.client)}’s` : 'the client’s'} stress right now, 0 to 10</div>
              <StressRating value={setup.stressBefore} onChange={(v) => set({ stressBefore: v })} lang={setup.lang} />
            </div>
            <div>
              <div className="rs-label">Length</div>
              <div className="inline-flex flex-wrap gap-1 rounded-full bg-sand p-1">
                {LENGTHS.map((m) => (
                  <button
                    key={m}
                    onClick={() => set({ lengthMin: m })}
                    className={choiceClass(setup.lengthMin === m)}
                  >
                    {m} min
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <StageMap durations={durations} current="alert" progress={0} />
              </div>
              <p className="mt-2 text-xs text-muted">
                {STAGES.map((s) => `${STAGE_INFO[s].label} ${mmss(durations[s])}`).join(' · ')}. Depth dial: 0–3 Alert, 4–6 Relaxed, 7–10 Deep. The client never
                sees brainwave names, only “Relaxing”, “Deeper” and so on.
              </p>
            </div>
            <div>
              <div className="rs-label">Opening script (teleprompter)</div>
              <select className="rs-field" value={setup.script} onChange={(e) => set({ script: e.target.value })}>
                <option value="">None: I’ll improvise from the cue cards</option>
                {(['induction', 'task', 'deepener'] as const).map((k) => (
                  <optgroup key={k} label={SCRIPT_KIND_LABEL[k]}>
                    {SCRIPTS.filter((s) => s.kind === k).map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {setup.script && <p className="mt-1 text-xs text-muted">{SCRIPT_BY_KEY[setup.script].note} You can switch scripts during the session.</p>}
              <label className="mt-3 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={setup.speakAloud} onChange={(e) => set({ speakAloud: e.target.checked })} />
                <span>
                  Speak the quick lines aloud (text-to-speech)
                  <span className="block text-xs text-muted">The computer reads the body prompts and quick lines, on the console and on the client’s screen. A first draft: listen before using it with a client.</span>
                </span>
              </label>
              <div className="mt-3">
                <AiVoiceSwitch />
              </div>
            </div>
          </SetupStep>

          <SetupStep
            n={2}
            title="Breathing"
            aside={
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={setup.breathOn} onChange={(e) => set({ breathOn: e.target.checked })} />
                Breath pacer on the client screen
              </label>
            }
          >
            {!setup.breathOn && <p className="text-sm text-muted">The pacer is off. Turn it on to guide the client’s breathing on their screen.</p>}
            {setup.breathOn && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="rs-label">The client’s breathing now</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={4}
                        max={24}
                        className="rs-field w-24"
                        value={setup.bpm}
                        onChange={(e) => set({ bpm: Math.max(4, Math.min(24, Number(e.target.value) || 12)) })}
                        aria-label="Breaths a minute"
                      />
                      <span className="text-sm text-muted">breaths a minute</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Count their breaths for 30 seconds and double it. The pacer starts there and glides to {TARGET_BPM} a minute over three minutes.
                    </p>
                  </div>
                  <div>
                    <div className="rs-label">Pattern</div>
                    <div className="inline-flex gap-1 rounded-full bg-sand p-1">
                      {(
                        [
                          ['even', 'Slow, even'],
                          ['sigh', 'Cyclic sighing'],
                        ] as [BreathMode, string][]
                      ).map(([m, l]) => (
                        <button
                          key={m}
                          onClick={() => set({ breathMode: m })}
                          className={choiceClass(setup.breathMode === m)}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {setup.breathMode === 'sigh' ? 'A full in-breath, a short second sip of air, then a long out-breath.' : 'In-breath shorter than the out-breath.'}
                    </p>
                  </div>
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={setup.haptics} onChange={(e) => set({ haptics: e.target.checked })} />
                  <span>
                    Vibrate the client’s phone at each out-breath and with kinesthetic prompts
                    <span className="block text-xs text-muted">Android phones only: iPhones and computers cannot vibrate from a web page, so they simply don’t.</span>
                  </span>
                </label>
              </>
            )}
          </SetupStep>

          <SetupStep n={3} title="What the client sees and hears">
            <BackdropPicker
              backdrop={setup.backdrop}
              onBackdrop={(b) => {
                saveBackdrop(b)
                set({ backdrop: b })
              }}
              scene={setup.scene}
              onScene={(scene) => set({ scene })}
            />
          </SetupStep>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rs-card overflow-hidden">
            <div className="relative aspect-video">
              <SceneView
                scene={setup.scene}
                backdrop={setup.backdrop.kind === 'file' ? { ...setup.backdrop, sound: false } : setup.backdrop}
                depth={0.1}
                className="absolute inset-0"
              />
              {setup.breathOn && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <BreathPacer plan={preview} lang={setup.lang} size={140} />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
              <span className="text-xs font-bold text-muted">Preview</span>
              <span className="truncate font-semibold">{backdropLabel(setup.backdrop)}</span>
            </div>
          </div>
          <div className="rs-card space-y-4 p-5 text-sm">
            <div className="rs-h2 !text-[19px]">The client’s screen</div>
            <ul className="space-y-2.5 leading-relaxed text-ink/85">
              <li className="flex gap-2.5">
                <Monitor className="mt-0.5 h-4 w-4 flex-none text-muted" />
                <span><b>In the room:</b> open the client screen on a second display or TV.</span>
              </li>
              <li className="flex gap-2.5">
                <Smartphone className="mt-0.5 h-4 w-4 flex-none text-muted" />
                <span>
                  <b>On their own device:</b> send them the link below. The picture and sound play on their device and follow your console; they hear your voice on
                  the call, can tap for “yes”, and press and hold to ask for a pause.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Mic className="mt-0.5 h-4 w-4 flex-none text-muted" />
                <span>Hold the speak button (or Space) while you talk, and the sound dips.</span>
              </li>
            </ul>
            <ClientScreenLink />
          </div>
          <Button size="lg" className="w-full" onClick={() => onStart(false)} disabled={!setup.clientId}>
            <Play className="h-5 w-5" /> Start session
          </Button>
          <Button size="lg" variant="secondary" className="w-full" onClick={() => onStart(true)}>
            <FlaskConical className="h-5 w-5" /> Try it
          </Button>
          <p className="text-center text-xs text-muted">
            {setup.clientId ? '' : 'Choose a client above to start a session. '}
            “Try it” runs the whole session as a practice: no client needed, and nothing is saved.
          </p>
        </aside>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ live */

interface Say {
  label: string
  text: string
  until: number
}

interface SignalNote {
  sig: ClientSignal | 'seen'
  at: number
}

interface Runtime {
  stageIdx: number
  stageStart: number
  elapsed: number
  depth: number // 0..100, shown as 0..10
  returnFrom: number
  durations: Record<Stage, number>
  autopilot: boolean
  paused: boolean
  pausedAt: number | null
  pausedBySignal: boolean
  grounding: boolean
  dip: boolean
  dipStart: number
  breathEpoch: number
  breathPlan: BreathPlan
  videoEpoch: number
  breathOn: boolean
  haptics: boolean
  pulse: { at: number } | null
  fixation: { fadeStart: number | null; fadeS: number } | null
  /** Fractionation in progress: the scene brightens until `until`, then returns deeper. */
  lift: { until: number; from: number; cycle: number } | null
  scene: string
  backdrop: Backdrop
  timeIn: Record<Stage, number>
  maxDepth: number
  counts: { deeper: number; body: number; ground: number; dip: number; next: number; fraction: number; kin: number; imagery: number; signals: number; senses: number }
  bodyIdx: number
  senseIdx: Record<Sense, number>
  senseLast: Record<Sense, number> // elapsed seconds when each sense was last prompted
  say: Say | null
  speak: { id: string; text: string; lang: string; viaVoice?: boolean } | null
  speakAloud: boolean
  signals: SignalNote[]
  imageryEarly: number // Date.now() until which the "not deep yet" note shows
  camera: { want: boolean; room: string } | null
  sentDepth: number
}

function LiveConsole({ setup, onEnd }: { setup: Setup; onEnd: (log: SessionLog, summary: Record<string, unknown>) => void }) {
  const startScript = SCRIPT_BY_KEY[setup.script] as Script | undefined
  const rt = useRef<Runtime>({
    stageIdx: 0,
    stageStart: 0,
    elapsed: 0,
    depth: 5,
    returnFrom: 0,
    durations: plan(setup.lengthMin),
    autopilot: true,
    paused: false,
    pausedAt: null,
    pausedBySignal: false,
    grounding: false,
    dip: false,
    dipStart: 0,
    breathEpoch: Date.now(),
    breathPlan: glidePlan(setup.bpm, setup.breathMode),
    videoEpoch: Date.now(),
    breathOn: setup.breathOn,
    haptics: setup.haptics,
    pulse: null,
    fixation: startScript?.fixation ? { fadeStart: null, fadeS: FIX_FADE_S } : null,
    lift: null,
    scene: setup.scene,
    backdrop: setup.backdrop,
    timeIn: { alert: 0, relaxed: 0, deep: 0, return: 0 },
    maxDepth: 0,
    counts: { deeper: 0, body: 0, ground: 0, dip: 0, next: 0, fraction: 0, kin: 0, imagery: 0, signals: 0, senses: 0 },
    bodyIdx: 0,
    senseIdx: { see: 0, hear: 0, feel: 0 },
    senseLast: { see: 0, hear: 0, feel: 0 },
    say: null,
    speak: null,
    speakAloud: false,
    signals: [],
    imageryEarly: 0,
    camera: null,
    sentDepth: -1,
  })
  const log = useRef(new SessionLog(setup.trial))
  // Speech (text-to-speech) is off unless the therapist turns it on.
  const [speech, setSpeechState] = useState(setup.speakAloud)
  const logStarted = useRef(false)
  const ambient = useRef<Ambient | null>(null)
  const sender = useRef<ReturnType<typeof screenSender> | null>(null)
  const [, setTick] = useState(0)
  const [levels, setLevels] = useState<Levels>(() => sceneLevels(setup.scene))
  const [screenOpen, setScreenOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ended, setEnded] = useState(false)
  const r = rt.current
  const stage = STAGES[r.stageIdx]
  const lang = setup.lang
  const tick = () => setTick((n) => n + 1)
  // The client's camera, to this console only (one way).
  const camera = useConsoleCamera((m) => sender.current?.rtc(m))
  // The therapist's live mic, to the client's own device (one way).
  // The voice-link track carries the AI voice to the client's device (there are no recordings here).
  const voice = useConsoleVoice((m) => sender.current?.voice(m), true)
  const screenVoice = voice.screenVoice

  /** The depth the client sees and hears: lower while fractionation brightens the scene. */
  const shownDepth = (s: Runtime) => (s.grounding ? 0 : s.lift ? s.lift.from * LIFT_TO : s.depth)
  /** Nature-sound level: silent while paused, dipped while the therapist speaks. */
  const duckFor = (s: Runtime) => (s.paused ? 0 : s.dip && !s.grounding ? 0.15 : 1)

  const screenState = useCallback((): ScreenState => {
    const s = rt.current
    const d = shownDepth(s) / 100
    return {
      scene: s.scene,
      backdrop: s.backdrop,
      videoVolume: s.grounding ? 0.5 : 0.75 * (1 - 0.45 * d) * (s.dip ? 0.18 : 1),
      depth: d,
      stage: STAGES[s.stageIdx],
      lang,
      breathOn: s.breathOn,
      breath: BREATH_FOR_STAGE[STAGES[s.stageIdx]],
      breathEpoch: s.breathEpoch,
      breathPlan: s.breathPlan,
      videoEpoch: s.videoEpoch,
      sound: ambient.current ? { levels: ambient.current.getLevels(), duck: duckFor(s) } : null,
      signals: true,
      haptics: s.haptics,
      pulse: s.pulse,
      fixation: s.fixation,
      pausedAt: s.pausedAt,
      camera: s.camera,
      voice: screenVoice(),
      speak: s.speak,
      grounding: s.grounding,
      running: !s.paused,
      ended: false,
    }
  }, [lang, screenVoice])

  const push = useCallback(() => sender.current?.send(screenState()), [screenState])

  const say = (label: string, text: string, ms = SAY_MS) => {
    rt.current.say = { label, text, until: Date.now() + ms }
    if (rt.current.speakAloud && text.trim()) {
      // The client's device speaks it; the console speaks it too, for the room.
      rt.current.speak = { id: randomId(), text, lang: voiceLanguageFor(lang), viaVoice: usesAiVoice(voiceLanguageFor(lang)) }
      staadSpeak({ text, language: voiceLanguageFor(lang), type: 'instruction' })
    }
  }

  /** Hear a line read aloud once, on this computer only (never the client's screen),
      whether Speech is on or off: to check how it sounds before using it. */
  const tryLine = (text: string) => {
    staadCancel()
    staadSpeak({ text, language: voiceLanguageFor(lang), type: 'instruction', localOnly: true })
  }

  /** Turn speech on or off. Off stops whatever is being said, here and on the client's screen. */
  const setSpeech = (on: boolean) => {
    setSpeechState(on)
    rt.current.speakAloud = on
    if (!on) {
      staadCancel()
      rt.current.speak = null
      push()
    }
    log.current.log('speech', { on })
  }

  /** The therapist typed a line: speak it on the client's screen (and the console)
      now, whatever the "speak aloud" setting is. */
  const speakToClient = (text: string, vlang: VoiceLanguage) => {
    const t = text.trim()
    if (!t) return
    rt.current.say = { label: 'Said to the client', text: t, until: Date.now() + SAY_MS }
    rt.current.speak = { id: randomId(), text: t, lang: vlang, viaVoice: usesAiVoice(vlang) }
    staadSpeak({ text: t, language: vlang, type: 'instruction' })
    push()
  }

  /** Pause holds everything still; Resume shifts every shared timeline by the pause,
      so the video, breath and fades carry on exactly where they stopped. */
  const setPaused = useCallback(
    (on: boolean, by?: 'client') => {
      const s = rt.current
      if (s.paused === on) return
      if (on) {
        s.paused = true
        s.pausedAt = Date.now()
        s.pausedBySignal = by === 'client'
        log.current.log('pause', by ? { by } : {})
      } else {
        const gap = Date.now() - (s.pausedAt ?? Date.now())
        s.videoEpoch += gap
        s.breathEpoch += gap
        s.breathPlan = { ...s.breathPlan, epoch: s.breathPlan.epoch + gap }
        if (s.fixation?.fadeStart != null) s.fixation = { ...s.fixation, fadeStart: s.fixation.fadeStart + gap }
        if (s.lift) s.lift = { ...s.lift, until: s.lift.until + gap }
        if (s.say) s.say = { ...s.say, until: s.say.until + gap }
        s.paused = false
        s.pausedAt = null
        s.pausedBySignal = false
        log.current.log('resume')
      }
      ambient.current?.duck(duckFor(s), undefined, on ? 0.3 : 0.6)
      push()
      tick()
    },
    [push],
  )

  const finish = useCallback(
    (reason: string) => {
      const s = rt.current
      if (ended) return
      setEnded(true)
      log.current.log('end', { reason })
      ambient.current?.stop(2.5)
      ambient.current = null
      // Nothing more goes to the client: no reading aloud, mic, camera or face.
      staadCancel()
      s.speak = null
      s.dip = false
      voice.voice.close()
      camera.cam.close()
      sender.current?.send({ ...screenState(), ended: true, running: false })
      onEnd(log.current, {
        plannedMin: setup.lengthMin,
        durationS: Math.round(s.elapsed),
        timeInStageS: Object.fromEntries(STAGES.map((k) => [k, Math.round(s.timeIn[k])])),
        maxDepth: Math.round(s.maxDepth),
        deeper: s.counts.deeper,
        nextStage: s.counts.next,
        bodyPrompts: s.counts.body,
        kinesthetic: s.counts.kin,
        fractionations: s.counts.fraction,
        imagery: s.counts.imagery,
        sensePrompts: s.counts.senses,
        signals: s.counts.signals,
        groundings: s.counts.ground,
        dips: s.counts.dip,
        scene: SCENE_BY_KEY[s.scene]?.label,
        backdrop: backdropLabel(s.backdrop),
        endedBy: reason,
      })
    },
    [ended, onEnd, screenState, setup.lengthMin, voice.voice, camera.cam],
  )
  useSessionStop(() => finish('stopped'))

  const goStage = useCallback(
    (i: number, why: string) => {
      const s = rt.current
      if (i > 3) return
      s.stageIdx = i
      s.stageStart = s.elapsed
      const st = STAGES[i]
      if (st === 'return') {
        s.lift = null
        s.returnFrom = s.depth
        // Coming back: the pacer quickens gently towards a normal resting rate.
        s.breathPlan = rampTo(s.breathPlan, 11, 30)
      } else s.depth = Math.max(s.depth, DEPTH_BANDS[st][0])
      s.breathEpoch = Date.now()
      log.current.log('stage', { stage: st, why })
      push()
      tick()
    },
    [push],
  )

  // A client signal from their own device: tap = yes, press and hold = pause.
  const onSignal = useRef<(sig: ClientSignal, at: number) => void>(() => {})
  onSignal.current = (sig, at) => {
    const s = rt.current
    if (ended) return
    s.counts.signals++
    s.signals = [{ sig, at }, ...s.signals].slice(0, 6)
    log.current.log('signal', { sig, from: 'client' })
    if (sig === 'pause' && !s.paused && !s.grounding) setPaused(true, 'client')
    tick()
  }

  // Start: sound, the session record, the client screen link.
  useEffect(() => {
    const ctx = liveContext()
    ambient.current = new Ambient(ctx, ctx.destination, sceneLevels(setup.scene))
    ambient.current.setDepth(0.05, ctx.currentTime, 1)
    rt.current.speakAloud = setup.speakAloud
    sender.current = screenSender(
      screenState,
      setScreenOpen,
      (sig, at) => onSignal.current(sig, at),
      (m) => void camera.cam.handle(m),
      (m) => void voice.voice.handle(m),
    )
    push()
    // Sound and the screen link are rebuilt on every mount (cleanup tears them down),
    // but the session record must be created only once.
    if (!logStarted.current) {
      logStarted.current = true
      log.current
        .start({ module: 'descent', clientId: setup.clientId, stressBefore: setup.stressBefore })
        .then(() => {
          log.current.log('start', { plannedMin: setup.lengthMin, scene: setup.scene, backdrop: backdropLabel(setup.backdrop) })
          log.current.log('stage', { stage: 'alert', why: 'start' })
          if (setup.breathOn)
            log.current.log('breath', { what: `${setup.breathMode === 'sigh' ? 'cyclic sighing' : 'even'}, from ${setup.bpm} to ${TARGET_BPM} a minute` })
          if (startScript) log.current.log('script', { key: startScript.key, title: startScript.title })
          if (startScript?.fixation) log.current.log('fixation', { action: 'show' })
        })
        .catch((e) => setError(`The session log could not be started: ${(e as Error).message}. The session still runs.`))
    }
    return () => {
      ambient.current?.stop()
      sender.current?.close()
      staadCancel()
      log.current.stopAutosave()
      void log.current.save()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The clock: autopilot, depth, fractionation, and the client screen.
  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const dt = Math.min(1, (now - last) / 1000)
      last = now
      const s = rt.current
      // Fractionation ends: back down, a little deeper than before.
      if (s.lift && !s.paused && Date.now() >= s.lift.until) {
        const from = s.lift.from
        s.depth = Math.min(100, from + LIFT_GAIN)
        log.current.log('fraction', { cycle: s.lift.cycle, from: dial(from), to: dial(s.depth) })
        s.lift = null
        say('Fractionation', FRACTIONATION_LINES[lang][1], 8000)
        const st = stageForDepth(s.depth)
        if (STAGES.indexOf(st) > s.stageIdx && STAGES[s.stageIdx] !== 'return') goStage(STAGES.indexOf(st), 'fractionation')
      }
      if (!s.paused) {
        s.elapsed += dt
        const st = STAGES[s.stageIdx]
        s.timeIn[st] += dt
        const inStage = s.elapsed - s.stageStart
        const dur = st === 'return' && s.grounding ? GROUNDING_RETURN_S : s.durations[st]
        if (st === 'return') {
          // Coming back always lowers depth, autopilot or not. Grounding is quick.
          const span = s.grounding ? 10 : dur
          s.depth = Math.max(0, s.returnFrom * (1 - inStage / span))
        } else if (s.autopilot && !s.lift) {
          // While fractionation brightens the scene, the autopilot holds still.
          const [lo, hi] = DEPTH_BANDS[st]
          const top = st === 'deep' ? 92 : hi
          const target = lo + (top - lo) * Math.min(1, inStage / dur)
          s.depth = Math.max(s.depth, target)
        }
        s.maxDepth = Math.max(s.maxDepth, s.depth)
        if (s.autopilot && !s.grounding && !s.lift && inStage >= dur) {
          if (s.stageIdx < 3) goStage(s.stageIdx + 1, 'autopilot')
          else finish('plan complete')
        }
        if (s.say && s.say.until < Date.now()) s.say = null
      }
      const shown = shownDepth(s)
      if (Math.abs(shown - s.sentDepth) > 0.4) {
        s.sentDepth = shown
        ambient.current?.setDepth(shown / 100, undefined, s.grounding ? 0.8 : s.lift ? 1.2 : 2.5)
      }
      push()
      tick()
    }, 250)
    return () => clearInterval(id)
  }, [goStage, finish, push, lang])

  // Warn before closing the tab mid-session.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  /* --------------------------------------------------------------- actions */

  const deeper = () => {
    const s = rt.current
    if (STAGES[s.stageIdx] === 'return') return
    s.depth = Math.min(100, s.depth + 8)
    s.counts.deeper++
    log.current.log('deeper', { depth: Math.round(s.depth), dial: dial(s.depth) })
    const now = stageForDepth(s.depth)
    if (!s.lift && STAGES.indexOf(now) > s.stageIdx) goStage(STAGES.indexOf(now), 'deeper')
    tick()
  }
  const nextStage = () => {
    const s = rt.current
    s.counts.next++
    if (s.stageIdx < 3) goStage(s.stageIdx + 1, 'therapist')
    else finish('therapist')
  }
  const pulse = () => {
    const s = rt.current
    if (s.haptics) s.pulse = { at: Date.now() }
  }
  const bodyPrompt = () => {
    const s = rt.current
    const list = BODY_PROMPTS[lang]
    const text = list[s.bodyIdx % list.length]
    s.bodyIdx++
    s.counts.body++
    s.senseLast.feel = s.elapsed
    say('Body prompt', text)
    log.current.log('body', { text })
    tick()
  }
  const kinesthetic = (k: (typeof KINESTHETIC)[number]) => {
    const s = rt.current
    const text = k.text[lang]
    s.counts.kin++
    s.senseLast.feel = s.elapsed
    say(k.label, text)
    pulse()
    log.current.log('kinesthetic', { kind: k.label, text, haptic: s.haptics })
    push()
    tick()
  }
  const sense = (k: (typeof SENSES)[number]) => {
    const s = rt.current
    const list = k.lines[lang]
    const text = list[s.senseIdx[k.key] % list.length]
    s.senseIdx[k.key]++
    s.senseLast[k.key] = s.elapsed
    s.counts.senses++
    say(k.label, text)
    log.current.log('sense', { sense: k.label, text })
    tick()
  }
  const imagery = (k: (typeof IMAGERY)[number]) => {
    const s = rt.current
    const early = STAGES[s.stageIdx] !== 'deep'
    s.counts.imagery++
    if (early) s.imageryEarly = Date.now() + 12000
    say(k.label, k.text[lang], 25000)
    log.current.log('imagery', { label: k.label, text: k.text[lang], dial: dial(shownDepth(s)), early })
    tick()
  }
  const fractionate = () => {
    const s = rt.current
    if (s.lift || s.grounding || s.paused || STAGES[s.stageIdx] === 'return') return
    s.counts.fraction++
    s.lift = { until: Date.now() + LIFT_S * 1000, from: s.depth, cycle: s.counts.fraction }
    say('Fractionation', FRACTIONATION_LINES[lang][0], LIFT_S * 1000)
    push()
    tick()
  }
  const signalSeen = () => {
    const s = rt.current
    s.counts.signals++
    s.signals = [{ sig: 'seen' as const, at: Date.now() }, ...s.signals].slice(0, 6)
    log.current.log('signal', { sig: 'seen', from: 'therapist' })
    tick()
  }
  const setFixation = (action: 'show' | 'fade' | 'hide') => {
    const s = rt.current
    s.fixation = action === 'hide' ? null : action === 'fade' ? { fadeStart: Date.now(), fadeS: FIX_FADE_S } : { fadeStart: null, fadeS: FIX_FADE_S }
    log.current.log('fixation', { action })
    push()
    tick()
  }
  const onScript = (sc: Script | null) => {
    if (sc) log.current.log('script', { key: sc.key, title: sc.title })
    if (sc?.fixation && !rt.current.fixation) setFixation('show')
  }
  const ground = () => {
    const s = rt.current
    if (s.grounding) return
    if (s.paused) setPaused(false)
    s.grounding = true
    s.lift = null
    s.counts.ground++
    log.current.log('ground', { atStage: STAGES[s.stageIdx], depth: Math.round(s.depth), dial: dial(s.depth) })
    ambient.current?.setDepth(0, undefined, 0.8)
    ambient.current?.duck(1)
    // Grounding brings the birdsong back, whatever the scene.
    const lv = ambient.current?.getLevels()
    if (lv && lv.birds < 0.45) {
      ambient.current?.setLevels({ birds: 0.45 }, 3)
      setLevels({ ...lv, birds: 0.45 })
    }
    if (s.stageIdx !== 3) goStage(3, 'grounding')
    else {
      s.returnFrom = s.depth
      s.stageStart = s.elapsed
    }
    void log.current.save()
  }
  const setDip = (held: boolean) => {
    const s = rt.current
    s.dip = held
    voice.hold(held)
    ambient.current?.duck(duckFor(s), undefined, held ? 0.08 : 0.4)
    if (held) {
      s.dipStart = Date.now()
      s.counts.dip++
    } else log.current.log('dip', { seconds: Math.round((Date.now() - s.dipStart) / 100) / 10 })
    push()
  }
  const togglePause = () => setPaused(!rt.current.paused)
  const askCamera = (on: boolean) => {
    rt.current.camera = { want: on, room: camera.room }
    camera.ask(on)
    log.current.log('camera', { on })
    push()
  }
  const setMic = (on: boolean) => {
    voice.setMic(on)
    log.current.log('mic', { on })
  }
  const setHear = (on: boolean) => {
    voice.setHear(on)
    log.current.log('hear client', { on })
    push()
  }

  /* ---------------------------------------------------------------- render */

  const inStage = r.elapsed - r.stageStart
  const stageDur = stage === 'return' && r.grounding ? GROUNDING_RETURN_S : r.durations[stage]
  const total = STAGES.reduce((a, k) => a + r.durations[k], 0)
  const shown = shownDepth(r)
  const preview = useMemo(
    () => (r.backdrop.kind === 'file' ? { ...r.backdrop, sound: false } : r.backdrop),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [r.backdrop],
  )
  const nowMs = Date.now()
  const latest = r.signals[0]
  const freshSignal = latest && nowMs - latest.at < 8000 ? latest : null
  const bpmNow = bpmAt(r.breathPlan, ((r.pausedAt ?? nowMs) - r.breathPlan.epoch) / 1000)
  const working = stage !== 'return' && !r.grounding
  const fixClock = r.pausedAt ?? nowMs
  const fixFaded = r.fixation?.fadeStart != null && fixClock - r.fixation.fadeStart > r.fixation.fadeS * 1000

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="flex items-center gap-2 text-sm text-muted">
            Sensory Descent{setup.client ? ` · ${setup.client.name}` : ''}
            {setup.trial && <TrialBadge />}
          </div>
          <div className="font-display text-[40px] leading-none tabular-nums">
            {mmss(r.elapsed)} <span className="text-lg text-faint">/ {mmss(total)}</span>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${r.paused ? 'bg-danger text-white' : r.autopilot ? 'bg-lime text-[#0b0b0b]' : 'bg-sand text-muted'}`}
          title="The plan moves through the stages on its own"
        >
          {r.paused
            ? 'Paused'
            : r.lift
              ? 'Fractionation: holding'
              : r.autopilot
                ? `Autopilot · next stage in ${mmss(Math.max(0, stageDur - inStage))}`
                : 'Autopilot off'}
        </span>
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
        <SpeechToggle on={speech} onChange={setSpeech} />
        <Button size="sm" variant={r.paused ? 'primary' : 'quiet'} onClick={togglePause} disabled={r.grounding}>
          {r.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />} {r.paused ? 'Resume' : 'Pause'}
        </Button>
        <Button size="sm" variant="danger" onClick={() => confirmStop() && finish('stopped')}>
          <Square className="h-3.5 w-3.5" fill="currentColor" /> Stop session
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>

      {r.paused && !r.grounding && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-2 border-alert bg-[#f3e6cc] px-5 py-4">
          <div>
            <div className="text-lg font-semibold">{r.pausedBySignal ? 'The client asked to pause' : 'Paused'}</div>
            <div className="text-sm text-muted">
              Video, nature sound, breath circle and teleprompter are held on every screen{r.pausedBySignal ? '. Check in with them, then resume.' : '.'}
            </div>
          </div>
          <Button onClick={togglePause}>
            <Play className="h-4 w-4" /> Resume
          </Button>
        </div>
      )}
      {freshSignal && !(freshSignal.sig === 'pause' && r.paused) && (
        <div className="rounded-[22px] bg-lime px-5 py-3 text-lg font-bold text-[#0b0b0b]">
          {freshSignal.sig === 'yes' ? 'Client signalled “yes”' : freshSignal.sig === 'pause' ? 'Client asked to pause' : 'Signal noted'}
          <span className="ml-2 text-sm font-normal">{Math.round((nowMs - freshSignal.at) / 1000)} s ago</span>
        </div>
      )}

      <div className="rs-card p-5">
        <StageMap durations={{ ...r.durations, return: r.grounding ? GROUNDING_RETURN_S : r.durations.return }} current={stage} progress={inStage / stageDur} />
      </div>

      {r.grounding && (
        <div className="rounded-[22px] border-2 border-danger bg-danger-soft p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-danger">Grounding: bring the client back now</h2>
            <Button variant="danger" onClick={() => finish('grounding')}>
              Client is back: finish session
            </Button>
          </div>
          <ol className={`list-decimal space-y-1 pl-5 text-lg ${lang === 'hi' ? 'hi' : ''}`}>
            {GROUNDING_SCRIPT[lang].map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-muted">Sound and picture have brightened and the birdsong is back. The client screen shows a calm “coming back” message.</p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <BigButton onClick={deeper} disabled={stage === 'return'} color="var(--color-deep)" icon={<ChevronsDown className="h-8 w-8" />} label="Deeper" sub="Dial +0.8" />
            <BigButton
              onClick={nextStage}
              color="var(--color-relaxed)"
              icon={<SkipForward className="h-8 w-8" />}
              label={r.stageIdx < 3 ? 'Next stage' : 'Finish'}
              sub={r.stageIdx < 3 ? `to ${STAGE_INFO[STAGES[r.stageIdx + 1]].label}` : 'end the session'}
            />
            <BigButton onClick={bodyPrompt} color="var(--color-alert)" icon={<Hand className="h-8 w-8" />} label="Body prompt" sub="a line to say" />
            <BigButton onClick={ground} disabled={r.grounding} color="var(--color-danger)" icon={<LifeBuoy className="h-8 w-8" />} label="Ground / Stop" sub="one-press safety exit" />
          </div>
          <HoldToDip onChange={setDip} className="w-full py-4 text-lg" />

          {r.say ? (
            <div className="rounded-[22px] bg-lime p-5">
              <div className="rs-label">{r.say.label} · say, slowly:</div>
              <p className={`text-2xl leading-snug ${lang === 'hi' ? 'hi' : ''}`}>{r.say.text}</p>
              <TryButton className="mt-4" onClick={() => tryLine(r.say!.text)} />
            </div>
          ) : (
            <div className="rounded-[22px] p-5" style={{ background: STAGE_INFO[stage].soft }}>
              <div className="rs-label">Cue card · {STAGE_INFO[stage].label}</div>
              <ul className={`space-y-1 text-lg ${lang === 'hi' ? 'hi' : ''}`}>
                {STAGE_CUES[stage][lang].map((c) => (
                  <li key={c}>• {c}</li>
                ))}
              </ul>
              <TryButton className="mt-4" onClick={() => tryLine(STAGE_CUES[stage][lang].join('. '))} />
            </div>
          )}

          {/* Quick tools */}
          <div className="rs-card space-y-5 p-5">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={fractionate} disabled={!working || !!r.lift || r.paused}>
                <Repeat className="h-4 w-4" />
                {r.lift ? `Brightened · deeper in ${Math.max(0, Math.ceil((r.lift.until - (r.pausedAt ?? nowMs)) / 1000))} s` : 'Fractionate'}
              </Button>
              <Button variant="secondary" onClick={signalSeen}>
                <ThumbsUp className="h-4 w-4" /> Signal received
              </Button>
              <span className="self-center text-xs text-muted">
                Fractionation brightens the scene for {LIFT_S} s, then takes it {dial(LIFT_GAIN)} deeper. Cycles so far: {r.counts.fraction}.
              </span>
            </div>

            <div>
              <div className="rs-label">Kinesthetic{r.haptics ? ' · pulses the client’s phone (Android)' : ''}</div>
              <div className="flex flex-wrap gap-2">
                {KINESTHETIC.map((k) => (
                  <Button key={k.key} size="sm" variant="quiet" onClick={() => kinesthetic(k)}>
                    {k.label}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <div className="rs-label">Senses</div>
              <div className="flex flex-wrap gap-2">
                {SENSES.map((k) => {
                  const idle = working && r.elapsed - r.senseLast[k.key] > SENSE_NUDGE_S
                  return (
                    <button
                      key={k.key}
                      onClick={() => sense(k)}
                      className={`h-9 rounded-full border px-4 text-[12.5px] font-bold transition ${idle ? 'border-alert bg-[#f3e6cc]' : 'border-line bg-sand hover:bg-lime'}`}
                      title={idle ? 'Not used for 5 minutes' : undefined}
                    >
                      {k.label}
                      {idle && <span className="ml-1.5 font-normal text-muted">· not used for {Math.floor((r.elapsed - r.senseLast[k.key]) / 60)} min</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="rs-label">
                Subconscious window {stage === 'deep' ? <span className="ml-1 rounded-full bg-deep px-2 py-0.5 text-white">open: Deep</span> : '· opens at Deep (7 or more)'}
              </div>
              <div className="flex flex-wrap gap-2">
                {IMAGERY.map((k) => (
                  <button
                    key={k.key}
                    onClick={() => imagery(k)}
                    disabled={r.grounding}
                    className={`h-9 rounded-full border px-4 text-[12.5px] font-bold transition disabled:opacity-40 ${
                      stage === 'deep' ? 'border-deep bg-[#e0e3f3] text-deep shadow-[0_0_0_3px_rgba(61,74,138,0.12)] hover:bg-deep hover:text-white' : 'border-line bg-surface text-muted'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              {r.imageryEarly > nowMs && (
                <p className="mt-2 text-xs text-muted">Noted: used before Deep (dial {dial(shown)}). Imagery usually lands better at 7 or more.</p>
              )}
            </div>
          </div>

          <Teleprompter
            initial={setup.script}
            running={!r.paused && !r.grounding}
            onScript={onScript}
            onFinish={(sc) => log.current.log('script-end', { key: sc.key, title: sc.title })}
          />
          <details open className="rs-card p-5">
            <summary className="cursor-pointer font-semibold">Advanced</summary>
            <div className="mt-5 grid gap-8 2xl:grid-cols-2">
              <div className="space-y-5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={r.autopilot}
                    onChange={(e) => {
                      r.autopilot = e.target.checked
                      log.current.log('autopilot', { on: r.autopilot })
                      tick()
                    }}
                  />
                  Autopilot: move through the plan on its own
                </label>
                <div>
                  <div className="rs-label">Depth dial: {dial(r.depth)} of 10</div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(r.depth)}
                    disabled={stage === 'return' || !!r.lift}
                    onChange={(e) => {
                      r.depth = Number(e.target.value)
                      const st = stageForDepth(r.depth)
                      if (STAGES.indexOf(st) !== r.stageIdx && stage !== 'return') {
                        r.stageIdx = STAGES.indexOf(st)
                        r.stageStart = r.elapsed
                        r.breathEpoch = Date.now()
                        log.current.log('stage', { stage: st, why: 'dial' })
                      }
                      tick()
                    }}
                    onPointerUp={() => log.current.log('depth', { depth: Math.round(r.depth), dial: dial(r.depth) })}
                    className="w-full accent-[#0b0b0b]"
                    aria-label="Depth dial"
                  />
                  <div className="flex justify-between text-xs text-faint">
                    {Array.from({ length: 11 }, (_, i) => (
                      <span key={i}>{i}</span>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs text-muted">
                    <span>Alert (beta)</span>
                    <span>Relaxed (alpha)</span>
                    <span>Deep (theta)</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={r.breathOn}
                      onChange={(e) => {
                        r.breathOn = e.target.checked
                        tick()
                      }}
                    />
                    Breath pacer on the client screen
                  </label>
                  {r.breathOn && (
                    <div className="flex flex-wrap items-center gap-2 pl-6 text-sm">
                      <select
                        className="rs-field w-auto py-1.5 text-sm"
                        value={r.breathPlan.mode}
                        onChange={(e) => {
                          r.breathPlan = { ...r.breathPlan, mode: e.target.value as BreathMode }
                          log.current.log('breath', { what: e.target.value === 'sigh' ? 'cyclic sighing' : 'even' })
                          tick()
                        }}
                        aria-label="Breath pattern"
                      >
                        <option value="even">Slow, even</option>
                        <option value="sigh">Cyclic sighing</option>
                      </select>
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => {
                          r.breathPlan = rampTo(r.breathPlan, TARGET_BPM, 120)
                          log.current.log('breath', { what: `glide to ${TARGET_BPM} a minute` })
                          tick()
                        }}
                      >
                        Glide to {TARGET_BPM}/min
                      </Button>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={r.haptics}
                          onChange={(e) => {
                            r.haptics = e.target.checked
                            tick()
                          }}
                        />
                        Vibrate (Android)
                      </label>
                    </div>
                  )}
                </div>
                <div>
                  <div className="rs-label">Sound mixer</div>
                  <Mixer
                    levels={levels}
                    scene={r.scene}
                    onChange={(layer: Layer, v: number) => {
                      const next = { ...levels, [layer]: v }
                      setLevels(next)
                      ambient.current?.setLevels({ [layer]: v }, 0.15)
                      push() // to the client's device at once, not on the next clock tick
                    }}
                  />
                </div>
                <Button variant="secondary" onClick={() => finish('ended early')}>
                  End session now
                </Button>
              </div>
              <BackdropPicker
                backdrop={r.backdrop}
                onBackdrop={(b) => {
                  r.backdrop = b
                  saveBackdrop(b)
                  log.current.log('scene', { backdrop: backdropLabel(b) })
                  tick()
                }}
                scene={r.scene}
                onScene={(scene) => {
                  r.scene = scene
                  const lv = sceneLevels(scene)
                  setLevels(lv)
                  ambient.current?.setLevels(lv, 2)
                  push()
                  log.current.log('scene', { scene })
                  tick()
                }}
              />
            </div>
          </details>
        </div>

        <div className="space-y-4">
          <ClientCameraPanel camera={camera} onAsk={askCamera} />

          <div className="rs-card overflow-hidden">
            <div className="relative aspect-video">
              <SceneView
                scene={r.scene}
                backdrop={preview}
                depth={shown / 100}
                grounding={r.grounding}
                videoEpoch={r.videoEpoch}
                paused={r.paused}
                className="absolute inset-0"
              />
              {r.breathOn && !r.grounding && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <BreathPacer plan={r.breathPlan} frozenAt={r.pausedAt} lang={lang} size={120} showWords={false} />
                </div>
              )}
              {r.fixation && !fixFaded && !r.grounding && (
                <div
                  className="rs-fixation absolute left-1/2 top-[16%] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white"
                  style={{ opacity: r.fixation.fadeStart === null ? 1 : Math.max(0, 1 - (fixClock - r.fixation.fadeStart) / (r.fixation.fadeS * 1000)) }}
                />
              )}
              <div className="absolute bottom-2 left-3 rounded-md bg-black/40 px-2 py-0.5 text-xs text-white">
                Client sees: “{r.paused && !r.grounding ? (lang === 'hi' ? 'एक पल का विराम' : 'Resting for a moment') : STAGE_INFO[stage].client[lang]}”
              </div>
            </div>
          </div>

          <VoicePanel voice={voice} onMic={setMic} onHear={setHear} onSpeak={speakToClient} speakLang={voiceLanguageFor(lang)} />

          <div className="rs-card p-4">
            <div className="mb-1 flex items-baseline justify-between">
              <span className="rs-label">Depth dial</span>
              <span className="font-display text-[28px] leading-none tabular-nums">
                {dial(shown)} <span className="text-sm text-faint">/ 10</span>
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-line">
              <div className="h-full transition-[width] duration-300" style={{ width: `${shown}%`, background: STAGE_INFO[stage].color }} />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-faint">
              <span>Alert 0–3</span>
              <span>Relaxed 4–6</span>
              <span>Deep 7–10</span>
            </div>
            <div className="mt-2 text-xs text-muted">
              {STAGE_INFO[stage].wave} (dial {STAGE_INFO[stage].dial}). A target, not a measurement: there is no EEG in this version.
            </div>
            {r.breathOn && (
              <div className="mt-3 border-t border-line pt-3 text-sm">
                Breath pacer: <b className="tabular-nums">{bpmNow.toFixed(1)}</b> a minute
                {Math.abs(bpmNow - TARGET_BPM) > 0.2 && stage !== 'return' ? ` → ${TARGET_BPM}` : ''}
                {r.breathPlan.mode === 'sigh' ? ' · cyclic sighing' : ''}
                {r.haptics ? ' · vibrates on Android' : ''}
              </div>
            )}
          </div>

          <div className="rs-card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <span className="rs-label mb-0">Eye-fixation point</span>
              <span className="text-xs text-muted">{!r.fixation ? 'off' : r.fixation.fadeStart === null ? 'showing' : fixFaded ? 'faded' : 'fading'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {!r.fixation || fixFaded ? (
                <Button size="sm" variant="quiet" onClick={() => setFixation('show')} disabled={r.grounding}>
                  <Eye className="h-4 w-4" /> Show point
                </Button>
              ) : (
                <>
                  {r.fixation.fadeStart === null && (
                    <Button size="sm" variant="secondary" onClick={() => setFixation('fade')}>
                      Eyelids heavy: fade it ({FIX_FADE_S} s)
                    </Button>
                  )}
                  <Button size="sm" variant="quiet" onClick={() => setFixation('hide')}>
                    <EyeOff className="h-4 w-4" /> Hide
                  </Button>
                </>
              )}
            </div>
            <p className="text-xs text-muted">A soft glowing point above eye level on the client screen.</p>
          </div>

          <div className="rs-card p-4">
            <div className="rs-label">Client signals</div>
            {r.signals.length === 0 ? (
              <p className="text-sm text-muted">
                On their own device the client taps for “yes” and presses and holds to ask for a pause. In the room, press “Signal received” when you see a finger signal.
              </p>
            ) : (
              <ul className="space-y-1 text-sm">
                {r.signals.map((x) => (
                  <li key={`${x.at}-${x.sig}`} className="flex justify-between">
                    <span className={x.sig === 'pause' ? 'font-semibold text-alert' : ''}>
                      {x.sig === 'yes' ? 'Yes (their device)' : x.sig === 'pause' ? 'Pause (their device)' : 'Seen in the room'}
                    </span>
                    <span className="tabular-nums text-faint">{Math.round((nowMs - x.at) / 1000)} s ago</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}

function BigButton({
  onClick,
  disabled,
  color,
  icon,
  label,
  sub,
}: {
  onClick: () => void
  disabled?: boolean
  color: string
  icon: React.ReactNode
  label: string
  sub: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-[22px] border-2 bg-surface p-4 text-center shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] active:translate-y-0 disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-none"
      style={{ borderColor: color, color }}
    >
      {icon}
      <span className="font-display text-[26px] leading-tight">{label}</span>
      <span className="text-sm text-muted">{sub}</span>
    </button>
  )
}

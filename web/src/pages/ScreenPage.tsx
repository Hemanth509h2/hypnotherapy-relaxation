import { preloadClips } from '../lib/clipCache'
import { Maximize, Mic, Play, Video, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Ambient } from '../audio/ambient'
import { BreathPacer, breathPhase } from '../components/BreathPacer'
import { SceneView, unmuteBackdropVideos } from '../components/SceneView'
import { breathAt } from '../lib/breath'
import { ClientCamera, type ClientCamStatus } from '../lib/camera'
import { isScreenCode, screenReceiver, type ClientSignal, type RtcMsg, type ScreenSource, type ScreenState, type VoiceMsg } from '../lib/screenChannel'
import { ClientVoice, type ClientVoiceStatus, type MicStatus } from '../lib/voice'
import { pickSpeakable, staadCancel, staadSpeak, type VoiceLanguage } from '../lib/voice/staadVoice'
import { STAGE_INFO } from '../lib/stages'

const COMING_BACK = {
  en: ['You are safe.', 'Open your eyes when you are ready.'],
  hi: ['आप सुरक्षित हैं।', 'जब तैयार हों, आँखें खोलिए।'],
}
const THANKS = { en: 'Thank you. Take your time.', hi: 'धन्यवाद। अपना समय लीजिए।' }
const SIGNAL_TEXT = {
  hint: { en: 'Tap anywhere for “yes”. Press and hold to pause.', hi: '“हाँ” के लिए कहीं भी टैप करें। रुकने के लिए दबाकर रखें।' },
  holding: { en: 'Keep holding to pause…', hi: 'रुकने के लिए दबाए रखें…' },
  yes: { en: 'Your therapist sees: yes', hi: 'आपके थेरेपिस्ट को दिखा: हाँ' },
  pause: { en: 'Your therapist sees: pause', hi: 'आपके थेरेपिस्ट को दिखा: रुकें' },
}
const HOLD_MS = 900
const PAUSED = { en: 'Resting for a moment', hi: 'एक पल का विराम' }
const STATUS_TEXT = {
  live: { en: 'Live', hi: 'लाइव' },
  paused: { en: 'Paused', hi: 'रुका हुआ' },
  away: { en: 'Reconnecting to your therapist…', hi: 'थेरेपिस्ट से दोबारा जुड़ रहे हैं…' },
}
/** The console disappeared without ending the session (tab closed, network lost). */
const LEFT = { en: 'The session has ended. Take your time.', hi: 'सत्र समाप्त हो गया है। अपना समय लीजिए।' }
/** How long the console may be gone (a reload, a network blip) before the session ends here. */
const CONSOLE_GRACE_MS = 30_000
const CAM_TEXT = {
  ask: { en: 'Your therapist would like to see you on camera.', hi: 'आपके थेरेपिस्ट आपको कैमरे पर देखना चाहते हैं।' },
  only: {
    en: 'Only your therapist sees it. It is not recorded, and you can turn it off at any time.',
    hi: 'इसे केवल आपके थेरेपिस्ट देखते हैं। यह रिकॉर्ड नहीं होता, और आप इसे कभी भी बंद कर सकते हैं।',
  },
  on: { en: 'Turn on camera', hi: 'कैमरा चालू करें' },
  notNow: { en: 'Not now', hi: 'अभी नहीं' },
  live: { en: 'Camera on · only your therapist sees you', hi: 'कैमरा चालू · केवल आपके थेरेपिस्ट देख रहे हैं' },
  off: { en: 'Turn off', hi: 'बंद करें' },
  denied: {
    en: 'The camera is blocked. Allow it for this site in your browser settings, then try again.',
    hi: 'कैमरा बंद है। ब्राउज़र सेटिंग में इस साइट के लिए अनुमति दें, फिर दोबारा कोशिश करें।',
  },
  error: { en: 'The camera could not start on this device.', hi: 'इस डिवाइस पर कैमरा शुरू नहीं हो सका।' },
  retry: { en: 'Try again', hi: 'दोबारा कोशिश करें' },
}

/** The client's camera, sent to the therapist only (never shown here). Asked for by
    the therapist; the client allows it with a tap and can turn it off any time. */
function useClientCamera(send: (m: RtcMsg) => void, want: boolean, room: string | undefined) {
  const sendRef = useRef(send)
  sendRef.current = send
  const [status, setStatus] = useState<ClientCamStatus>('off')
  const [dismissed, setDismissed] = useState<string | null>(null)
  const cam = useMemo(() => new ClientCamera((m) => sendRef.current(m), setStatus), [])
  const lastRoom = useRef(room)
  useEffect(() => {
    if (!want) {
      if (cam.on) cam.stop(false)
      return
    }
    // The therapist asked: start the camera straight away. The browser still shows
    // its own permission the first time, and the client keeps a visible off button.
    if (cam.on && room !== lastRoom.current) void cam.offer()
    else if (!cam.on && status === 'off') void cam.start()
    lastRoom.current = room
  }, [want, room, cam, status])
  useEffect(() => () => cam.stop(cam.on), [cam])
  return {
    status,
    handle: (m: RtcMsg) => void cam.handle(m),
    // Only surfaced when the browser blocked it, so the therapist knows to ask them.
    showAsk: want && dismissed !== room && (status === 'denied' || status === 'error'),
    live: want && status === 'on',
    start: () => void cam.start(),
    decline: () => {
      setDismissed(room ?? null)
      sendRef.current({ kind: 'rtc', id: 'declined00', bye: true })
    },
    stop: () => {
      cam.stop(true)
      setDismissed(room ?? null)
    },
  }
}

function CameraAsk({ lang, status, onStart, onDecline }: { lang: 'en' | 'hi'; status: ClientCamStatus; onStart: () => void; onDecline: () => void }) {
  return (
    <div className={`absolute bottom-20 left-1/2 z-10 w-[min(92vw,460px)] -translate-x-1/2 rounded-[22px] bg-[#ffffff]/95 p-5 text-ink shadow-[0_30px_60px_-25px_rgba(0,0,0,0.6)] backdrop-blur ${lang === 'hi' ? 'hi' : ''}`}>
      <div className="flex items-start gap-3">
        <Video className="mt-0.5 h-6 w-6 shrink-0" />
        <div>
          <p className="font-semibold">{status === 'denied' ? CAM_TEXT.denied[lang] : status === 'error' ? CAM_TEXT.error[lang] : CAM_TEXT.ask[lang]}</p>
          <p className="mt-1 text-sm text-muted">{CAM_TEXT.only[lang]}</p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onDecline} className="h-10 rounded-full border border-line px-4 text-sm font-semibold">
          {CAM_TEXT.notNow[lang]}
        </button>
        <button onClick={onStart} className="h-10 rounded-full bg-lime px-5 text-sm font-bold text-[#0b0b0b]">
          {status === 'off' ? CAM_TEXT.on[lang] : CAM_TEXT.retry[lang]}
        </button>
      </div>
    </div>
  )
}

const MIC_TEXT = {
  ask: { en: 'Your therapist would like to hear you.', hi: 'आपके थेरेपिस्ट आपको सुनना चाहते हैं।' },
  only: {
    en: 'Only your therapist hears you. It is not recorded, and you can turn it off at any time.',
    hi: 'आपको केवल आपके थेरेपिस्ट सुनते हैं। यह रिकॉर्ड नहीं होता, और आप इसे कभी भी बंद कर सकते हैं।',
  },
  on: { en: 'Turn on microphone', hi: 'माइक्रोफ़ोन चालू करें' },
  live: { en: 'Microphone on · your therapist hears you', hi: 'माइक्रोफ़ोन चालू · आपके थेरेपिस्ट सुन रहे हैं' },
  denied: {
    en: 'The microphone is blocked. Allow it for this site in your browser settings, then try again.',
    hi: 'माइक्रोफ़ोन बंद है। ब्राउज़र सेटिंग में इस साइट के लिए अनुमति दें, फिर दोबारा कोशिश करें।',
  },
  error: { en: 'The microphone could not start on this device.', hi: 'इस डिवाइस पर माइक्रोफ़ोन शुरू नहीं हो सका।' },
}

/** The therapist's voice (live mic and recorded blocks), on the client's own device
    only: a screen on the therapist's computer would echo it in the room. When the
    therapist asks (`hear`), the client may also turn on their own mic. */
function useClientVoice(send: (m: VoiceMsg) => void, want: boolean, room: string | undefined, hear: boolean) {
  const sendRef = useRef(send)
  sendRef.current = send
  const [status, setStatus] = useState<ClientVoiceStatus>('off')
  const [mic, setMic] = useState<MicStatus>('off')
  const [speaking, setSpeaking] = useState(false)
  const [video, setVideo] = useState<MediaStream | null>(null)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const voice = useMemo(() => new ClientVoice((m) => sendRef.current(m), () => soundCtx, setStatus, setMic, setSpeaking, setVideo), [])
  useEffect(() => {
    if (!want) {
      if (voice.on) voice.stop()
      return
    }
    // First connection, or the therapist's console restarted: connect again.
    void voice.start()
  }, [want, room, voice])
  // The therapist stopped listening: the mic goes off at once.
  useEffect(() => {
    if (!hear && voice.micOn) void voice.setMic(false)
  }, [hear, voice])
  // The therapist asked to hear the client: turn the mic on straight away (the browser
  // still shows its own permission the first time; the client keeps a visible off button).
  const asking = want && hear
  useEffect(() => {
    if (asking && mic === 'off') void voice.setMic(true)
  }, [asking, mic, voice])
  useEffect(() => () => voice.stop(), [voice])
  return {
    handle: (m: VoiceMsg) => void voice.handle(m),
    /** Connected to the therapist's console: its voice (recorded, live or AI) comes through. */
    linked: status === 'on',
    mic,
    /** The therapist's voice is coming through right now. */
    speaking,
    /** The therapist's own camera stream, when they are showing it. */
    video,
    // Only surfaced when the browser blocked it, so the therapist knows to ask them.
    showAsk: asking && dismissed !== room && (mic === 'denied' || mic === 'error'),
    live: asking && mic === 'on',
    start: () => void voice.setMic(true),
    decline: () => setDismissed(room ?? null),
    stop: () => {
      void voice.setMic(false)
      setDismissed(room ?? null)
    },
  }
}

function MicAsk({ lang, status, onStart, onDecline }: { lang: 'en' | 'hi'; status: MicStatus; onStart: () => void; onDecline: () => void }) {
  return (
    <div className={`absolute bottom-20 left-1/2 z-10 w-[min(92vw,460px)] -translate-x-1/2 rounded-[22px] bg-[#ffffff]/95 p-5 text-ink shadow-[0_30px_60px_-25px_rgba(0,0,0,0.6)] backdrop-blur ${lang === 'hi' ? 'hi' : ''}`}>
      <div className="flex items-start gap-3">
        <Mic className="mt-0.5 h-6 w-6 shrink-0" />
        <div>
          <p className="font-semibold">{status === 'denied' ? MIC_TEXT.denied[lang] : status === 'error' ? MIC_TEXT.error[lang] : MIC_TEXT.ask[lang]}</p>
          <p className="mt-1 text-sm text-muted">{MIC_TEXT.only[lang]}</p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onDecline} className="h-10 rounded-full border border-line px-4 text-sm font-semibold">
          {CAM_TEXT.notNow[lang]}
        </button>
        <button onClick={onStart} className="h-10 rounded-full bg-lime px-5 text-sm font-bold text-[#0b0b0b]">
          {status === 'off' ? MIC_TEXT.on[lang] : CAM_TEXT.retry[lang]}
        </button>
      </div>
    </div>
  )
}

/* Phone vibration (Android browsers; iPhones and computers have none, so these do nothing there). */
const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
function vibrate(p: number | number[]) {
  if (canVibrate && document.visibilityState === 'visible') {
    try {
      navigator.vibrate(p)
    } catch {}
  }
}

/** A short buzz at the start of each out-breath, and a slow pulse for body prompts. */
function useHaptics(s: ScreenState | null, enabled: boolean) {
  const live = useRef(s)
  live.current = s
  const lastPulse = useRef<number>(Date.now())
  useEffect(() => {
    if (!enabled || !canVibrate) return
    let prev = ''
    const id = setInterval(() => {
      const st = live.current
      if (!st || !st.haptics || st.ended || st.grounding || !st.running || !st.breathOn) {
        prev = ''
        return
      }
      const phase = st.breathPlan ? breathAt(st.breathPlan).phase : breathPhase(st.breath, st.breathEpoch).phase
      if (phase === 'out' && prev && prev !== 'out') vibrate(70)
      prev = phase
    }, 80)
    return () => clearInterval(id)
  }, [enabled])
  // Body prompt: two slow pulses. Only fresh ones (a reconnect resends the old state).
  const pulseAt = s?.pulse?.at
  useEffect(() => {
    if (!enabled || !pulseAt || !live.current?.haptics) return
    if (pulseAt <= lastPulse.current || Date.now() - pulseAt > 5000) return
    lastPulse.current = pulseAt
    vibrate([350, 250, 350, 250, 500])
  }, [pulseAt, enabled])
}

/** The eye-fixation point: a soft glow a little above eye level. It fades out
    slowly when the therapist suggests the eyelids are growing heavy. */
function FixationPoint({ fix }: { fix: { fadeStart: number | null; fadeS: number } }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (fix.fadeStart === null) return
    let raf = 0
    const tick = () => {
      setNow(Date.now())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [fix.fadeStart])
  const o = fix.fadeStart === null ? 1 : Math.max(0, 1 - (now - fix.fadeStart) / (fix.fadeS * 1000))
  if (o <= 0) return null
  return (
    <div className="pointer-events-none absolute left-1/2 top-[16%] -translate-x-1/2" style={{ opacity: o }} aria-hidden>
      <div className="rs-fixation h-5 w-5 rounded-full bg-white" />
    </div>
  )
}

/** On the client's own device: tap anywhere for "yes", press and hold to pause. */
function SignalLayer({ lang, onSignal }: { lang: 'en' | 'hi'; onSignal: (sig: ClientSignal) => void }) {
  const [hint, setHint] = useState(true)
  const [holding, setHolding] = useState(false)
  const [sent, setSent] = useState<ClientSignal | null>(null)
  const down = useRef<{ id: number; timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null)
  const sentTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 10_000)
    return () => {
      clearTimeout(t)
      clearTimeout(sentTimer.current)
      if (down.current) clearTimeout(down.current.timer)
    }
  }, [])
  const fire = (sig: ClientSignal) => {
    onSignal(sig)
    vibrate(40)
    setHint(false)
    setSent(sig)
    clearTimeout(sentTimer.current)
    sentTimer.current = setTimeout(() => setSent(null), 2500)
  }
  const cancel = () => {
    if (down.current) clearTimeout(down.current.timer)
    down.current = null
    setHolding(false)
  }
  return (
    <>
      <div
        className="absolute inset-0 touch-none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          cancel()
          const d = {
            id: e.pointerId,
            fired: false,
            timer: setTimeout(() => {
              d.fired = true
              setHolding(false)
              fire('pause')
            }, HOLD_MS),
          }
          down.current = d
          setHolding(true)
        }}
        onPointerUp={(e) => {
          const d = down.current
          // Only a press that started here counts (not the tap that dismissed "Tap to begin").
          if (!d || d.id !== e.pointerId) return
          clearTimeout(d.timer)
          down.current = null
          setHolding(false)
          if (!d.fired) fire('yes')
        }}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
      />
      {(hint || holding || sent) && (
        <div
          className={`pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-black/45 px-5 py-2 text-center text-base text-white/90 ${lang === 'hi' ? 'hi' : ''}`}
        >
          {holding ? SIGNAL_TEXT.holding[lang] : sent ? SIGNAL_TEXT[sent][lang] : SIGNAL_TEXT.hint[lang]}
        </div>
      )}
    </>
  )
}

/* Browsers allow full screen and sound only after a tap or click on the page itself,
   so the screen asks for one tap. That single tap turns on full screen, allows
   sound for the rest of the visit, and keeps the device from going to sleep. */
let begun = false
let soundCtx: AudioContext | null = null

function enterFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
  if (document.fullscreenElement) return
  try {
    if (el.requestFullscreen) void el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
    else el.webkitRequestFullscreen?.() // older Safari
  } catch {
    /* not available (iPhone): the page still fills the screen */
  }
}

let wakeLock: { release(): Promise<void> } | null = null
async function keepAwake() {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }
    if (nav.wakeLock && document.visibilityState === 'visible') wakeLock = await nav.wakeLock.request('screen')
  } catch {
    /* not supported */
  }
}

function beginOnTap() {
  begun = true
  enterFullscreen()
  // Creating the audio context inside the tap is what unlocks sound for this page;
  // it is kept for the nature sound.
  try {
    soundCtx ??= new AudioContext()
    void soundCtx.resume()
  } catch {}
  unmuteBackdropVideos()
  void keepAwake()
}

/** Nature sound and video level while the therapist's voice comes through. */
const VOICE_DUCK = 0.3

/** On another device, play the console's nature-sound mix here too, following its
    changes (mixer, depth, the dip while the therapist speaks, grounding). A screen on
    the therapist's own computer stays silent: the console already plays it there. */
function useNatureSound(s: ScreenState | null, enabled: boolean, speaking: boolean) {
  const amb = useRef<Ambient | null>(null)
  const lastLevels = useRef('')
  const lastDepth = useRef(-1)
  const lastGround = useRef(false)
  useEffect(() => {
    const sound = s?.sound
    if (!enabled || !s || !sound || s.ended || !soundCtx) {
      if (amb.current) {
        amb.current.stop(s?.ended ? 2.5 : 0.8)
        amb.current = null
        lastLevels.current = ''
        lastDepth.current = -1
      }
      return
    }
    const levels = JSON.stringify(sound.levels)
    if (!amb.current) {
      amb.current = new Ambient(soundCtx, soundCtx.destination, sound.levels)
      amb.current.setDepth(s.depth, undefined, 0.5)
      lastLevels.current = levels
    } else if (levels !== lastLevels.current) {
      amb.current.setLevels(sound.levels, 0.2)
      lastLevels.current = levels
    }
    // Only when depth moves: re-applying it with the slow glide would delay other changes.
    if (Math.abs(s.depth - lastDepth.current) > 0.003 || s.grounding !== lastGround.current) {
      amb.current.setDepth(s.depth, undefined, s.grounding ? 0.8 : 2.5)
      lastDepth.current = s.depth
      lastGround.current = s.grounding
    }
    // While the therapist's voice comes through, the nature sound steps back.
    const duck = s.running === false ? 0 : Math.min(sound.duck, speaking ? VOICE_DUCK : 1)
    amb.current.duck(duck, undefined, s.running === false ? 0.3 : speaking ? 0.08 : duck < 1 ? 0.06 : 0.5)
  }, [s, enabled, speaking])
  useEffect(
    () => () => {
      amb.current?.stop(0.5)
      amb.current = null
    },
    [],
  )
}

function TapToBegin({ onBegin, overlay = false }: { onBegin: () => void; overlay?: boolean }) {
  return (
    <button
      type="button"
      autoFocus
      onClick={onBegin}
      className={`flex flex-col items-center gap-4 text-white outline-none ${overlay ? 'absolute inset-0 z-20 justify-center bg-black/55' : ''}`}
    >
      <span className="relative flex h-24 w-24 items-center justify-center">
        <span className="rs-ripple absolute inset-0 rounded-full border border-lime/50" />
        <span className="rs-ripple absolute inset-0 rounded-full border border-lime/35 [animation-delay:3.5s]" />
        <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-lime text-[#0b0b0b] shadow-[0_0_0_12px_rgba(198,244,58,0.18)] transition hover:scale-105">
          <Play className="ml-1 h-10 w-10" />
        </span>
      </span>
      <span className="font-display text-[34px] leading-tight">Tap to begin</span>
      <span className="text-sm text-white/60">Full screen, with sound</span>
    </button>
  )
}

/** The client's view: no controls, no therapist information, no brainwave names. */
export function ScreenPage() {
  const params = useParams()
  const code = (params.code || '').toUpperCase()
  const validCode = isScreenCode(code) ? code : undefined
  const [s, setS] = useState<ScreenState | null>(null)
  const [source, setSource] = useState<ScreenSource>('local')
  const [relayUp, setRelayUp] = useState(false)
  const [consoleOn, setConsoleOn] = useState(true)
  const [chrome, setChrome] = useState(true)
  const [soundBlocked, setSoundBlocked] = useState(false)
  const [ready, setReady] = useState(begun)
  const [isFull, setIsFull] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const on = () => setIsFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const canFull = typeof document.documentElement.requestFullscreen === 'function'
  const begin = useCallback(() => {
    beginOnTap()
    setReady(true)
    setSoundBlocked(false)
  }, [])
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const receiver = useRef<ReturnType<typeof screenReceiver> | null>(null)
  const onRtc = useRef<(m: RtcMsg) => void>(() => {})
  const onVoice = useRef<(m: VoiceMsg) => void>(() => {})

  useEffect(() => {
    document.title = 'Relax'
    const r = screenReceiver(
      (st, src) => {
        setS(st)
        setSource(src)
      },
      validCode,
      setRelayUp,
      (m) => onRtc.current(m),
      (m) => onVoice.current(m),
      setConsoleOn,
    )
    receiver.current = r
    return () => {
      receiver.current = null
      r()
    }
  }, [validCode])
  const sendSignal = useCallback((sig: ClientSignal) => receiver.current?.signal(sig), [])

  // Show the full-screen button briefly when the mouse moves, then hide it.
  useEffect(() => {
    const show = () => {
      setChrome(true)
      clearTimeout(hideTimer.current)
      hideTimer.current = setTimeout(() => setChrome(false), 2500)
    }
    show()
    window.addEventListener('mousemove', show)
    return () => window.removeEventListener('mousemove', show)
  }, [])

  // The console has been gone a while without ending the session: end it here, so
  // the client isn't left with a frozen session. It comes back if the console does.
  const [lost, setLost] = useState(false)
  useEffect(() => {
    if (consoleOn) {
      setLost(false)
      return
    }
    const t = setTimeout(() => setLost(true), CONSOLE_GRACE_MS)
    return () => clearTimeout(t)
  }, [consoleOn])
  const left = !!s && lost && !s.ended
  const view = useMemo(() => (s && left ? { ...s, ended: true, running: false } : s), [s, left])

  const onSoundBlocked = useCallback((b: boolean) => setSoundBlocked(b), [])
  const voice = useClientVoice((m) => receiver.current?.voice(m), ready && source === 'remote' && !!view?.voice && !view?.ended, view?.voice?.room, !!view?.voice?.hear)
  onVoice.current = voice.handle

  // Fetch the next steps' clips ahead, so each starts the moment its step does.
  const preloadKey = view?.preload?.join('|') ?? ''
  useEffect(() => {
    if (preloadKey && !view?.ended) preloadClips(preloadKey.split('|'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preloadKey])

  // Speak the line the console sent (TTS), on the client's own device. Each line has
  // a fresh id so it is said once; the nature sound and video dip while it speaks.
  const [ttsSpeaking, setTtsSpeaking] = useState(false)
  const lastSpokenId = useRef<string | null>(null)
  useEffect(() => {
    if (!(ready && source === 'remote')) return
    const sp = view?.speak
    const id = sp?.id ?? null
    if (id === lastSpokenId.current) return
    const had = lastSpokenId.current
    lastSpokenId.current = id
    if (!sp) {
      // The console moved on (new step, pause, grounding): stop the old line now.
      if (had) {
        staadCancel()
        setTtsSpeaking(false)
      }
      return
    }
    if (view?.ended) return
    // A new step's words replace the line before instead of waiting behind it.
    if (sp.interrupt) staadCancel()
    setTtsSpeaking(true)
    // The console's AI voice is saying it and the sound comes over the voice link:
    // nothing to do here (no model on this device, and no second voice).
    if (sp.viaVoice && voice.linked) {
      setTtsSpeaking(false)
      return
    }
    // Say the first version of the line this device has a voice for.
    const line = pickSpeakable([{ text: sp.text, lang: sp.lang }, ...(sp.alt ?? [])])
    staadSpeak({ text: line.text, language: line.lang as VoiceLanguage, type: 'instruction', onEnd: () => setTtsSpeaking(false) })
  }, [view?.speak, view?.ended, ready, source])
  // Stop speaking when the session ends or the screen closes.
  useEffect(() => {
    if (view?.ended) {
      staadCancel()
      setTtsSpeaking(false)
    }
  }, [view?.ended])
  useEffect(() => () => staadCancel(), [])

  // The therapist is speaking if their voice is coming through or a TTS line is playing.
  const speaking = voice.speaking || ttsSpeaking
  useNatureSound(view, ready && source === 'remote', speaking)
  useHaptics(view, ready && source === 'remote')
  // Camera only from the client's own device (never the screen on the therapist's computer).
  const camera = useClientCamera((m) => receiver.current?.rtc(m), ready && source === 'remote' && !!view?.camera?.want && !view?.ended, view?.camera?.room)
  onRtc.current = camera.handle

  // The screen-awake lock is dropped when the tab is hidden; take it again on return.
  useEffect(() => {
    const again = () => {
      if (begun && document.visibilityState === 'visible') {
        void keepAwake()
        void soundCtx?.resume() // some devices suspend audio in the background
      }
    }
    document.addEventListener('visibilitychange', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      void wakeLock?.release().catch(() => {})
    }
  }, [])

  if (!s)
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-3 overflow-hidden bg-[#0e120f] bg-[radial-gradient(800px_500px_at_50%_-10%,rgba(198,244,58,0.12),transparent_65%),radial-gradient(700px_600px_at_0%_110%,rgba(120,170,160,0.12),transparent_60%)] p-8 text-center text-white/80">
        <div className="absolute left-6 top-6 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ffffff]">
            <img src="/staad-emblem.svg" alt="" width={20} height={20} />
          </span>
          <span className="text-[13px] font-extrabold tracking-[0.18em] text-white/80">STAAD</span>
          <span className="font-display text-[13px] italic text-white/45">Relaxation</span>
        </div>
        {validCode && !ready ? (
          <>
            <TapToBegin onBegin={begin} />
            <p className="mt-4 max-w-md text-sm text-white/50">
              {relayUp ? 'Connected.' : 'Connecting…'} Turn your device’s volume up, then tap. The session starts when your therapist begins.
            </p>
          </>
        ) : validCode ? (
          <>
            <div className="h-16 w-16 animate-pulse rounded-full border-2 border-lime/70" />
            <p className="text-xl">Waiting for the session to start…</p>
            <p className="max-w-md text-sm text-white/50">
              {relayUp ? 'Connected. The screen starts when your therapist begins the session.' : 'Connecting…'}
            </p>
          </>
        ) : (
          <CodeEntry badCode={!!params.code} />
        )}
      </div>
    )

  const v = view ?? s
  const lang = v.lang
  return (
    <div className={`fixed inset-0 select-none ${chrome ? '' : 'cursor-none'}`}>
      <SceneView
        scene={v.scene}
        backdrop={v.backdrop}
        depth={v.depth}
        grounding={v.grounding}
        videoVolume={v.ended ? 0 : v.videoVolume * (speaking ? VOICE_DUCK : 1)}
        videoEpoch={v.videoEpoch}
        // Once the session ends nothing moves or sounds: the picture holds still.
        paused={v.running === false || !!v.ended}
        onSoundBlocked={onSoundBlocked}
        className="absolute inset-0"
      />

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {v.ended ? (
          <p className={`rounded-[22px] bg-black/30 px-8 py-5 font-display text-3xl text-white ${lang === 'hi' ? 'hi' : ''}`}>{left ? LEFT[lang] : THANKS[lang]}</p>
        ) : v.grounding ? (
          <div className={`space-y-2 rounded-[22px] bg-black/30 px-10 py-8 text-center text-white ${lang === 'hi' ? 'hi' : ''}`}>
            {COMING_BACK[lang].map((l) => (
              <p key={l} className="text-4xl">{l}</p>
            ))}
          </div>
        ) : (
          v.breathOn && (
            <BreathPacer
              plan={v.breathPlan ?? undefined}
              pattern={v.breath}
              epoch={v.breathEpoch}
              frozenAt={v.running === false ? (v.pausedAt ?? Date.now()) : null}
              lang={lang}
              size={Math.min(360, window.innerHeight * 0.45)}
            />
          )
        )}
      </div>

      {v.fixation && !v.ended && !v.grounding && <FixationPoint fix={v.fixation} />}

      {/* Signals only from the client's own device; the screen on the therapist's computer sends none. */}
      {ready && source === 'remote' && v.signals && !v.ended && <SignalLayer lang={lang} onSignal={sendSignal} />}

      {!v.ended && (
        <div className={`absolute bottom-6 left-0 right-0 text-center text-lg tracking-wide text-white/80 ${lang === 'hi' ? 'hi' : ''}`} style={{ textShadow: '0 1px 8px rgba(0,0,0,0.5)' }}>
          {v.running === false && !v.grounding ? PAUSED[lang] : STAGE_INFO[v.stage].client[lang]}
        </div>
      )}

      {camera.showAsk && <CameraAsk lang={lang} status={camera.status} onStart={camera.start} onDecline={camera.decline} />}
      {/* One question at a time: the camera's first, if both are asked. */}
      {voice.showAsk && !camera.showAsk && <MicAsk lang={lang} status={voice.mic} onStart={voice.start} onDecline={voice.decline} />}
      {voice.live && (
        <div
          className={`absolute left-4 z-10 flex items-center gap-3 rounded-full bg-black/55 py-1.5 pr-1.5 pl-4 text-sm text-white ${camera.live ? 'top-16' : 'top-4'} ${lang === 'hi' ? 'hi' : ''}`}
        >
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {MIC_TEXT.live[lang]}
          <button onClick={voice.stop} className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink">
            {CAM_TEXT.off[lang]}
          </button>
        </div>
      )}
      {camera.live && (
        <div className={`absolute top-4 left-4 z-10 flex items-center gap-3 rounded-full bg-black/55 py-1.5 pr-1.5 pl-4 text-sm text-white ${lang === 'hi' ? 'hi' : ''}`}>
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {CAM_TEXT.live[lang]}
          <button onClick={camera.stop} className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink">
            {CAM_TEXT.off[lang]}
          </button>
        </div>
      )}

      {!v.ended && voice.video && v.voice?.video && <TherapistVideo stream={voice.video} show={!!v.voice.talking} />}

      {!v.ended && <LiveBadge lang={lang} on={consoleOn} paused={v.running === false} below={chrome} />}

      {!ready && <TapToBegin onBegin={begin} overlay />}

      {/* Left full screen (Esc, or switched away): offer the way back, without hiding it. */}
      {ready && canFull && !isFull && !v.ended && (
        <button
          onClick={enterFullscreen}
          className="absolute bottom-16 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 px-5 py-2.5 font-semibold text-ink shadow-lg"
        >
          <Maximize className="h-5 w-5" /> Back to full screen
        </button>
      )}

      {ready && soundBlocked && (
        <button
          onClick={() => {
            unmuteBackdropVideos()
            setSoundBlocked(false)
          }}
          className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/90 px-5 py-2.5 font-semibold text-ink shadow-lg"
        >
          <Volume2 className="h-5 w-5" /> Click to turn on the video sound
        </button>
      )}

      {chrome && (
        <button
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
          className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm text-white hover:bg-black/60"
        >
          <Maximize className="h-4 w-4" /> Full screen
        </button>
      )}
    </div>
  )
}

/** The therapist's own camera, popping up in the middle of the client's screen
    while the therapist speaks live. Muted (their voice comes on the audio track
    already). Kept mounted so it appears at once and fades in and out. */
function TherapistVideo({ stream, show }: { stream: MediaStream; show: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = stream
    void v.play().catch(() => {})
  }, [stream])
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6" aria-hidden={!show}>
      <div
        className={`w-[min(72vw,560px)] overflow-hidden rounded-[26px] border border-white/15 bg-black shadow-2xl transition duration-300 ease-out ${
          show ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
      >
        <video ref={ref} autoPlay playsInline muted className="aspect-[4/3] w-full -scale-x-100 object-cover" />
      </div>
    </div>
  )
}

/** Whether the session is live: the therapist's console is connected and running. */
function LiveBadge({ lang, on, paused, below }: { lang: 'en' | 'hi'; on: boolean; paused: boolean; below: boolean }) {
  const [text, dot] = !on
    ? [STATUS_TEXT.away, 'bg-amber-400 animate-pulse']
    : paused
      ? [STATUS_TEXT.paused, 'bg-amber-400']
      : [STATUS_TEXT.live, 'bg-emerald-400']
  return (
    <div
      role="status"
      className={`pointer-events-none absolute right-4 z-10 flex items-center gap-2 rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-white/80 transition-[top] ${below ? 'top-16' : 'top-4'} ${lang === 'hi' ? 'hi' : ''}`}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {text[lang]}
    </div>
  )
}

/** Opened without a link: the client types the code their therapist gave them. */
function CodeEntry({ badCode }: { badCode: boolean }) {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return (
    <form
      className="mt-2 flex flex-col items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (isScreenCode(clean)) {
          beginOnTap() // this press counts as the tap
          navigate(`/screen/${clean}`)
        }
      }}
    >
      <h1 className="font-display text-[34px] leading-tight text-white">Welcome</h1>
      <p className="max-w-md text-sm text-white/55">
        {badCode ? 'That link is not complete. ' : ''}Enter the 8-letter code from your therapist, or open the link they sent you.
      </p>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={12}
        autoFocus
        aria-label="Screen code"
        placeholder="ABCD2345"
        className="mt-2 h-14 w-64 rounded-2xl border border-white/15 bg-white/[0.07] text-center font-mono text-xl tracking-[0.3em] text-white outline-none transition placeholder:text-white/25 focus:border-lime focus:bg-white/10"
      />
      <button
        type="submit"
        disabled={!isScreenCode(clean)}
        className="h-12 w-64 rounded-full bg-lime px-6 font-extrabold text-[#0b0b0b] shadow-[0_14px_30px_-14px_rgba(198,244,58,0.7)] transition hover:-translate-y-0.5 disabled:opacity-35 disabled:shadow-none"
      >
        Open the screen
      </button>
    </form>
  )
}

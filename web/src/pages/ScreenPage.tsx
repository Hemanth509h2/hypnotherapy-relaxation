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
    // The therapist's console restarted: connect again.
    if (cam.on && room !== lastRoom.current) void cam.offer()
    lastRoom.current = room
  }, [want, room, cam])
  useEffect(() => () => cam.stop(cam.on), [cam])
  return {
    status,
    handle: (m: RtcMsg) => void cam.handle(m),
    showAsk: want && dismissed !== room && (status === 'off' || status === 'denied' || status === 'error'),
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
    <div className={`absolute bottom-20 left-1/2 z-10 w-[min(92vw,460px)] -translate-x-1/2 rounded-[28px] bg-white/95 p-5 text-ink shadow-xl ${lang === 'hi' ? 'hi' : ''}`}>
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
  const [, setStatus] = useState<ClientVoiceStatus>('off')
  const [mic, setMic] = useState<MicStatus>('off')
  const [dismissed, setDismissed] = useState<string | null>(null)
  const voice = useMemo(() => new ClientVoice((m) => sendRef.current(m), () => soundCtx, setStatus, setMic), [])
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
  useEffect(() => () => voice.stop(), [voice])
  const asking = want && hear
  return {
    handle: (m: VoiceMsg) => void voice.handle(m),
    mic,
    showAsk: asking && dismissed !== room && (mic === 'off' || mic === 'denied' || mic === 'error'),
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
    <div className={`absolute bottom-20 left-1/2 z-10 w-[min(92vw,460px)] -translate-x-1/2 rounded-[28px] bg-white/95 p-5 text-ink shadow-xl ${lang === 'hi' ? 'hi' : ''}`}>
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

/** On another device, play the console's nature-sound mix here too, following its
    changes (mixer, depth, the dip while the therapist speaks, grounding). A screen on
    the therapist's own computer stays silent: the console already plays it there. */
function useNatureSound(s: ScreenState | null, enabled: boolean) {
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
    const duck = s.running === false ? 0 : sound.duck
    amb.current.duck(duck, undefined, duck < 1 ? (s.running === false ? 0.3 : 0.06) : 0.25)
  }, [s, enabled])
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
      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-lime text-[#0b0b0b] shadow-[0_0_0_12px_rgba(198,244,58,0.18)] transition hover:scale-105">
        <Play className="ml-1 h-10 w-10" />
      </span>
      <span className="font-display text-2xl">Tap to begin</span>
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

  const onSoundBlocked = useCallback((b: boolean) => setSoundBlocked(b), [])
  useNatureSound(s, ready && source === 'remote')
  useHaptics(s, ready && source === 'remote')
  // Camera only from the client's own device (never the screen on the therapist's computer).
  const camera = useClientCamera((m) => receiver.current?.rtc(m), ready && source === 'remote' && !!s?.camera?.want && !s?.ended, s?.camera?.room)
  onRtc.current = camera.handle
  const voice = useClientVoice((m) => receiver.current?.voice(m), ready && source === 'remote' && !!s?.voice && !s?.ended, s?.voice?.room, !!s?.voice?.hear)
  onVoice.current = voice.handle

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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0b0b0b] p-8 text-center text-white/80">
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

  const lang = s.lang
  return (
    <div className={`fixed inset-0 select-none ${chrome ? '' : 'cursor-none'}`}>
      <SceneView
        scene={s.scene}
        backdrop={s.backdrop}
        depth={s.depth}
        grounding={s.grounding}
        videoVolume={s.ended ? 0 : s.videoVolume}
        videoEpoch={s.videoEpoch}
        paused={s.running === false && !s.ended}
        onSoundBlocked={onSoundBlocked}
        className="absolute inset-0"
      />

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {s.ended ? (
          <p className={`rounded-[28px] bg-black/30 px-8 py-5 text-3xl text-white ${lang === 'hi' ? 'hi' : ''}`}>{THANKS[lang]}</p>
        ) : s.grounding ? (
          <div className={`space-y-2 rounded-[32px] bg-black/30 px-10 py-8 text-center text-white ${lang === 'hi' ? 'hi' : ''}`}>
            {COMING_BACK[lang].map((l) => (
              <p key={l} className="text-4xl">{l}</p>
            ))}
          </div>
        ) : (
          s.breathOn && (
            <BreathPacer
              plan={s.breathPlan ?? undefined}
              pattern={s.breath}
              epoch={s.breathEpoch}
              frozenAt={s.running === false ? (s.pausedAt ?? Date.now()) : null}
              lang={lang}
              size={Math.min(360, window.innerHeight * 0.45)}
            />
          )
        )}
      </div>

      {s.fixation && !s.ended && !s.grounding && <FixationPoint fix={s.fixation} />}

      {/* Signals only from the client's own device; the screen on the therapist's computer sends none. */}
      {ready && source === 'remote' && s.signals && !s.ended && <SignalLayer lang={lang} onSignal={sendSignal} />}

      {!s.ended && (
        <div className={`absolute bottom-6 left-0 right-0 text-center text-lg tracking-wide text-white/80 ${lang === 'hi' ? 'hi' : ''}`} style={{ textShadow: '0 1px 8px rgba(0,0,0,0.5)' }}>
          {s.running === false && !s.grounding ? PAUSED[lang] : STAGE_INFO[s.stage].client[lang]}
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

      {!ready && <TapToBegin onBegin={begin} overlay />}

      {/* Left full screen (Esc, or switched away): offer the way back, without hiding it. */}
      {ready && canFull && !isFull && !s.ended && (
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
      <p className="max-w-md text-sm text-white/50">
        {badCode ? 'That link is not complete. ' : ''}Enter the 8-letter code from your therapist, or open the link they sent you.
      </p>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={12}
        autoFocus
        aria-label="Screen code"
        placeholder="ABCD2345"
        className="h-12 w-56 rounded-full border border-white/20 bg-white/10 text-center font-display text-xl tracking-[0.25em] text-white outline-none focus:border-lime"
      />
      <button
        type="submit"
        disabled={!isScreenCode(clean)}
        className="h-11 rounded-full bg-lime px-6 font-bold text-[#0b0b0b] disabled:opacity-40"
      >
        Open the screen
      </button>
    </form>
  )
}

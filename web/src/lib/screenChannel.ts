/* The client screen shows the nature video or scene and the breath pacer.

   It works two ways at once:
   - Same computer (a second display, or a window shared on a call): a
     BroadcastChannel between windows of the same browser.
   - Any other device (the client's laptop or a TV): the link /screen/<code>. The
     console and the screens connect to a relay on the server (a Durable Object)
     by WebSocket. Only the screen state travels: no names or notes.

   Each browser keeps its own link (code) and a private key that lets only this
   console drive it. "New link" makes a fresh one, so an old link stops working. */
import type { Levels } from '../audio/ambient'
import type { Backdrop } from './backdrop'
import type { BreathPlan } from './breath'
import { syncClock, toLocalTime, toServerTime } from './clock'
import type { BreathPattern, Lang, Stage } from './stages'

/** One spoken line in one language. `alt` lists the same line in other languages,
    for a device with no voice for the first: it says the first it can. */
export interface SpokenLine { text: string; lang: string }

export interface ScreenState {
  scene: string
  backdrop: Backdrop
  /** 0..1 volume for a backdrop video that plays its own sound (depth and dip applied). */
  videoVolume: number
  depth: number // 0..1
  stage: Stage
  lang: Lang
  breathOn: boolean
  breath: BreathPattern
  breathEpoch: number // Date.now() on the console when the current breath pattern started
  /** Date.now() on the console when the video timeline started: every screen plays the video at (now - videoEpoch). */
  videoEpoch: number
  /** The console's nature-sound mix, so a client screen on another device can play
      it too (null when there is none). */
  sound: { levels: Levels; duck: number } | null
  /* Added later; optional so a screen opened before an update keeps working. */
  /** Gliding breath plan; when present the screen uses it instead of breath/breathEpoch. */
  breathPlan?: BreathPlan | null
  /** When the session was paused (running false): the breath circle holds still there. */
  pausedAt?: number | null
  /** The therapist asks for the client's camera. `room` changes whenever the console
      restarts, so the client's device connects again. Shown on the console only. */
  camera?: { want: boolean; room: string } | null
  /** The therapist's voice (live mic and recorded blocks) is offered to the client's
      device. `room` changes whenever the console restarts, so the device connects again.
      `hear`: the therapist asks to hear the client (the client allows their mic). */
  voice?: {
    room: string
    hear?: boolean
    /** The therapist's own camera is being offered to the client (a 4th track). */
    video?: boolean
    /** The therapist is speaking live (holding to speak, or mic on): the client
        shows the therapist's face in the middle of the screen while this is true. */
    talking?: boolean
  } | null
  /** A line for the client's device to speak aloud (TTS). `id` changes per line so the
      same text is not spoken twice. `interrupt` cuts off the line before it (a new
      step) instead of queueing behind it. Going back to null stops what is being read. */
  speak?: {
    id: string
    text: string
    lang: string
    interrupt?: boolean
    alt?: SpokenLine[]
    /** The console's AI voice says this line and sends the sound over the voice link:
        a device connected to that link plays it and does not speak the line itself. */
    viaVoice?: boolean
  } | null
  /** The next steps' clips, for the screen to fetch ahead so each starts at once. */
  preload?: string[]
  /** The console listens for client signals (tap = yes, hold = pause). */
  signals?: boolean
  /** Vibrate the client's phone (Android) at each exhale and on body prompts. */
  haptics?: boolean
  /** A slow haptic pulse for a body prompt; `at` is when it was sent. */
  pulse?: { at: number } | null
  /** Eye-fixation point: shown when present; fades from fadeStart over fadeS seconds. */
  fixation?: { fadeStart: number | null; fadeS: number } | null
  grounding: boolean
  running: boolean
  ended: boolean
}

/** Where a state came from: this computer's console, or the relay (another device). */
export type ScreenSource = 'local' | 'remote'

/** A client's answer from their own device: tap = "yes", press and hold = "pause". */
export type ClientSignal = 'yes' | 'pause'

type Msg =
  | { kind: 'state'; state: ScreenState }
  | { kind: 'hello' }
  | { kind: 'alive' }
  | { kind: 'viewers'; n: number }
  /** Whether the therapist's console is there: from the relay, or a heartbeat on this computer. */
  | { kind: 'console'; on: boolean }
  | { kind: 'signal'; sig: ClientSignal; at?: number }
  | RtcMsg
  | VoiceMsg

/** Voice setup (WebRTC): the client's device offers to receive, the console answers
    with its voice. Kept apart from the camera so the two never disturb each other. */
export type VoiceMsg = { kind: 'voice'; id?: string; to?: string; sdp?: RTCSessionDescriptionInit; bye?: boolean; mic?: boolean }

/** Camera setup (WebRTC): the client's device offers, the console answers. */
export type RtcMsg = { kind: 'rtc'; id?: string; to?: string; sdp?: RTCSessionDescriptionInit; bye?: boolean }

// Over the relay, times travel as server time; each device converts with its own clock offset.
const withTimes = (s: ScreenState, f: (ms: number) => number): ScreenState => ({
  ...s,
  breathEpoch: f(s.breathEpoch),
  videoEpoch: f(s.videoEpoch),
  breathPlan: s.breathPlan ? { ...s.breathPlan, epoch: f(s.breathPlan.epoch) } : s.breathPlan,
  pulse: s.pulse ? { at: f(s.pulse.at) } : s.pulse,
  pausedAt: s.pausedAt ? f(s.pausedAt) : s.pausedAt,
  fixation: s.fixation ? { ...s.fixation, fadeStart: s.fixation.fadeStart === null ? null : f(s.fixation.fadeStart) } : s.fixation,
})

const NAME = 'relaxation-studio-screen'

/* ------------------------------------------------------------------ the link */

export interface ScreenRoom {
  code: string
  key: string
}
const ROOM_STORE = 'rs-screen-room'
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L

function randomRoom(): ScreenRoom {
  const bytes = crypto.getRandomValues(new Uint8Array(8 + 24))
  const code = Array.from(bytes.slice(0, 8), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
  const key = btoa(String.fromCharCode(...bytes.slice(8)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return { code, key }
}

export function getScreenRoom(): ScreenRoom {
  try {
    const r = JSON.parse(localStorage.getItem(ROOM_STORE) || 'null') as ScreenRoom | null
    if (r && /^[A-Z2-9]{8}$/.test(r.code) && r.key?.length >= 20) return r
  } catch {}
  return newScreenRoom()
}

export function newScreenRoom(): ScreenRoom {
  const r = randomRoom()
  try {
    localStorage.setItem(ROOM_STORE, JSON.stringify(r))
  } catch {}
  return r
}

export const isScreenCode = (s: string) => /^[A-Z2-9]{8}$/.test(s)
export const screenLink = (base: string, code: string) => `${base}/screen/${code}`

export function openScreenWindow() {
  const w = window.open(`/screen/${getScreenRoom().code}`, 'rs-client-screen', 'popup=yes,width=1100,height=700')
  w?.focus()
  return w
}

/* ------------------------------------------------------- relay (WebSocket) */

function relay(code: string, query: string, onMsg: (m: Msg) => void, onOpen?: (open: boolean) => void) {
  let ws: WebSocket | null = null
  let closed = false
  let retry = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/screen/${code}/ws?${query}`
  const connect = () => {
    const sock = new WebSocket(url)
    ws = sock
    sock.onopen = () => {
      retry = 0
      onOpen?.(true)
    }
    sock.onmessage = (e) => {
      if (e.data === 'pong') return
      try {
        onMsg(JSON.parse(e.data as string) as Msg)
      } catch {}
    }
    sock.onclose = () => {
      if (ws !== sock) return // an older connection, already replaced
      onOpen?.(false)
      clearTimeout(retryTimer)
      if (!closed) retryTimer = setTimeout(connect, Math.min(10_000, 500 * 2 ** retry++))
    }
  }
  connect()
  // Keeps the connection from timing out; the server answers without waking up.
  const ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('ping'), 25_000)

  // Back from the background, sleep or a network drop: reconnect at once instead of
  // waiting for the backoff, and replace a connection that died silently.
  let probe: ReturnType<typeof setTimeout> | undefined
  const revive = () => {
    if (closed || document.visibilityState !== 'visible') return
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      clearTimeout(retryTimer)
      retry = 0
      connect()
    } else if (ws.readyState === WebSocket.OPEN) {
      const sock = ws
      sock.addEventListener('message', (e) => e.data === 'pong' && clearTimeout(probe), { once: true })
      clearTimeout(probe)
      probe = setTimeout(() => sock.close(), 5000) // no answer: onclose reconnects
      sock.send('ping')
    }
  }
  document.addEventListener('visibilitychange', revive)
  window.addEventListener('online', revive)
  window.addEventListener('pageshow', revive)
  return {
    send(data: string) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(data)
    },
    close() {
      closed = true
      clearTimeout(retryTimer)
      clearTimeout(probe)
      clearInterval(ping)
      document.removeEventListener('visibilitychange', revive)
      window.removeEventListener('online', revive)
      window.removeEventListener('pageshow', revive)
      ws?.close()
    },
  }
}

// Changes the client should see at once; anything else (slow depth and volume
// drift) is sent at most once a second.
const IMPORTANT: (keyof ScreenState)[] = ['stage', 'grounding', 'ended', 'running', 'breathOn', 'breath', 'breathEpoch', 'backdrop', 'scene', 'lang', 'sound', 'breathPlan', 'haptics', 'pulse', 'fixation', 'pausedAt', 'camera', 'voice', 'speak']

/* ----------------------------------------------------------------- console */

/** Console side. `onAlive` reports whether any client screen is open; `onSignal`
    receives the client's signals (with the local time they were sent). */
export function screenSender(
  getState: () => ScreenState | null,
  onAlive?: (open: boolean) => void,
  onSignal?: (sig: ClientSignal, at: number) => void,
  onRtc?: (m: RtcMsg) => void,
  onVoice?: (m: VoiceMsg) => void,
) {
  const ch = new BroadcastChannel(NAME)
  let lastLocal = 0
  let remoteViewers = 0
  const report = () => onAlive?.(Date.now() - lastLocal < 5000 || remoteViewers > 0)

  let last: ScreenState | null = null
  let lastJson = ''
  let lastAt = 0
  let trailing: ReturnType<typeof setTimeout> | undefined
  const sendRemote = (state: ScreenState, force = false) => {
    const json = JSON.stringify(state)
    if (!force && json === lastJson) return
    const important = !last || IMPORTANT.some((k) => JSON.stringify(state[k]) !== JSON.stringify(last![k]))
    const wait = lastAt + 1000 - Date.now()
    clearTimeout(trailing)
    if (force || important || wait <= 0) {
      last = state
      lastJson = json
      lastAt = Date.now()
      conn.send(JSON.stringify({ kind: 'state', state: withTimes(state, toServerTime) } satisfies Msg))
    } else {
      trailing = setTimeout(() => sendRemote(state), wait)
    }
  }

  const room = getScreenRoom()
  void syncClock().then(() => {
    const s = getState()
    if (s) sendRemote(s, true)
  })
  const conn = relay(
    room.code,
    `role=console&key=${encodeURIComponent(room.key)}`,
    (m) => {
      if (m.kind === 'viewers') {
        remoteViewers = m.n
        report()
      } else if (m.kind === 'hello') {
        const s = getState()
        if (s) sendRemote(s, true)
      } else if (m.kind === 'signal' && (m.sig === 'yes' || m.sig === 'pause')) {
        const at = typeof m.at === 'number' ? toLocalTime(m.at) : Date.now()
        // A signal that waited in a reconnect is stale: ignore it.
        if (Date.now() - at < 15_000) onSignal?.(m.sig, at)
      } else if (m.kind === 'rtc' && m.id) {
        onRtc?.(m)
      } else if (m.kind === 'voice' && m.id) {
        onVoice?.(m)
      }
    },
    (open) => {
      if (!open) {
        remoteViewers = 0
        report()
      } else {
        const s = getState()
        if (s) sendRemote(s, true)
      }
    },
  )

  ch.onmessage = (e: MessageEvent<Msg>) => {
    if (e.data?.kind === 'hello' || e.data?.kind === 'alive') {
      lastLocal = Date.now()
      report()
    }
    if (e.data?.kind === 'hello') {
      const s = getState()
      if (s) ch.postMessage({ kind: 'state', state: s } satisfies Msg)
    }
  }
  // Tells a screen on this computer that the console is still open.
  const watch = setInterval(() => {
    report()
    ch.postMessage({ kind: 'console', on: true } satisfies Msg)
  }, 2000)
  return {
    send(state: ScreenState) {
      ch.postMessage({ kind: 'state', state } satisfies Msg)
      sendRemote(state)
    },
    /** Camera setup answer to one client device. */
    rtc(m: RtcMsg) {
      conn.send(JSON.stringify(m))
    },
    /** Voice setup answer to one client device. */
    voice(m: VoiceMsg) {
      conn.send(JSON.stringify(m))
    },
    /** The console is leaving (session page closed): screens show that the session
        has ended, rather than the last picture, frozen. */
    close() {
      clearInterval(watch)
      clearTimeout(trailing)
      const s = getState()
      if (s && !s.ended) {
        const fin: ScreenState = { ...s, ended: true, running: false }
        ch.postMessage({ kind: 'state', state: fin } satisfies Msg)
        conn.send(JSON.stringify({ kind: 'state', state: withTimes(fin, toServerTime) } satisfies Msg))
      }
      ch.postMessage({ kind: 'console', on: false } satisfies Msg)
      ch.close()
      conn.close()
    },
  }
}

/* ------------------------------------------------------------ client screen */

/** Client screen side. With a code, also listens to the relay (any device). Returns
    the cleanup function, which also carries `signal()` to answer the therapist.
    `onConsole` reports whether the therapist's console is there (on this computer or
    through the relay); it is called on every change. */
export function screenReceiver(
  onState: (s: ScreenState, source: ScreenSource) => void,
  code?: string,
  onRelay?: (connected: boolean) => void,
  onRtc?: (m: RtcMsg) => void,
  onVoice?: (m: VoiceMsg) => void,
  onConsole?: (on: boolean) => void,
) {
  const ch = new BroadcastChannel(NAME)
  let lastLocal = 0
  // The console on this computer: its last state or heartbeat.
  let localConsoleAt = 0
  // The console through the relay, as the relay reports it.
  let remoteConsole = false
  let consoleOn: boolean | null = null
  const reportConsole = () => {
    const on = Date.now() - localConsoleAt < 6000 || remoteConsole
    if (on !== consoleOn) {
      consoleOn = on
      onConsole?.(on)
    }
  }
  ch.onmessage = (e: MessageEvent<Msg>) => {
    if (e.data?.kind === 'state') {
      lastLocal = Date.now()
      localConsoleAt = lastLocal
      onState(e.data.state, 'local')
      reportConsole()
    } else if (e.data?.kind === 'console') {
      localConsoleAt = e.data.on ? Date.now() : 0
      reportConsole()
    }
  }
  ch.postMessage({ kind: 'hello' } satisfies Msg)
  const ping = setInterval(() => {
    ch.postMessage({ kind: 'alive' } satisfies Msg)
    reportConsole()
  }, 2000)

  // Times arrive as server time; convert them with this device's clock offset.
  let lastRemote: ScreenState | null = null
  if (code)
    void syncClock().then(() => {
      if (lastRemote && Date.now() - lastLocal >= 3000) onState(withTimes(lastRemote, toLocalTime), 'remote')
    })
  const conn = code
    ? relay(
        code,
        'role=viewer',
        (m) => {
          if (m.kind === 'rtc') return onRtc?.(m)
          if (m.kind === 'voice') return onVoice?.(m)
          if (m.kind === 'console') {
            remoteConsole = m.on === true
            return reportConsole()
          }
          if (m.kind !== 'state') return
          remoteConsole = true // a state comes only from a connected console
          reportConsole()
          lastRemote = m.state
          // On the console's own computer the direct channel is exact: prefer it.
          if (Date.now() - lastLocal < 3000) return
          onState(withTimes(m.state, toLocalTime), 'remote')
        },
        (open) => {
          // Our own connection dropped: until it is back, the console can't be seen.
          if (!open) {
            remoteConsole = false
            reportConsole()
          }
          onRelay?.(open)
        },
      )
    : null

  const cleanup = () => {
    clearInterval(ping)
    ch.close()
    conn?.close()
  }
  return Object.assign(cleanup, {
    signal(sig: ClientSignal) {
      conn?.send(JSON.stringify({ kind: 'signal', sig } satisfies Msg))
    },
    rtc(m: RtcMsg) {
      conn?.send(JSON.stringify(m))
    },
    voice(m: VoiceMsg) {
      conn?.send(JSON.stringify(m))
    },
  })
}

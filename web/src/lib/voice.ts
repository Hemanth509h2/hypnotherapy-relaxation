/* Voices between the therapist's console and the client's own device.

   The client's device opens the link (a WebRTC offer) with three audio tracks:
   1. recorded voice, console to client: the journey's recorded blocks as they play;
   2. live mic, console to client: the therapist's microphone, while it is on;
   3. client mic, client to console: only after the therapist asks to hear the
      client and the client allows it on their device. They can turn it off any time.
   The sound goes straight between the two devices, peer to peer; only the short
   setup messages pass through the screen relay. Nothing is recorded.

   The nature sound is not sent: the client's device already makes it. A screen on
   the therapist's own computer never takes part (it would echo in the room).
   Like the camera, it relays through Cloudflare's TURN when the server has a key. */
import { gathered, iceConfig, randomId } from './camera'
import type { VoiceMsg } from './screenChannel'

const MAX_PEERS = 4

export type MicStatus = 'off' | 'starting' | 'on' | 'denied' | 'error'

// Echo cancellation keeps each device's own speakers out of its mic, so nobody
// hears the nature sound, the recordings or themselves come back.
const MIC: MediaStreamConstraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }

async function openMic(onStatus: (s: MicStatus) => void): Promise<MediaStream | null> {
  onStatus('starting')
  try {
    return await navigator.mediaDevices.getUserMedia(MIC)
  } catch (e) {
    onStatus((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'error')
    return null
  }
}

/* ------------------------------------------------------------ console side */

export interface VoiceLinks {
  connected: number
  connecting: number
  failed: boolean
  /** Devices whose client has their microphone on. */
  clientMics: number
}

interface Peer {
  pc: RTCPeerConnection
  mic: boolean
  el: HTMLAudioElement | null
}

export class ConsoleVoice {
  private peers = new Map<string, Peer>()
  private mic: MediaStream | null = null
  private video: MediaStream | null = null
  private failed = false
  private hear = false
  /** Bumped by close(), so a connection set up during it is dropped. */
  private epoch = 0

  constructor(
    private send: (m: VoiceMsg) => void,
    /** The recorded-voice track, or null where there are no recordings. */
    private recorded: () => MediaStreamTrack | null,
    private onLinks: (l: VoiceLinks) => void,
    private onMic: (s: MicStatus) => void,
  ) {}

  private micTrack() {
    return this.mic?.getAudioTracks()[0] ?? null
  }

  private videoTrack() {
    return this.video?.getVideoTracks()[0] ?? null
  }

  /** The therapist's own camera, shown to the client (as a popup while speaking). */
  get videoStream() {
    return this.video
  }

  private report() {
    let connected = 0
    let connecting = 0
    let clientMics = 0
    for (const p of this.peers.values()) {
      if (p.pc.connectionState === 'connected') connected++
      else connecting++
      if (p.mic && this.hear) clientMics++
    }
    if (connected) this.failed = false
    this.onLinks({ connected, connecting, failed: this.failed && !connected, clientMics })
  }

  private drop(id: string) {
    const p = this.peers.get(id)
    if (!p) return
    this.peers.delete(id)
    p.pc.close()
    if (p.el) {
      p.el.pause()
      p.el.srcObject = null
    }
    this.report()
  }

  /** The client's voice, played on the console while the therapist listens. */
  private listen(p: Peer, track: MediaStreamTrack) {
    const el = new Audio()
    el.autoplay = true
    el.srcObject = new MediaStream([track])
    el.muted = !this.hear
    void el.play().catch(() => {})
    p.el = el
  }

  /** A setup message from a client device. */
  async handle(m: VoiceMsg) {
    if (!m.id) return
    const id = m.id
    if (m.bye) return this.drop(id)
    if (typeof m.mic === 'boolean') {
      const p = this.peers.get(id)
      if (p) {
        p.mic = m.mic
        this.report()
      }
      return
    }
    if (m.sdp?.type !== 'offer') return
    const epoch = this.epoch
    const cfg = await iceConfig()
    if (epoch !== this.epoch) return
    this.drop(id)
    while (this.peers.size >= MAX_PEERS) this.drop(this.peers.keys().next().value!)
    const pc = new RTCPeerConnection(cfg)
    const peer: Peer = { pc, mic: false, el: null }
    this.peers.set(id, peer)
    this.report()
    pc.ontrack = (e) => {
      if (pc.getTransceivers().indexOf(e.transceiver) === 2) this.listen(peer, e.track)
    }
    pc.onconnectionstatechange = () => {
      if (this.peers.get(id) !== peer) return
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (pc.connectionState === 'failed') this.failed = true
        this.drop(id)
      } else this.report()
    }
    try {
      await pc.setRemoteDescription(m.sdp)
      // In this order: recorded voice, live mic (both to the client), the client's mic.
      const [rec, mic, back] = pc.getTransceivers()
      if (rec) {
        rec.direction = 'sendonly'
        await rec.sender.replaceTrack(this.recorded())
      }
      if (mic) {
        mic.direction = 'sendonly'
        await mic.sender.replaceTrack(this.micTrack())
      }
      if (back) back.direction = 'recvonly'
      const vid = pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video' || t.sender.track?.kind === 'video')
      if (vid) {
        vid.direction = 'sendonly'
        await vid.sender.replaceTrack(this.videoTrack())
      }
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      if (this.peers.get(id) !== peer || !pc.localDescription) return
      this.send({ kind: 'voice', to: id, sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } })
    } catch {
      this.failed = true
      this.drop(id)
    }
  }

  private async setVideoTrack(t: MediaStreamTrack | null) {
    for (const p of this.peers.values()) {
      try {
        const vid = p.pc.getTransceivers().find((tr) => tr.receiver.track?.kind === 'video' || tr.sender.track?.kind === 'video')
        await vid?.sender.replaceTrack(t)
      } catch {}
    }
  }

  /** Turn the therapist's camera on or off for every connected device. Returns the
      stream (for a local self-view) or null. */
  async setVideo(on: boolean): Promise<MediaStream | null> {
    if (!on) {
      await this.setVideoTrack(null)
      for (const t of this.video?.getTracks() ?? []) t.stop()
      this.video = null
      return null
    }
    if (this.video) return this.video
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
    } catch {
      return null
    }
    this.video = stream
    stream.getVideoTracks()[0]?.addEventListener('ended', () => void this.setVideo(false))
    await this.setVideoTrack(this.videoTrack())
    return stream
  }

  private async setMicTrack(t: MediaStreamTrack | null) {
    for (const p of this.peers.values()) {
      try {
        await p.pc.getTransceivers()[1]?.sender.replaceTrack(t)
      } catch {}
    }
  }

  /** Turn the therapist's microphone on or off for every connected device. */
  async setMic(on: boolean) {
    if (!on) {
      await this.setMicTrack(null)
      for (const t of this.mic?.getTracks() ?? []) t.stop()
      this.mic = null
      this.onMic('off')
      return
    }
    if (this.mic) return
    const stream = await openMic(this.onMic)
    if (!stream) return
    this.mic = stream
    // The mic was unplugged or the permission withdrawn.
    stream.getAudioTracks()[0]?.addEventListener('ended', () => void this.setMic(false))
    await this.setMicTrack(this.micTrack())
    this.onMic('on')
  }

  /** Listen to the client (they still have to allow their mic on their device). */
  setHear(on: boolean) {
    this.hear = on
    for (const p of this.peers.values())
      if (p.el) {
        p.el.muted = !on
        // Called from the therapist's click: lets Safari start the sound.
        if (on) void p.el.play().catch(() => {})
      }
    this.report()
  }

  close() {
    this.epoch++
    for (const id of [...this.peers.keys()]) this.drop(id)
    for (const t of this.mic?.getTracks() ?? []) t.stop()
    for (const t of this.video?.getTracks() ?? []) t.stop()
    this.mic = null
    this.video = null
  }
}

/* ------------------------------------------------------------- client side */

export type ClientVoiceStatus = 'off' | 'connecting' | 'on' | 'failed'

// The therapist's voice on the client's device: raised, then evened out by a
// compressor so quiet words carry and loud ones don't clip, over the nature sound.
const VOICE_BOOST = 2.8
// Received speech sits around -35 to -20 dBFS; silence (with noise suppression) well below -60.
const SPEAKING_DB = -50
// Words with short gaps count as one stretch of speaking.
const SPEAKING_HOLD_MS = 700

export class ClientVoice {
  private pc: RTCPeerConnection | null = null
  private back: RTCRtpTransceiver | null = null
  private mic: MediaStream | null = null
  private id = randomId()
  private retries = 0
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private sinks: { el: HTMLAudioElement; node?: AudioNode }[] = []
  private bus: { ctx: AudioContext; input: GainNode; meter: AnalyserNode } | null = null
  private meterTimer: ReturnType<typeof setInterval> | undefined
  private lastVoiceAt = 0
  private speaking = false
  private gen = 0

  constructor(
    private send: (m: VoiceMsg) => void,
    /** The page's audio context, unlocked by "Tap to begin". */
    private ctx: () => AudioContext | null,
    private onStatus: (s: ClientVoiceStatus) => void,
    private onMic: (s: MicStatus) => void,
    /** The therapist is speaking (live or recorded): the page dips the nature sound and video. */
    private onSpeaking?: (on: boolean) => void,
    /** The therapist's own camera (null when off): shown as a popup while they speak. */
    private onVideo?: (s: MediaStream | null) => void,
  ) {}

  /** Boost, then compressor, then the speakers; a meter listens before the boost. */
  private voiceBus(ctx: AudioContext) {
    if (this.bus?.ctx === ctx) return this.bus.input
    const input = ctx.createGain()
    const boost = ctx.createGain()
    boost.gain.value = VOICE_BOOST
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -20
    comp.knee.value = 6
    comp.ratio.value = 8
    comp.attack.value = 0.003
    comp.release.value = 0.2
    const meter = ctx.createAnalyser()
    meter.fftSize = 1024
    input.connect(boost).connect(comp).connect(ctx.destination)
    input.connect(meter)
    this.bus = { ctx, input, meter }
    return input
  }

  private setSpeaking(on: boolean) {
    if (on === this.speaking) return
    this.speaking = on
    this.onSpeaking?.(on)
  }

  private startMeter() {
    if (this.meterTimer || !this.bus) return
    const buf = new Float32Array(this.bus.meter.fftSize)
    this.meterTimer = setInterval(() => {
      if (!this.bus) return
      this.bus.meter.getFloatTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
      const db = 10 * Math.log10(sum / buf.length + 1e-12)
      const now = Date.now()
      if (db > SPEAKING_DB) this.lastVoiceAt = now
      this.setSpeaking(now - this.lastVoiceAt < SPEAKING_HOLD_MS)
    }, 60)
  }

  private stopMeter() {
    clearInterval(this.meterTimer)
    this.meterTimer = undefined
    this.setSpeaking(false)
  }

  get on() {
    return !!this.pc
  }

  get micOn() {
    return !!this.mic
  }

  /** (Re)connect to the console: ask for its voice, and offer the client's mic. */
  async start() {
    const my = ++this.gen
    const cfg = await iceConfig()
    if (my !== this.gen) return // stopped, or started again, while waiting
    clearTimeout(this.retryTimer)
    this.closePc(true)
    const pc = new RTCPeerConnection(cfg)
    this.pc = pc
    this.id = randomId()
    pc.addTransceiver('audio', { direction: 'recvonly' }) // recorded voice
    pc.addTransceiver('audio', { direction: 'recvonly' }) // the therapist's mic
    // The client's mic: silent until they allow it; switched on without reconnecting.
    const mine = this.mic?.getAudioTracks()[0]
    this.back = mine ? pc.addTransceiver(mine, { direction: 'sendonly' }) : pc.addTransceiver('audio', { direction: 'sendonly' })
    pc.addTransceiver('video', { direction: 'recvonly' }) // the therapist's camera
    pc.ontrack = (e) => {
      if (e.track.kind === 'video') {
        const stream = e.streams[0] ?? new MediaStream([e.track])
        this.onVideo?.(stream)
        // A track added later by replaceTrack arrives muted, then unmutes: tell the page
        // again so a popup that mounted early starts showing it.
        e.track.onunmute = () => this.onVideo?.(stream)
        return
      }
      if (pc.getTransceivers().indexOf(e.transceiver) < 2) this.play(e.track)
    }
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return
      const st = pc.connectionState
      if (st === 'connected') {
        this.retries = 0
        this.onStatus('on')
      }
      // Lost (network change, console reloaded): try again a few times.
      if (st === 'failed' || st === 'disconnected') {
        clearTimeout(this.retryTimer)
        if (this.retries >= 5) {
          if (st === 'failed') this.onStatus('failed')
          return
        }
        this.onStatus('connecting')
        this.retryTimer = setTimeout(() => {
          if (this.pc === pc && pc.connectionState !== 'connected') {
            this.retries++
            void this.start()
          }
        }, 4000)
      }
    }
    this.onStatus('connecting')
    try {
      await pc.setLocalDescription(await pc.createOffer())
      await gathered(pc)
      if (this.pc !== pc || !pc.localDescription) return
      this.send({ kind: 'voice', id: this.id, sdp: { type: 'offer', sdp: pc.localDescription.sdp } })
    } catch {
      if (this.pc === pc) this.onStatus('failed')
    }
  }

  /** The console's answer. */
  async handle(m: VoiceMsg) {
    if (m.to !== this.id || m.sdp?.type !== 'answer' || !this.pc) return
    try {
      await this.pc.setRemoteDescription(m.sdp)
      if (this.mic) this.send({ kind: 'voice', id: this.id, mic: true })
    } catch {
      /* an answer for an older offer */
    }
  }

  /** The client turns their microphone on (after the therapist asked) or off. */
  async setMic(on: boolean) {
    if (!on) {
      if (!this.mic) return
      try {
        await this.back?.sender.replaceTrack(null)
      } catch {}
      for (const t of this.mic.getTracks()) t.stop()
      this.mic = null
      if (this.pc) this.send({ kind: 'voice', id: this.id, mic: false })
      this.onMic('off')
      return
    }
    if (this.mic) return
    const stream = await openMic(this.onMic)
    if (!stream) return
    this.mic = stream
    stream.getAudioTracks()[0]?.addEventListener('ended', () => void this.setMic(false))
    try {
      await this.back?.sender.replaceTrack(stream.getAudioTracks()[0] ?? null)
    } catch {}
    if (this.pc) this.send({ kind: 'voice', id: this.id, mic: true })
    this.onMic('on')
  }

  private play(track: MediaStreamTrack) {
    const stream = new MediaStream([track])
    // Chrome plays a remote WebRTC stream through Web Audio only while it is also
    // attached to a media element, so attach one (muted) as well.
    const el = new Audio()
    el.autoplay = true
    el.setAttribute('playsinline', '')
    el.srcObject = stream
    const ctx = this.ctx()
    let node: AudioNode | undefined
    if (ctx) {
      try {
        el.muted = true
        node = ctx.createMediaStreamSource(stream)
        node.connect(this.voiceBus(ctx))
        this.startMeter()
      } catch {
        el.muted = false
        node = undefined
      }
    }
    void el.play().catch(() => {})
    this.sinks.push({ el, node })
  }

  private closePc(tell: boolean) {
    if (this.pc && tell) this.send({ kind: 'voice', id: this.id, bye: true })
    this.pc?.close()
    this.pc = null
    this.back = null
    this.onVideo?.(null)
    this.stopMeter()
    for (const s of this.sinks) {
      s.node?.disconnect()
      s.el.pause()
      s.el.srcObject = null
    }
    this.sinks = []
  }

  stop(tell = true) {
    this.gen++
    clearTimeout(this.retryTimer)
    this.retries = 0
    this.closePc(tell)
    for (const t of this.mic?.getTracks() ?? []) t.stop()
    if (this.mic) this.onMic('off')
    this.mic = null
    this.onStatus('off')
  }
}

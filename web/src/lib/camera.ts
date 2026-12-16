/* The client's camera, shown to the therapist only.

   The video goes directly from the client's device to the therapist's console
   (WebRTC, peer to peer). Only the short setup messages pass through the screen
   relay. Nothing is recorded or stored, and the client screen never shows the
   video. The client must allow it on their own device and can turn it off any time.

   Public STUN servers help the two devices find a direct path. When the server has a
   Cloudflare TURN key, the video relays through Cloudflare whenever a direct path is
   blocked (different routers, mobile data, offices). Without one, those cannot
   connect; the console then says so. */
import type { RtcMsg } from './screenChannel'

const STUN_ONLY: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
let ice: { at: number; servers: Promise<RTCIceServer[]> } | null = null

/** How the two devices find each other: STUN, plus Cloudflare's TURN relay when the
    server has a key (so strict networks still connect). Fetched once an hour. */
export async function iceConfig(): Promise<RTCConfiguration> {
  if (!ice || Date.now() - ice.at > 60 * 60 * 1000) {
    const servers = fetch('/api/ice', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((b: { iceServers?: RTCIceServer[] }) => (b.iceServers?.length ? b.iceServers : STUN_ONLY))
      .catch(() => {
        ice = null // try again next time
        return STUN_ONLY
      })
    ice = { at: Date.now(), servers }
  }
  return { bundlePolicy: 'max-bundle', iceServers: await ice.servers }
}

export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('')

/** Wait until the connection details are gathered (or a short timeout), so one
    message carries everything. */
export function gathered(pc: RTCPeerConnection, ms = 2500) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise<void>((done) => {
    const t = setTimeout(done, ms)
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(t)
        done()
      }
    })
  })
}

/* ------------------------------------------------------------ console side */

export type ConsoleCamStatus = 'off' | 'asking' | 'connecting' | 'live' | 'declined' | 'failed'

export class ConsoleCamera {
  enabled = false
  private pc: RTCPeerConnection | null = null
  private peer: string | null = null

  constructor(
    private send: (m: RtcMsg) => void,
    private onStream: (s: MediaStream | null) => void,
    private onStatus: (s: ConsoleCamStatus) => void,
  ) {}

  /** A setup message from the client's device. */
  async handle(m: RtcMsg) {
    if (!this.enabled || !m.id) return
    if (m.bye) {
      if (m.id === this.peer || !this.peer) {
        this.close()
        this.onStatus('declined')
      }
      return
    }
    if (m.sdp?.type !== 'offer') return
    const cfg = await iceConfig()
    if (!this.enabled) return
    this.close()
    const pc = new RTCPeerConnection(cfg)
    this.pc = pc
    this.peer = m.id
    this.onStatus('connecting')
    pc.ontrack = (e) => this.onStream(e.streams[0] ?? new MediaStream([e.track]))
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return
      if (pc.connectionState === 'connected') this.onStatus('live')
      else if (pc.connectionState === 'failed') this.onStatus('failed')
      else if (pc.connectionState === 'disconnected') this.onStatus('connecting')
    }
    try {
      await pc.setRemoteDescription(m.sdp)
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      if (this.pc !== pc || !pc.localDescription) return
      this.send({ kind: 'rtc', to: m.id, sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } })
    } catch {
      if (this.pc === pc) this.onStatus('failed')
    }
  }

  close() {
    this.pc?.close()
    this.pc = null
    this.peer = null
    this.onStream(null)
  }
}

/* ------------------------------------------------------------- client side */

export type ClientCamStatus = 'off' | 'starting' | 'on' | 'denied' | 'error'

export class ClientCamera {
  private stream: MediaStream | null = null
  private pc: RTCPeerConnection | null = null
  private id = randomId()
  private retries = 0
  private retryTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private send: (m: RtcMsg) => void,
    private onStatus: (s: ClientCamStatus) => void,
  ) {}

  get on() {
    return !!this.stream
  }

  async start() {
    if (this.stream) return this.offer()
    this.onStatus('starting')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20 } },
        audio: false, // video only: the client's sound is not sent
      })
    } catch (e) {
      this.onStatus((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'error')
      return
    }
    this.onStatus('on')
    await this.offer()
  }

  /** (Re)connect to the console: a new offer with this device's camera. */
  async offer() {
    if (!this.stream) return
    const cfg = await iceConfig()
    if (!this.stream) return // stopped while waiting
    clearTimeout(this.retryTimer)
    this.pc?.close()
    const pc = new RTCPeerConnection(cfg)
    this.pc = pc
    this.id = randomId()
    for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream)
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return
      if (pc.connectionState === 'connected') this.retries = 0
      // Lost (network change, console reloaded): try again a few times.
      if ((pc.connectionState === 'failed' || pc.connectionState === 'disconnected') && this.retries < 5) {
        clearTimeout(this.retryTimer)
        this.retryTimer = setTimeout(() => {
          if (this.pc === pc && pc.connectionState !== 'connected') {
            this.retries++
            void this.offer()
          }
        }, 4000)
      }
    }
    try {
      await pc.setLocalDescription(await pc.createOffer())
      await gathered(pc)
      if (this.pc !== pc || !pc.localDescription) return
      this.send({ kind: 'rtc', id: this.id, sdp: { type: 'offer', sdp: pc.localDescription.sdp } })
    } catch {
      this.onStatus('error')
    }
  }

  /** The console's answer. */
  async handle(m: RtcMsg) {
    if (m.to !== this.id || m.sdp?.type !== 'answer' || !this.pc) return
    try {
      await this.pc.setRemoteDescription(m.sdp)
    } catch {
      /* an answer for an older offer */
    }
  }

  stop(tell = true) {
    clearTimeout(this.retryTimer)
    if (tell) this.send({ kind: 'rtc', id: this.id, bye: true })
    this.pc?.close()
    this.pc = null
    for (const t of this.stream?.getTracks() ?? []) t.stop()
    this.stream = null
    this.onStatus('off')
  }
}

import { DurableObject } from 'cloudflare:workers'
import type { Env } from './types'

/* One room per client-screen link (/screen/<code>). The therapist console connects
   as "console" with a private key; any number of client screens connect as
   "viewer" and receive the console's screen state. A viewer can send back only
   two things, each checked, rate-limited and passed to the console: a client
   signal ("yes" or "pause"), and the setup messages for the client's camera
   (WebRTC offer / goodbye), and the same setup messages for the therapist's voice
   (kind "voice": the client's device asks to receive it, and says whether its own
   microphone is on). The camera video and the voices go directly between the two
   devices, never through here. Nothing is stored except the room's console key. The
   hibernation API means idle rooms cost nothing.

   Client screens are told whether a console is connected (kind "console"), so they
   can show that the session is live, and notice when the therapist has gone. */

const MAX_MSG = 16_000
const SIGNALS = new Set(['yes', 'pause'])
const SIGNAL_GAP_MS = 700
const MAX_RTC = 12_000
const RTC_PER_MIN = 20

export class ScreenRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Keep-alive pings are answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    const url = new URL(req.url)
    const role = url.searchParams.get('role') === 'console' ? 'console' : 'viewer'
    if (role === 'console') {
      const key = url.searchParams.get('key') || ''
      if (key.length < 20) return new Response('Forbidden', { status: 403 })
      const saved = await this.ctx.storage.get<string>('key')
      if (saved && saved !== key) return new Response('Forbidden', { status: 403 })
      if (!saved) await this.ctx.storage.put('key', key)
    }
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server, [role])
    if (role === 'viewer') {
      this.broadcast('console', JSON.stringify({ kind: 'hello' }))
      server.send(JSON.stringify({ kind: 'console', on: this.open('console').length > 0 }))
    } else this.sendConsoleStatus()
    this.sendViewerCount()
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    if (typeof msg !== 'string' || msg.length > MAX_MSG) return
    if (this.ctx.getTags(ws).includes('console')) {
      this.broadcast('viewer', msg)
      return
    }
    // From a client screen, only small, known messages are passed on.
    if (msg.length > MAX_RTC) return
    let m: { kind?: unknown; sig?: unknown; id?: unknown; sdp?: { type?: unknown; sdp?: unknown }; bye?: unknown; mic?: unknown }
    try {
      m = JSON.parse(msg)
    } catch {
      return
    }
    const now = Date.now()
    const att = (ws.deserializeAttachment() as { lastSignal?: number; rtc?: number[]; voice?: number[] } | null) ?? {}
    if (m.kind === 'signal') {
      if (msg.length > 200 || typeof m.sig !== 'string' || !SIGNALS.has(m.sig)) return
      if (now - (att.lastSignal ?? 0) < SIGNAL_GAP_MS) return
      ws.serializeAttachment({ ...att, lastSignal: now })
      this.broadcast('console', JSON.stringify({ kind: 'signal', sig: m.sig, at: now }))
      return
    }
    // Camera ("rtc") and voice ("voice") setup: the same checks, each with its own rate limit.
    if (m.kind === 'rtc' || m.kind === 'voice') {
      const kind = m.kind
      if (typeof m.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(m.id)) return
      const recent = (att[kind] ?? []).filter((t) => now - t < 60_000)
      if (recent.length >= RTC_PER_MIN) return
      ws.serializeAttachment({ ...att, [kind]: [...recent, now] })
      if (m.bye === true) {
        this.broadcast('console', JSON.stringify({ kind, id: m.id, bye: true }))
        return
      }
      if (kind === 'voice' && typeof m.mic === 'boolean') {
        this.broadcast('console', JSON.stringify({ kind, id: m.id, mic: m.mic }))
        return
      }
      const sdp = m.sdp
      if (!sdp || sdp.type !== 'offer' || typeof sdp.sdp !== 'string') return
      this.broadcast('console', JSON.stringify({ kind, id: m.id, sdp: { type: 'offer', sdp: sdp.sdp } }))
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 ? 1000 : code)
    } catch {
      /* already closed */
    }
    this.sendViewerCount()
    if (this.ctx.getTags(ws).includes('console')) this.sendConsoleStatus()
  }

  async webSocketError(ws: WebSocket) {
    this.sendViewerCount()
    if (this.ctx.getTags(ws).includes('console')) this.sendConsoleStatus()
  }

  private open(tag: string) {
    return this.ctx.getWebSockets(tag).filter((w) => w.readyState === WebSocket.OPEN)
  }

  private broadcast(tag: string, msg: string) {
    for (const w of this.open(tag)) {
      try {
        w.send(msg)
      } catch {
        /* closing */
      }
    }
  }

  private sendConsoleStatus() {
    this.broadcast('viewer', JSON.stringify({ kind: 'console', on: this.open('console').length > 0 }))
  }

  private sendViewerCount() {
    this.broadcast('console', JSON.stringify({ kind: 'viewers', n: this.open('viewer').length }))
  }
}

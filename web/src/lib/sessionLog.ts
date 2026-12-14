/* The automatic session log. Every button press and stage change is recorded
   with its time, saved to the server every 20 seconds while the session runs,
   and once more at the end, so notes after the session take seconds. */
import { api } from './api'
import type { SessionEvent } from './types'

export class SessionLog {
  id: string | null = null
  readonly events: SessionEvent[] = []
  private t0 = Date.now()
  private timer: ReturnType<typeof setInterval> | null = null
  private savedCount = 0
  private saving = false

  /** A try run (`trial`) keeps its log in memory only: nothing reaches the server. */
  constructor(readonly trial = false) {}

  async start(body: { module: 'descent' | 'journey'; clientId: string | null; journeyId?: string | null; stressBefore: number | null }) {
    if (this.trial) {
      this.t0 = Date.now()
      return
    }
    const r = await api<{ session: { id: string } }>('/sessions', { body })
    this.id = r.session.id
    this.t0 = Date.now()
    this.timer = setInterval(() => void this.save(), 20_000)
  }

  /** Milliseconds since the session started. */
  now() {
    return Date.now() - this.t0
  }

  log(type: string, data: Record<string, unknown> = {}) {
    this.events.push({ t: this.now(), type, ...data })
  }

  async save() {
    if (!this.id || this.saving || this.events.length === this.savedCount) return
    this.saving = true
    const n = this.events.length
    try {
      await api(`/sessions/${this.id}`, { method: 'PATCH', body: { events: this.events } })
      this.savedCount = n
    } catch {
      // try again on the next tick
    } finally {
      this.saving = false
    }
  }

  stopAutosave() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  async finish(body: { stressAfter: number | null; notes: string; summary: Record<string, unknown> }) {
    this.stopAutosave()
    if (!this.id) return
    await api(`/sessions/${this.id}`, {
      method: 'PATCH',
      body: { ...body, events: this.events, ended: true },
    })
  }
}

export const EVENT_LABEL: Record<string, string> = {
  start: 'Session started',
  stage: 'Stage',
  deeper: 'Deeper',
  body: 'Body prompt',
  ground: 'Grounding',
  dip: 'Spoke over the sound',
  autopilot: 'Autopilot',
  pause: 'Paused',
  resume: 'Resumed',
  scene: 'Scene changed',
  depth: 'Depth set',
  block: 'Block',
  live: 'Spoken live',
  skip: 'Skipped',
  end: 'Session ended',
  fraction: 'Fractionation',
  kinesthetic: 'Kinesthetic prompt',
  sense: 'Sense prompt',
  imagery: 'Imagery',
  signal: 'Client signal',
  fixation: 'Fixation point',
  script: 'Script',
  'script-end': 'Script finished',
  breath: 'Breath pacer',
  camera: 'Client camera',
}

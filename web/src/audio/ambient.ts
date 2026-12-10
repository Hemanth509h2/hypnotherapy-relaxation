/* Nature sound, synthesised with the Web Audio API (filtered noise, slow LFOs and
   short oscillator chirps), so there are no audio files to ship.

   The same engine runs live (AudioContext) and offline (OfflineAudioContext) for
   the home-practice file. For that reason every random event (bird calls,
   crickets) is scheduled on the audio clock, never with timers alone: offline,
   all events for the whole length are placed up front.

   Signal path:
     layer → level gain (mixer, quick) → depth gain (depth thinning, slow) → bus
           → low-pass (depth) → duck → master → out
   Level and depth have separate gains, so a slow depth glide never holds back a
   mixer change.
*/

export type Layer = 'rain' | 'ocean' | 'stream' | 'wind' | 'leaves' | 'birds' | 'night' | 'pad'

export const LAYERS: { key: Layer; label: string }[] = [
  { key: 'rain', label: 'Rain' },
  { key: 'ocean', label: 'Waves' },
  { key: 'stream', label: 'Stream' },
  { key: 'wind', label: 'Wind' },
  { key: 'leaves', label: 'Leaves' },
  { key: 'birds', label: 'Birds' },
  { key: 'night', label: 'Crickets' },
  { key: 'pad', label: 'Music pad' },
]

/** The water sound each scene is built on (the mixer's "Water" slider). */
export type WaterLayer = 'rain' | 'ocean' | 'stream'

export type Levels = Record<Layer, number>

export interface SceneDef {
  key: string
  label: string
  /** Not offered in pickers: older keys kept so saved journeys still work. */
  hidden?: boolean
  water: WaterLayer
  levels: Partial<Levels>
  sky: [string, string]
  land: [string, string, string]
  sun: string
  particles: 'leaves' | 'sparkle' | 'rain' | 'mist' | 'fireflies'
  shape: 'hills' | 'waves' | 'mountains'
}

/* Each scene has four layers with their own sliders (water, birds, wind, leaves)
   plus an optional music pad. Depth thins them: birds fade first, then wind and
   leaves, leaving low water. */
const VIS = {
  forest: { sky: ['#d7eadf', '#93c2a8'], land: ['#5f8f74', '#3c6b55', '#244a3a'], sun: '#fff3cf', particles: 'leaves', shape: 'hills' },
  rain: { sky: ['#aeb9c2', '#6f7f8c'], land: ['#5e7369', '#465a51', '#33443d'], sun: '#dfe4e8', particles: 'rain', shape: 'hills' },
  ocean: { sky: ['#d6e8f1', '#9cc5da'], land: ['#6fa7c0', '#4b87a6', '#2e6585'], sun: '#fff1d6', particles: 'sparkle', shape: 'waves' },
  mountain: { sky: ['#e1ebf1', '#a6c6d4'], land: ['#8aa3b4', '#62808f', '#3f5d68'], sun: '#fff6e2', particles: 'mist', shape: 'mountains' },
  night: { sky: ['#24305a', '#0e1430'], land: ['#1d2a40', '#152033', '#0c1424'], sun: '#e9e6c9', particles: 'fireflies', shape: 'hills' },
} satisfies Record<string, Pick<SceneDef, 'sky' | 'land' | 'sun' | 'particles' | 'shape'>>

export const SCENES: SceneDef[] = [
  { key: 'none', label: 'Video sound only', water: 'stream', levels: {}, ...VIS.mountain },
  { key: 'forestRiver', label: 'Forest river', water: 'stream', levels: { stream: 0.7, birds: 0.45, wind: 0.2, leaves: 0.25 }, ...VIS.forest },
  { key: 'monsoon', label: 'Monsoon rain on leaves', water: 'rain', levels: { rain: 0.65, leaves: 0.35, wind: 0.15, birds: 0.05 }, ...VIS.rain },
  { key: 'ocean', label: 'Ocean shore', water: 'ocean', levels: { ocean: 0.75, wind: 0.2, birds: 0.1 }, ...VIS.ocean },
  { key: 'mountainWind', label: 'Mountain wind', water: 'stream', levels: { wind: 0.55, leaves: 0.2, birds: 0.15, stream: 0.2 }, ...VIS.mountain },
  { key: 'night', label: 'Night meadow', water: 'stream', levels: { night: 0.5, wind: 0.15, pad: 0.3 }, ...VIS.night },
  // Earlier scene keys, still used by saved journeys.
  { key: 'forest', label: 'Forest', hidden: true, water: 'stream', levels: { wind: 0.35, birds: 0.55, stream: 0.2 }, ...VIS.forest },
  { key: 'rain', label: 'Gentle rain', hidden: true, water: 'rain', levels: { rain: 0.6, pad: 0.25, wind: 0.12 }, ...VIS.rain },
  { key: 'river', label: 'Mountain river', hidden: true, water: 'stream', levels: { stream: 0.6, birds: 0.3, wind: 0.15 }, ...VIS.mountain },
]

export const SCENE_BY_KEY: Record<string, SceneDef> = Object.fromEntries(SCENES.map((s) => [s.key, s]))

/** Scenes offered in pickers. */
export const PICK_SCENES = SCENES.filter((s) => !s.hidden)
/** Scenes that make their own sound (for home audio, where there is no video). */
export const SOUND_SCENES = PICK_SCENES.filter((s) => s.key !== 'none')
export const DEFAULT_SCENE = 'forestRiver'

export function sceneLevels(scene: string): Levels {
  const base: Levels = { rain: 0, ocean: 0, stream: 0, wind: 0, leaves: 0, birds: 0, night: 0, pad: 0 }
  return { ...base, ...(SCENE_BY_KEY[scene]?.levels ?? SCENE_BY_KEY[DEFAULT_SCENE].levels) }
}

const MASTER = 0.55

type Stopper = () => void

function noise(ctx: BaseAudioContext, kind: 'brown' | 'pink', seconds = 6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  if (kind === 'brown') {
    let last = 0
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      d[i] = last * 3.5
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    }
  }
  // Cross-fade the ends so the loop point is inaudible.
  const fade = Math.floor(ctx.sampleRate * 0.05)
  for (let i = 0; i < fade; i++) {
    const a = i / fade
    d[i] = d[i] * a + d[len - fade + i] * (1 - a)
  }
  return buf
}

export class Ambient {
  readonly ctx: BaseAudioContext
  private offlineUntil: number | null
  private bus: GainNode
  private filter: BiquadFilterNode
  private duckGain: GainNode
  private master: GainNode
  private gains = {} as Record<Layer, GainNode> // level gains (the mixer)
  private depthGains = {} as Record<Layer, GainNode>
  private levels: Levels
  private depth = 0
  private stoppers: Stopper[] = []
  private sources: AudioScheduledSourceNode[] = []
  private brown: AudioBuffer
  private pink: AudioBuffer
  private padOscs: OscillatorNode[] = []
  private startAt: number

  /**
   * @param offlineUntil for an OfflineAudioContext, the render length in seconds;
   *   events are then scheduled up front for the whole length.
   */
  constructor(ctx: BaseAudioContext, out: AudioNode, levels: Levels, opts: { offlineUntil?: number; at?: number } = {}) {
    this.ctx = ctx
    this.offlineUntil = opts.offlineUntil ?? null
    this.levels = { ...levels }
    this.startAt = opts.at ?? ctx.currentTime
    this.brown = noise(ctx, 'brown')
    this.pink = noise(ctx, 'pink')

    this.bus = ctx.createGain()
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.Q.value = 0.5
    this.filter.frequency.value = this.cutoff(0)
    this.duckGain = ctx.createGain()
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.bus.connect(this.filter).connect(this.duckGain).connect(this.master).connect(out)

    for (const { key } of LAYERS) {
      const g = ctx.createGain()
      g.gain.value = this.levels[key] ?? 0
      const dg = ctx.createGain()
      dg.gain.value = this.depthMod(key)
      g.connect(dg).connect(this.bus)
      this.gains[key] = g
      this.depthGains[key] = dg
    }
    this.buildRain()
    this.buildOcean()
    this.buildStream()
    this.buildWind()
    this.buildLeaves()
    this.buildBirds()
    this.buildNight()
    this.buildPad()

    // Fade in.
    const t = this.startAt
    this.master.gain.setValueAtTime(0, t)
    this.master.gain.linearRampToValueAtTime(this.masterTarget(), t + 3)
  }

  /* ---------------------------------------------------------- controls */

  setLevels(levels: Partial<Levels>, rampS = 0.6) {
    Object.assign(this.levels, levels)
    const at = this.ctx.currentTime
    for (const { key } of LAYERS) {
      const p = this.gains[key].gain
      p.cancelScheduledValues(at)
      p.setTargetAtTime(this.levels[key] ?? 0, at, Math.max(0.01, rampS / 3))
    }
  }

  getLevels(): Levels {
    return { ...this.levels }
  }

  /** Depth 0..1 changes sound and visuals together: darker, softer, fewer birds. */
  setDepth(depth: number, at = this.ctx.currentTime, timeConstant = 2.5) {
    this.depth = Math.max(0, Math.min(1, depth))
    this.filter.frequency.setTargetAtTime(this.cutoff(this.depth), at, timeConstant)
    for (const { key } of LAYERS) this.depthGains[key].gain.setTargetAtTime(this.depthMod(key), at, timeConstant / 2)
    this.master.gain.setTargetAtTime(this.masterTarget(), at + 0.01, timeConstant)
    // The music pad sinks slightly in pitch as the session deepens (up to 1.2 semitones).
    for (const o of this.padOscs) o.detune.setTargetAtTime(-120 * this.depth, at, timeConstant * 2)
  }

  /** 1 = full volume. Used while the therapist speaks, and under narration. */
  duck(amount: number, at = this.ctx.currentTime, timeConstant = 0.15) {
    this.duckGain.gain.setTargetAtTime(amount, at, timeConstant)
  }

  fadeOut(at: number, seconds: number) {
    this.master.gain.cancelScheduledValues(at)
    this.master.gain.setTargetAtTime(0, at, seconds / 4)
  }

  stop(fadeS = 1.2) {
    const now = this.ctx.currentTime
    this.fadeOut(now, fadeS)
    for (const s of this.stoppers) s()
    this.stoppers = []
    const sources = this.sources
    this.sources = []
    setTimeout(() => {
      for (const s of sources) {
        try {
          s.stop()
        } catch {}
      }
      this.master.disconnect()
    }, fadeS * 1000 + 300)
  }

  /* ---------------------------------------------------------- internals */

  private cutoff(d: number) {
    return 11000 * Math.pow(0.13, d)
  }

  private masterTarget() {
    return MASTER * (1 - 0.25 * this.depth)
  }

  /** How depth thins the soundscape: birds fade first, then wind and leaves, leaving
      low water. At depth 0.8 only water (and the pad) remain. */
  private depthMod(layer: Layer) {
    const d = this.depth
    const fade = (from: number, to: number) => Math.min(1, Math.max(0, 1 - (d - from) / (to - from)))
    const mod =
      layer === 'birds'
        ? fade(0.1, 0.6)
        : layer === 'wind'
          ? fade(0.4, 0.85)
          : layer === 'leaves'
            ? fade(0.35, 0.8)
            : layer === 'night'
              ? 1 - 0.5 * d
              : layer === 'pad'
                ? 0.6 + 0.8 * d
                : 1 - 0.2 * d // water
    return Math.max(0, mod)
  }

  private loop(buf: AudioBuffer) {
    const s = this.ctx.createBufferSource()
    s.buffer = buf
    s.loop = true
    s.start(this.startAt, Math.random() * buf.duration)
    this.sources.push(s)
    return s
  }

  private osc(type: OscillatorType, freq: number) {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.value = freq
    o.start(this.startAt)
    this.sources.push(o)
    return o
  }

  /** Slow wobble on an AudioParam. */
  private lfo(freq: number, amount: number, target: AudioParam, phaseOsc?: OscillatorNode) {
    const o = phaseOsc ?? this.osc('sine', freq)
    const g = this.ctx.createGain()
    g.gain.value = amount
    o.connect(g).connect(target)
    return o
  }

  private filt(type: BiquadFilterType, freq: number, q = 0.7) {
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }

  private gain(v: number) {
    const g = this.ctx.createGain()
    g.gain.value = v
    return g
  }

  /** Calls fire(at) at random gaps, on the audio clock. */
  private events(gap: () => number, fire: (at: number) => void, firstDelay = 1) {
    let next = this.startAt + firstDelay
    if (this.offlineUntil !== null) {
      while (next < this.offlineUntil - 1) {
        fire(next)
        next += gap()
      }
      return
    }
    const tick = () => {
      const now = this.ctx.currentTime
      const horizon = now + 2.5
      while (next < horizon) {
        if (next >= now) fire(next)
        next += gap()
      }
    }
    tick()
    const id = setInterval(tick, 500)
    this.stoppers.push(() => clearInterval(id))
  }

  private buildRain() {
    const out = this.gains.rain
    const hiss = this.loop(this.pink)
    hiss.connect(this.filt('highpass', 700)).connect(this.filt('lowpass', 7500)).connect(this.gain(0.7)).connect(out)
    const body = this.loop(this.brown)
    body.connect(this.filt('lowpass', 900)).connect(this.gain(0.45)).connect(out)
    const swell = this.gain(0.85)
    this.lfo(0.07, 0.15, swell.gain)
    const patter = this.loop(this.pink)
    patter.connect(this.filt('bandpass', 3200, 1.4)).connect(swell).connect(this.gain(0.35)).connect(out)
  }

  private buildOcean() {
    const out = this.gains.ocean
    // One slow oscillator drives both the swell and the brightness, so they move together.
    const wave = this.osc('sine', 0.09)
    const surf = this.loop(this.brown)
    const lp = this.filt('lowpass', 520, 0.6)
    this.lfo(0, 380, lp.frequency, wave)
    const g = this.gain(0.75)
    this.lfo(0, 0.45, g.gain, wave)
    surf.connect(lp).connect(g).connect(out)
    const foam = this.loop(this.pink)
    const fg = this.gain(0.1)
    this.lfo(0, 0.09, fg.gain, wave)
    foam.connect(this.filt('highpass', 2200)).connect(fg).connect(out)
  }

  private buildStream() {
    const out = this.gains.stream
    const low = this.loop(this.brown)
    low.connect(this.filt('lowpass', 450)).connect(this.gain(0.5)).connect(out)
    const mid = this.loop(this.pink)
    mid.connect(this.filt('bandpass', 950, 0.8)).connect(this.gain(0.6)).connect(out)
    const babble = this.loop(this.pink)
    const bp = this.filt('bandpass', 2600, 1.6)
    this.lfo(0.37, 700, bp.frequency)
    const bg = this.gain(0.3)
    this.lfo(2.3, 0.12, bg.gain)
    babble.connect(bp).connect(bg).connect(out)
  }

  private buildWind() {
    const out = this.gains.wind
    const a = this.loop(this.pink)
    const bp = this.filt('bandpass', 420, 0.9)
    this.lfo(0.055, 240, bp.frequency)
    const g = this.gain(0.6)
    this.lfo(0.041, 0.4, g.gain)
    a.connect(bp).connect(g).connect(out)
    const b = this.loop(this.pink)
    const bp2 = this.filt('bandpass', 950, 2.2)
    this.lfo(0.083, 380, bp2.frequency)
    const g2 = this.gain(0.22)
    this.lfo(0.067, 0.2, g2.gain)
    b.connect(bp2).connect(g2).connect(out)
  }

  /** Leaves: a soft high rustle that swells with slow gusts, plus occasional rustles. */
  private buildLeaves() {
    const out = this.gains.leaves
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)
    const bed = this.loop(this.pink)
    const g = this.gain(0.32)
    this.lfo(0.09, 0.2, g.gain)
    const flutter = this.gain(1)
    this.lfo(6.5, 0.22, flutter.gain)
    bed.connect(this.filt('highpass', 2200)).connect(this.filt('bandpass', 4800, 0.6)).connect(flutter).connect(g).connect(out)
    this.events(
      () => rnd(0.6, 2.2),
      (t) => {
        const src = this.ctx.createBufferSource()
        src.buffer = this.pink
        const dur = rnd(0.25, 0.8)
        const e = this.ctx.createGain()
        e.gain.setValueAtTime(0.0001, t)
        e.gain.exponentialRampToValueAtTime(rnd(0.12, 0.3), t + dur * 0.3)
        e.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        src.connect(this.filt('bandpass', rnd(2500, 6000), 0.9)).connect(e).connect(out)
        src.start(t, Math.random() * (this.pink.duration - 1))
        src.stop(t + dur + 0.05)
      },
      0.5,
    )
  }

  private chirp(out: AudioNode, t: number, f0: number, f1: number, dur: number, vol: number) {
    const ctx = this.ctx
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + dur + 0.03)
  }

  private buildBirds() {
    const out = this.gains.birds
    const pan = (p: number) => {
      if (typeof this.ctx.createStereoPanner !== 'function') return out
      const n = this.ctx.createStereoPanner()
      n.pan.value = p
      n.connect(out)
      return n
    }
    const voices = [pan(-0.6), pan(0.1), pan(0.7)]
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)
    this.events(
      () => rnd(2.5, 7),
      (t) => {
        const v = voices[Math.floor(Math.random() * voices.length)]
        const kind = Math.random()
        if (kind < 0.55) {
          // warble: a quick run of short notes
          const n = 3 + Math.floor(Math.random() * 4)
          const base = rnd(2800, 4000)
          for (let i = 0; i < n; i++) {
            const f = base * rnd(0.9, 1.15)
            this.chirp(v, t + i * rnd(0.09, 0.14), f, f * rnd(1.05, 1.3), rnd(0.06, 0.1), 0.18)
          }
        } else if (kind < 0.85) {
          // two-note whistle
          const f = rnd(1700, 2400)
          this.chirp(v, t, f, f * 1.08, 0.28, 0.16)
          this.chirp(v, t + 0.38, f * 1.18, f * 1.02, 0.32, 0.14)
        } else {
          // far-off coo
          const f = rnd(550, 700)
          this.chirp(v, t, f, f * 0.92, 0.45, 0.09)
          this.chirp(v, t + 0.6, f * 0.96, f * 0.88, 0.55, 0.08)
        }
      },
      0.8,
    )
  }

  private buildNight() {
    const out = this.gains.night
    const bed = this.loop(this.brown)
    bed.connect(this.filt('lowpass', 300)).connect(this.gain(0.25)).connect(out)
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)
    const cricket = (freq: number, panV: number) => {
      let dest: AudioNode = out
      if (typeof this.ctx.createStereoPanner === 'function') {
        const p = this.ctx.createStereoPanner()
        p.pan.value = panV
        p.connect(out)
        dest = p
      }
      this.events(
        () => rnd(0.7, 1.6),
        (t) => {
          const o = this.ctx.createOscillator()
          o.type = 'sine'
          o.frequency.value = freq * rnd(0.99, 1.01)
          const g = this.ctx.createGain()
          g.gain.setValueAtTime(0, t)
          const pulses = 3 + Math.floor(Math.random() * 3)
          for (let i = 0; i < pulses; i++) {
            const s = t + i * 0.055
            g.gain.setValueAtTime(0, s)
            g.gain.linearRampToValueAtTime(0.06, s + 0.008)
            g.gain.linearRampToValueAtTime(0, s + 0.03)
          }
          o.connect(g).connect(dest)
          o.start(t)
          o.stop(t + pulses * 0.055 + 0.05)
        },
        rnd(0.2, 1),
      )
    }
    cricket(4400, -0.5)
    cricket(4750, 0.55)
  }

  private buildPad() {
    const out = this.gains.pad
    const lp = this.filt('lowpass', 850, 0.4)
    const g = this.gain(0.16)
    this.lfo(0.045, 0.05, g.gain)
    lp.connect(g).connect(out)
    const notes: [OscillatorType, number, number][] = [
      ['triangle', 110, 0.5],
      ['sine', 164.81, 0.45],
      ['sine', 220.6, 0.35],
      ['sine', 329.2, 0.18],
    ]
    for (const [type, f, v] of notes) {
      const o = this.osc(type, f)
      this.padOscs.push(o)
      o.connect(this.gain(v)).connect(lp)
    }
  }
}

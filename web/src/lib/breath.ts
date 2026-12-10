/* The breath pacer's plan. It starts at the client's own breathing rate and glides
   down to about 6 breaths a minute over three minutes, so the slowing is never
   forced. The rate is a piecewise-linear line of [seconds since epoch, breaths per
   minute] points; the phase is its integral, so every screen computes the same
   breath from the same plan and a shared clock.

   Modes: "even" (in 40 %, out 60 %) and "sigh" (cyclic sighing: a full inhale, a
   short second inhale, then a long exhale). */

export type BreathMode = 'even' | 'sigh'
export type BreathPhase = 'in' | 'in2' | 'out'

export interface BreathPlan {
  epoch: number // Date.now() when the plan started (console clock; converted per device)
  points: [number, number][] // [seconds since epoch, breaths per minute], ascending
  mode: BreathMode
}

export const TARGET_BPM = 6
export const GLIDE_S = 180

export function glidePlan(startBpm: number, mode: BreathMode, epoch = Date.now()): BreathPlan {
  const start = Math.max(4, Math.min(24, startBpm))
  return { epoch, mode, points: start > TARGET_BPM ? [[0, start], [GLIDE_S, TARGET_BPM]] : [[0, start]] }
}

/** Breaths per minute at t seconds. */
export function bpmAt(plan: BreathPlan, t: number): number {
  const pts = plan.points
  if (t <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) {
    const [t1, b1] = pts[i]
    if (t <= t1) {
      const [t0, b0] = pts[i - 1]
      return b0 + ((b1 - b0) * (t - t0)) / (t1 - t0)
    }
  }
  return pts[pts.length - 1][1]
}

/** Breath cycles completed by t seconds (the integral of the rate). */
export function cyclesAt(plan: BreathPlan, t: number): number {
  const pts = plan.points
  if (t <= pts[0][0]) return ((t - pts[0][0]) * pts[0][1]) / 60
  let c = 0
  for (let i = 1; i < pts.length; i++) {
    const [t0, b0] = pts[i - 1]
    const [t1, b1] = pts[i]
    const end = Math.min(t, t1)
    const dt = end - t0
    c += (b0 * dt + ((b1 - b0) / (t1 - t0)) * (dt * dt) / 2) / 60
    if (t <= t1) return c
  }
  const [tl, bl] = pts[pts.length - 1]
  return c + ((t - tl) * bl) / 60
}

/** From now on, glide from the current rate to `bpm` over `overS` seconds. */
export function rampTo(plan: BreathPlan, bpm: number, overS: number, now = Date.now()): BreathPlan {
  const t = (now - plan.epoch) / 1000
  const kept = plan.points.filter(([pt]) => pt < t)
  return { ...plan, points: [...kept, [t, bpmAt(plan, t)], [t + overS, bpm]] }
}

/** Where in the breath we are: phase, circle size 0..1, and the current rate. */
export function breathAt(plan: BreathPlan, now = Date.now()) {
  const t = (now - plan.epoch) / 1000
  const f = ((cyclesAt(plan, t) % 1) + 1) % 1
  const bpm = bpmAt(plan, t)
  if (plan.mode === 'sigh') {
    if (f < 0.3) return { phase: 'in' as BreathPhase, scale: (f / 0.3) * 0.8, bpm }
    if (f < 0.4) return { phase: 'in2' as BreathPhase, scale: 0.8 + ((f - 0.3) / 0.1) * 0.2, bpm }
    return { phase: 'out' as BreathPhase, scale: 1 - (f - 0.4) / 0.6, bpm }
  }
  if (f < 0.4) return { phase: 'in' as BreathPhase, scale: f / 0.4, bpm }
  return { phase: 'out' as BreathPhase, scale: 1 - (f - 0.4) / 0.6, bpm }
}

/* The session map every hypnotherapist already uses: alert, relaxed, deep, return.
   Brainwave names are targets only (there is no EEG in this version), so they are
   shown to the therapist and never to the client. */

export type Stage = 'alert' | 'relaxed' | 'deep' | 'return'
export type Lang = 'en' | 'hi'

export const STAGES: Stage[] = ['alert', 'relaxed', 'deep', 'return']

export const STAGE_INFO: Record<
  Stage,
  { label: string; wave: string; dial: string; client: Record<Lang, string>; color: string; soft: string; depth: number }
> = {
  alert: {
    label: 'Alert',
    wave: 'Beta, 13–30 Hz',
    dial: '0–3',
    client: { en: 'Settling in', hi: 'सहज हो रहे हैं' },
    color: 'var(--color-alert)',
    soft: '#f3e6cc',
    depth: 0.12,
  },
  relaxed: {
    label: 'Relaxed',
    wave: 'Alpha target, 8–12 Hz',
    dial: '4–6',
    client: { en: 'Relaxing', hi: 'आराम कर रहे हैं' },
    color: 'var(--color-relaxed)',
    soft: '#e2f6a0',
    depth: 0.42,
  },
  deep: {
    label: 'Deep',
    wave: 'Theta target, 4–8 Hz',
    dial: '7–10',
    client: { en: 'Deeper', hi: 'और गहरे' },
    color: 'var(--color-deep)',
    soft: '#e0e3f3',
    depth: 0.78,
  },
  return: {
    label: 'Return',
    wave: 'Back to beta',
    dial: 'to 0',
    client: { en: 'Coming back', hi: 'वापस आ रहे हैं' },
    color: 'var(--color-return)',
    soft: '#ffe2dc',
    depth: 0,
  },
}

/** Depth is kept as 0 to 100 and shown to the therapist as a 0 to 10 dial:
    0–3 Alert (beta), 4–6 Relaxed (alpha), 7–10 Deep (theta). */
export const DEPTH_BANDS: Record<Exclude<Stage, 'return'>, [number, number]> = {
  alert: [0, 35],
  relaxed: [35, 65],
  deep: [65, 100],
}

/** The 0–10 dial reading for a 0–100 depth. */
export const dial = (depth: number) => (Math.round(depth) / 10).toFixed(1)

export function stageForDepth(depth: number): Exclude<Stage, 'return'> {
  if (depth >= DEPTH_BANDS.deep[0]) return 'deep'
  if (depth >= DEPTH_BANDS.relaxed[0]) return 'relaxed'
  return 'alert'
}

export const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'हिन्दी (Hindi)' }

/** Breathing patterns in seconds: in, hold, out, hold. Out-breath longer than in calms. */
export interface BreathPattern {
  inS: number
  holdS: number
  outS: number
  rest: number
}

export const BREATH_FOR_STAGE: Record<Stage, BreathPattern> = {
  alert: { inS: 4, holdS: 0, outS: 5, rest: 1 },
  relaxed: { inS: 4, holdS: 1, outS: 6, rest: 1 },
  deep: { inS: 4, holdS: 2, outS: 7, rest: 2 },
  return: { inS: 3, holdS: 0, outS: 3, rest: 0 },
}

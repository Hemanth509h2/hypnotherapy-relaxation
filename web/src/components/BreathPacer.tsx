import { useEffect, useState } from 'react'
import { breathAt, type BreathPlan } from '../lib/breath'
import type { BreathPattern, Lang } from '../lib/stages'

const WORDS = {
  en: { in: 'Breathe in', in2: 'A little more', hold: 'Hold', out: 'Breathe out', rest: 'Rest' },
  hi: { in: 'साँस अंदर', in2: 'थोड़ा और', hold: 'रोकें', out: 'साँस बाहर', rest: 'आराम' },
}

/** Where in the breath cycle we are, from a shared start time (so two windows agree). */
export function breathPhase(p: BreathPattern, epoch: number, now = Date.now()) {
  const cycle = p.inS + p.holdS + p.outS + p.rest
  let t = (((now - epoch) / 1000) % cycle + cycle) % cycle
  if (t < p.inS) return { phase: 'in' as const, scale: t / p.inS, left: p.inS - t }
  t -= p.inS
  if (t < p.holdS) return { phase: 'hold' as const, scale: 1, left: p.holdS - t }
  t -= p.holdS
  if (t < p.outS) return { phase: 'out' as const, scale: 1 - t / p.outS, left: p.outS - t }
  t -= p.outS
  return { phase: 'rest' as const, scale: 0, left: p.rest - t }
}

/** A soft circle that grows on the in-breath and shrinks on the out-breath. Give it
    either a plan (gliding rate, cyclic sighing) or a fixed pattern with its start time. */
export function BreathPacer({
  plan,
  pattern,
  epoch = 0,
  lang = 'en',
  size = 220,
  showWords = true,
  tone = 'light',
  frozenAt = null,
}: {
  plan?: BreathPlan
  pattern?: BreathPattern
  epoch?: number
  lang?: Lang
  size?: number
  showWords?: boolean
  tone?: 'light' | 'dark'
  /** While paused: show the breath as it was at this moment. */
  frozenAt?: number | null
}) {
  const [tickNow, setNow] = useState(Date.now())
  const now = frozenAt ?? tickNow
  useEffect(() => {
    if (frozenAt) return
    let raf = 0
    const tick = () => {
      setNow(Date.now())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frozenAt])
  const { phase, scale } = plan
    ? breathAt(plan, now)
    : breathPhase(pattern ?? { inS: 4, holdS: 0, outS: 6, rest: 0 }, epoch, now)
  // ease in and out so the circle moves like a breath, not a machine
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * scale)
  const r = size * (0.22 + 0.24 * eased)
  const stroke = tone === 'light' ? 'rgba(255,255,255,0.9)' : '#0b0b0b'
  const fill = tone === 'light' ? 'rgba(255,255,255,0.18)' : 'rgba(198,244,58,0.35)'
  return (
    <div className="flex flex-col items-center" aria-live="off">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={size * 0.46} fill="none" stroke={stroke} strokeOpacity={0.25} strokeWidth={1.5} />
        <circle cx={size / 2} cy={size / 2} r={r} fill={fill} stroke={stroke} strokeWidth={2.5} />
      </svg>
      {showWords && (
        <div
          className={`mt-2 text-xl font-medium tracking-wide ${lang === 'hi' ? 'hi' : ''}`}
          style={{ color: tone === 'light' ? 'rgba(255,255,255,0.92)' : '#0b0b0b', textShadow: tone === 'light' ? '0 1px 8px rgba(0,0,0,0.4)' : undefined }}
        >
          {WORDS[lang][phase]}
        </div>
      )}
    </div>
  )
}

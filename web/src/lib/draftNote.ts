/* A draft session note, written from the session's own timeline with a fixed
   template. Nothing is sent anywhere: it is built in the browser, and the therapist
   edits it before saving. */
import { mmss } from './format'
import { dial, STAGE_INFO, type Stage } from './stages'
import type { SessionEvent } from './types'

const at = (e: SessionEvent) => mmss(e.t / 1000)
const count = (evs: SessionEvent[], type: string) => evs.filter((e) => e.type === type).length
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

export function draftNote({
  title,
  events,
  summary,
  stressBefore,
  stressAfter,
}: {
  title: string
  events: SessionEvent[]
  summary: Record<string, unknown>
  stressBefore: number | null
  stressAfter: number | null
}): string {
  const out: string[] = []
  const dur = Number(summary.durationS ?? 0)
  const plan = summary.plannedMin ? ` of a ${summary.plannedMin}-minute plan` : ''
  out.push(`${title}: ${mmss(dur)}${plan}.${summary.scene ? ` Scene: ${summary.scene}${summary.backdrop ? `, ${summary.backdrop}` : ''}.` : ''}`)
  if (stressBefore !== null || stressAfter !== null) {
    const change = stressBefore !== null && stressAfter !== null ? ` (${stressAfter - stressBefore > 0 ? '+' : ''}${stressAfter - stressBefore})` : ''
    out.push(`Stress ${stressBefore ?? '–'} → ${stressAfter ?? '–'} out of 10${change}.`)
  }

  const scripts = events.filter((e) => e.type === 'script').map((e) => `${e.title} at ${at(e)}`)
  if (scripts.length) out.push(`Scripts: ${list(scripts)}.`)

  const reached = (['relaxed', 'deep'] as Stage[])
    .map((st) => events.find((e) => e.type === 'stage' && e.stage === st))
    .filter(Boolean)
    .map((e) => `${STAGE_INFO[e!.stage as Stage].label} at ${at(e!)}`)
  if (reached.length) out.push(`Reached ${list(reached)}.`)
  if (summary.maxDepth !== undefined) out.push(`Deepest point on the dial: ${dial(Number(summary.maxDepth))} of 10.`)

  const used: string[] = []
  const fr = count(events, 'fraction')
  if (fr) used.push(`${fr} fractionation cycle${fr > 1 ? 's' : ''}`)
  const kin = events.filter((e) => e.type === 'kinesthetic').map((e) => String(e.kind).toLowerCase())
  if (kin.length) used.push(`kinesthetic prompts (${list([...new Set(kin)])})`)
  const body = count(events, 'body')
  if (body) used.push(`${body} body prompt${body > 1 ? 's' : ''}`)
  const fix = events.find((e) => e.type === 'fixation' && e.action === 'fade')
  if (fix) used.push(`eye fixation, eyelids suggested heavy at ${at(fix)}`)
  if (used.length) out.push(`Used: ${list(used)}.`)

  const senses = events.filter((e) => e.type === 'sense').map((e) => String(e.sense))
  if (senses.length) {
    const by = ['See', 'Hear', 'Feel'].map((s) => `${s.toLowerCase()} ${senses.filter((x) => x === s).length}`)
    out.push(`Sense prompts: ${by.join(', ')}.`)
  }

  const imagery = events.filter((e) => e.type === 'imagery').map((e) => `${e.label} at ${at(e)} (dial ${e.dial})`)
  if (imagery.length) out.push(`Imagery: ${list(imagery)}.`)

  const sig = events.filter((e) => e.type === 'signal')
  if (sig.length) {
    const yes = sig.filter((e) => e.sig === 'yes').length
    const pause = sig.filter((e) => e.sig === 'pause').length
    const seen = sig.filter((e) => e.sig === 'seen').length
    const parts = [yes && `${yes} “yes” from the client's device`, pause && `${pause} “pause”`, seen && `${seen} seen in the room`].filter(Boolean) as string[]
    out.push(`Client signals: ${list(parts)}.`)
  }

  const g = events.find((e) => e.type === 'ground')
  if (g) out.push(`Grounding used at ${at(g)}${g.atStage ? ` (from ${STAGE_INFO[g.atStage as Stage]?.label})` : ''}.`)
  const end = events.find((e) => e.type === 'end')
  if (end) out.push(`Ended: ${end.reason}.`)
  return out.join('\n')
}

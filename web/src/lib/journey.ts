import { BLOCKS, PROTOCOL_BY_KEY, estimateSpeechS, type BlockDef } from '../data/protocols'
import { recKey } from './recordings'
import type { Lang, Stage } from './stages'
import type { JourneyPlan, PlanBlock, Recording } from './types'

/** The step a plan entry stands for: the therapist's own words, or the library block. */
export function blockDef(b: PlanBlock | undefined): BlockDef | undefined {
  if (!b) return undefined
  const c = b.custom
  if (!c) {
    const def = BLOCKS[b.key]
    return def && { ...def, title: b.title ?? def.title, video: b.video ?? def.video }
  }
  const lib = c.from ? BLOCKS[c.from] : undefined
  return {
    key: b.key,
    title: c.title || 'Untitled step',
    stage: c.stage,
    kind: 'standard',
    group: lib?.group ?? 'common',
    pauseAfterS: b.pauseAfterS,
    cue: { en: [c.text], hi: [c.text] },
    script: { en: c.text, hi: c.text },
    video: c.video,
  }
}

export const newCustomKey = () => `custom.${Math.random().toString(36).slice(2, 10)}`

export function planFromProtocol(protocolKey: string): JourneyPlan {
  const p = PROTOCOL_BY_KEY[protocolKey]
  return withProtocolClips(protocolKey, {
    blocks: (p?.blocks ?? []).map((key) => ({ key, pauseAfterS: BLOCKS[key].pauseAfterS })),
    scene: protocolKey === 'safeplace' ? 'ocean' : protocolKey === 'autogenic' ? 'monsoon' : 'forestRiver',
    leadInS: 6,
  })
}

/** Gives each library step the protocol's clip and name for it (also for journeys saved before they existed). */
export function withProtocolClips(protocolKey: string, plan: JourneyPlan): JourneyPlan {
  const { clips = {}, titles = {} } = PROTOCOL_BY_KEY[protocolKey] ?? {}
  return {
    ...plan,
    blocks: plan.blocks.map((b) => (b.custom ? b : { ...b, video: clips[b.key] ?? b.video, title: titles[b.key] ?? b.title })),
  }
}

/** Length of one block: the recording if there is one, otherwise a reading estimate. */
export function blockSeconds(b: PlanBlock, lang: Lang, recs: Map<string, Recording>) {
  const def = blockDef(b)
  if (!def) return 0
  const r = recs.get(recKey(b.key, lang))
  return (r ? r.duration_s : estimateSpeechS(def.script[lang], lang)) + b.pauseAfterS
}

export function planSeconds(plan: JourneyPlan, lang: Lang, recs: Map<string, Recording>) {
  return plan.leadInS + plan.blocks.reduce((a, b) => a + blockSeconds(b, lang, recs), 0) + 10
}

export function stageSeconds(plan: JourneyPlan, lang: Lang, recs: Map<string, Recording>): Record<Stage, number> {
  const out: Record<Stage, number> = { alert: 0, relaxed: 0, deep: 0, return: 0 }
  for (const b of plan.blocks) {
    const def = blockDef(b)
    if (def) out[def.stage] += blockSeconds(b, lang, recs)
  }
  out.alert += plan.leadInS
  return out
}

export function missingRecordings(plan: JourneyPlan, lang: Lang, recs: Map<string, Recording>) {
  return plan.blocks.filter((b) => blockDef(b) && !recs.get(recKey(b.key, lang))).map((b) => blockDef(b)!)
}

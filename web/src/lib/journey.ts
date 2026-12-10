import { BLOCKS, PROTOCOL_BY_KEY, estimateSpeechS } from '../data/protocols'
import { recKey } from './recordings'
import type { Lang, Stage } from './stages'
import type { JourneyPlan, PlanBlock, Recording } from './types'

export function planFromProtocol(protocolKey: string): JourneyPlan {
  const p = PROTOCOL_BY_KEY[protocolKey]
  return {
    blocks: (p?.blocks ?? []).map((key) => ({ key, pauseAfterS: BLOCKS[key].pauseAfterS })),
    scene: protocolKey === 'safeplace' ? 'ocean' : protocolKey === 'autogenic' ? 'monsoon' : 'forestRiver',
    leadInS: 6,
  }
}

/** Length of one block: the recording if there is one, otherwise a reading estimate. */
export function blockSeconds(b: PlanBlock, lang: Lang, recs: Map<string, Recording>) {
  const def = BLOCKS[b.key]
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
    const def = BLOCKS[b.key]
    if (def) out[def.stage] += blockSeconds(b, lang, recs)
  }
  out.alert += plan.leadInS
  return out
}

export function missingRecordings(plan: JourneyPlan, lang: Lang, recs: Map<string, Recording>) {
  return plan.blocks.filter((b) => BLOCKS[b.key] && !recs.get(recKey(b.key, lang))).map((b) => BLOCKS[b.key])
}

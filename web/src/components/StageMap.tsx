import { STAGE_INFO, STAGES, type Stage } from '../lib/stages'

/** The session map, alert → relaxed → deep → return, with progress through it. */
export function StageMap({
  durations,
  current,
  progress,
  showWaves = true,
}: {
  durations: Record<Stage, number>
  current: Stage
  /** 0..1 through the current stage */
  progress: number
  showWaves?: boolean
}) {
  const total = STAGES.reduce((s, k) => s + Math.max(durations[k], 0.0001), 0)
  const idx = STAGES.indexOf(current)
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-line">
        {STAGES.map((s, i) => {
          const w = (Math.max(durations[s], 0.0001) / total) * 100
          const fill = i < idx ? 1 : i === idx ? Math.min(1, Math.max(0, progress)) : 0
          return (
            <div key={s} className="relative h-full" style={{ width: `${w}%`, background: STAGE_INFO[s].soft }}>
              <div className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${fill * 100}%`, background: STAGE_INFO[s].color }} />
              {i > 0 && <div className="absolute inset-y-0 left-0 w-0.5 bg-surface" />}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex w-full">
        {STAGES.map((s, i) => {
          const w = (Math.max(durations[s], 0.0001) / total) * 100
          return (
            <div key={s} style={{ width: `${w}%` }} className="min-w-0 pr-1" title={STAGE_INFO[s].label}>
              {w >= 14 && (
              <div className={`truncate text-sm font-semibold ${i === idx ? '' : 'text-faint'}`} style={i === idx ? { color: STAGE_INFO[s].color } : undefined}>
                {STAGE_INFO[s].label}
              </div>
              )}
              {showWaves && w >= 14 && <div className="truncate text-[11px] text-faint">{STAGE_INFO[s].wave}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

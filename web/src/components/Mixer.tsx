import { LAYERS, SCENE_BY_KEY, type Layer, type Levels } from '../audio/ambient'

const WATER_LABEL: Record<string, string> = { stream: 'Water (river)', rain: 'Water (rain)', ocean: 'Water (waves)' }

/** The scene's four layers (water, birds, wind, leaves) and the music pad, with the
    other sounds tucked away under "More sounds". */
export function Mixer({ levels, scene, onChange }: { levels: Levels; scene: string; onChange: (layer: Layer, v: number) => void }) {
  const water = SCENE_BY_KEY[scene]?.water ?? 'stream'
  const main: { key: Layer; label: string }[] = [
    { key: water, label: WATER_LABEL[water] },
    { key: 'birds', label: 'Birds' },
    { key: 'wind', label: 'Wind' },
    { key: 'leaves', label: 'Leaves' },
    { key: 'pad', label: 'Music pad' },
  ]
  const more = LAYERS.filter((l) => !main.some((m) => m.key === l.key))
  const row = (l: { key: Layer; label: string }) => (
    <label key={l.key} className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0 text-muted">{l.label}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={levels[l.key] ?? 0}
        onChange={(e) => onChange(l.key, Number(e.target.value))}
        className="w-full accent-[#0b0b0b]"
        aria-label={l.label}
      />
      <span className="w-9 shrink-0 text-right text-xs tabular-nums text-faint">{Math.round((levels[l.key] ?? 0) * 100)}%</span>
    </label>
  )
  return (
    <div className="space-y-3">
      <div className="grid gap-3">{main.map(row)}</div>
      <details>
        <summary className="cursor-pointer text-xs text-muted">More sounds</summary>
        <div className="mt-3 grid gap-3">{more.map(row)}</div>
      </details>
    </div>
  )
}

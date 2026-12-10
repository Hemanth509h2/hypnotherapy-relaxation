import { date } from '../lib/format'

/** Stress before (hollow) and after (filled) for each session, oldest on the left. */
export function StressChart({ points }: { points: { at: string; before: number | null; after: number | null; label?: string }[] }) {
  const data = points.filter((p) => p.before !== null || p.after !== null).slice(-16)
  if (data.length === 0) return <p className="text-sm text-muted">Ratings appear here after the first session.</p>
  const W = 640
  const H = 190
  const pad = { l: 30, r: 12, t: 12, b: 26 }
  const x = (i: number) => pad.l + (data.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (data.length - 1))
  const y = (v: number) => pad.t + ((10 - v) * (H - pad.t - pad.b)) / 10
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Stress before and after each session">
      {[0, 5, 10].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="rgba(11,11,11,.12)" />
          <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#808086">{v}</text>
        </g>
      ))}
      {data.map((p, i) => (
        <g key={i}>
          <title>{`${date(p.at)}${p.label ? ` · ${p.label}` : ''}: ${p.before ?? '–'} → ${p.after ?? '–'}`}</title>
          {p.before !== null && p.after !== null && (
            <line x1={x(i)} x2={x(i)} y1={y(p.before)} y2={y(p.after)} stroke={p.after <= p.before ? '#4f7a00' : '#b3311f'} strokeWidth={3} strokeLinecap="round" />
          )}
          {p.before !== null && <circle cx={x(i)} cy={y(p.before)} r={5} fill="#fff" stroke="#5c5c61" strokeWidth={2} />}
          {p.after !== null && <circle cx={x(i)} cy={y(p.after)} r={5} fill="#0b0b0b" />}
          {(i === 0 || i === data.length - 1 || data.length <= 6) && (
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#808086">
              {new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

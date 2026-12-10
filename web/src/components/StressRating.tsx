import type { Lang } from '../lib/stages'

const TEXT = {
  en: { low: 'Completely calm', high: 'Extremely stressed' },
  hi: { low: 'पूरी तरह शांत', high: 'बहुत ज़्यादा तनाव' },
}

/** 0 to 10 stress rating: takes seconds, familiar to clients. */
export function StressRating({
  value,
  onChange,
  lang = 'en',
  large,
}: {
  value: number | null
  onChange: (v: number) => void
  lang?: Lang
  large?: boolean
}) {
  return (
    <div>
      <div className={`grid grid-cols-11 ${large ? 'gap-1.5' : 'gap-1'}`} role="radiogroup">
        {Array.from({ length: 11 }, (_, n) => {
          const on = value === n
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(n)}
              // STAAD chips: neutral pills, the chosen one black with a lime number
              className={`rounded-full border font-display transition hover:-translate-y-0.5 ${large ? 'py-3 text-lg' : 'py-2 text-sm'} ${
                on ? 'border-transparent bg-[var(--strong-bg)] text-lime shadow-[0_6px_18px_rgba(11,11,11,.16)]' : 'border-line bg-surface text-ink hover:border-[var(--line-2)]'
              }`}
            >
              {n}
            </button>
          )
        })}
      </div>
      <div className={`mt-1.5 flex justify-between text-xs text-muted ${lang === 'hi' ? 'hi' : ''}`}>
        <span>0 · {TEXT[lang].low}</span>
        <span>10 · {TEXT[lang].high}</span>
      </div>
    </div>
  )
}

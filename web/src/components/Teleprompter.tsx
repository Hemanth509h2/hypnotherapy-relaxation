import { Pause, Play, RotateCcw, SkipBack } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PAUSE_S, SCRIPT_BY_KEY, SCRIPT_KIND_LABEL, SCRIPTS, tokenize, type Script, type ScriptKind } from '../data/descentScripts'

/* The teleprompter: the script moves on at speaking pace. The current word is
   highlighted, *stressed* words are bold, and it waits at "/" (short) and "//"
   (long) pauses. It stops whenever the session is paused or grounding starts. */
export function Teleprompter({
  initial,
  running,
  onScript,
  onFinish,
}: {
  initial: string
  /** false while the session is paused or grounding: the prompter holds still */
  running: boolean
  onScript: (s: Script | null) => void
  onFinish: (s: Script) => void
}) {
  const [key, setKey] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [idx, setIdx] = useState(0)
  const [wpm, setWpm] = useState(110)
  const script = SCRIPT_BY_KEY[key] as Script | undefined
  const tokens = useMemo(() => (script ? tokenize(script.text) : []), [script])
  const box = useRef<HTMLDivElement>(null)
  const cur = useRef<HTMLSpanElement>(null)
  const live = useRef({ idx, wpm, tokens, acc: 0 })
  live.current.idx = idx
  live.current.wpm = wpm
  live.current.tokens = tokens
  const finish = useRef(onFinish)
  finish.current = onFinish

  // Move on word by word: each word takes 60/wpm seconds, then its pause.
  useEffect(() => {
    if (!playing || !running || !script) return
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const L = live.current
      L.acc += (now - last) / 1000
      last = now
      const t = L.tokens[L.idx]
      if (!t) return
      const need = 60 / L.wpm + PAUSE_S[t.pause] * (110 / L.wpm)
      if (L.acc < need) return
      L.acc = 0
      if (L.idx + 1 >= L.tokens.length) {
        setPlaying(false)
        finish.current(script)
      } else setIdx(L.idx + 1)
    }, 80)
    return () => clearInterval(id)
  }, [playing, running, script])

  // Keep the current word in the middle of the box (without scrolling the page).
  useEffect(() => {
    const b = box.current
    const c = cur.current
    if (b && c) b.scrollTo({ top: c.offsetTop - b.clientHeight / 2 + c.offsetHeight, behavior: 'smooth' })
  }, [idx, key])

  const choose = (k: string) => {
    setKey(k)
    setIdx(0)
    live.current.acc = 0
    setPlaying(!!k && running)
    onScript(SCRIPT_BY_KEY[k] ?? null)
  }
  const jump = (i: number) => {
    setIdx(Math.max(0, Math.min(tokens.length - 1, i)))
    live.current.acc = 0
  }
  const lineStart = () => {
    const line = tokens[idx]?.line ?? 0
    const first = tokens.findIndex((t) => t.line === line)
    // At the start of a line already: go back one more line.
    if (first === idx && idx > 0) return tokens.findIndex((t) => t.line === tokens[idx - 1].line)
    return first
  }

  const groups = (Object.keys(SCRIPT_KIND_LABEL) as ScriptKind[]).map((k) => ({ k, list: SCRIPTS.filter((s) => s.kind === k) }))
  const lines: number[] = [...new Set(tokens.map((t) => t.line))]
  return (
    <div className="rs-card p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rs-label mb-0 mr-auto">Teleprompter</span>
        <select className="rs-field w-auto py-1.5 text-sm" value={key} onChange={(e) => choose(e.target.value)} aria-label="Script">
          <option value="">No script</option>
          {groups.map((g) => (
            <optgroup key={g.k} label={SCRIPT_KIND_LABEL[g.k]}>
              {g.list.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {!script ? (
        <p className="text-sm text-muted">
          Choose an induction, a conscious-mind task (counting) or a deepener. You can switch scripts at any point in the session.
        </p>
      ) : (
        <>
          <p className="mb-3 text-xs text-muted">{script.note} Draft script for your review; “/” is a short pause and “//” a long one.</p>
          <div ref={box} className="relative h-56 overflow-y-auto rounded-2xl bg-sand px-5 py-4 font-display text-xl leading-relaxed">
            {lines.map((ln) => (
              <p key={ln} className="mb-3">
                {tokens.map((t, i) =>
                  t.line !== ln ? null : (
                    <span key={i}>
                      <span
                        ref={i === idx ? cur : undefined}
                        onClick={() => jump(i)}
                        className={`cursor-pointer rounded px-0.5 ${t.bold ? 'font-bold' : ''} ${i === idx ? 'bg-lime text-[#0b0b0b]' : i < idx ? 'text-faint' : ''}`}
                      >
                        {t.word}
                      </span>
                      {t.pause > 0 && <span className="px-1 text-base text-faint">{t.pause === 2 ? '//' : '/'}</span>}{' '}
                    </span>
                  ),
                )}
              </p>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPlaying((p) => !p)}
              disabled={!running}
              className="flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-bold text-[var(--strong-fg)] disabled:opacity-40"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? 'Pause' : idx > 0 ? 'Continue' : 'Start'}
            </button>
            <button onClick={() => jump(lineStart())} className="flex h-10 items-center gap-1 rounded-full border border-line px-3 text-sm" title="Back a line">
              <SkipBack className="h-4 w-4" /> Line
            </button>
            <button onClick={() => jump(0)} className="flex h-10 items-center gap-1 rounded-full border border-line px-3 text-sm" title="From the start">
              <RotateCcw className="h-4 w-4" />
            </button>
            <label className="ml-auto flex items-center gap-2 text-xs text-muted">
              Pace
              <input type="range" min={80} max={150} step={5} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="w-28 accent-[#0b0b0b]" aria-label="Pace" />
              <span className="w-16 tabular-nums">{wpm} words/min</span>
            </label>
          </div>
          {!running && <p className="mt-2 text-xs text-muted">Held while the session is paused.</p>}
        </>
      )}
    </div>
  )
}

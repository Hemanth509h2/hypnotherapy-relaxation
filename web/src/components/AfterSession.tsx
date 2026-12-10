import { FileText } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useReleaseSession } from '../lib/keepAlive'
import { DEBRIEF } from '../data/descentScripts'
import { draftNote } from '../lib/draftNote'
import { mmss } from '../lib/format'
import type { SessionLog } from '../lib/sessionLog'
import { STAGE_INFO, STAGES, type Lang, type Stage } from '../lib/stages'
import { StressRating } from './StressRating'
import { Button, ErrorNote, PageHeader } from './ui'

/** After either module: the 0 to 10 rating, the conscious debrief (three questions
    once the client is fully alert), notes with a draft written from the timeline,
    and the automatic summary. */
export function AfterSession({
  log,
  summary,
  stressBefore,
  lang,
  clientId,
  lines,
  title,
}: {
  log: SessionLog
  summary: Record<string, unknown>
  stressBefore: number | null
  lang: Lang
  clientId: string | null
  lines: string[]
  /** Module name for the draft note, e.g. "Sensory Descent". */
  title: string
}) {
  const nav = useNavigate()
  const releaseSession = useReleaseSession()
  const [after, setAfter] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const t = summary.timeInStageS as Record<Stage, number> | undefined
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      // Debrief answers are kept in the notes, under their questions.
      const debrief = DEBRIEF.filter((d) => answers[d.key]?.trim()).map((d) => `${d.q.en}\n${answers[d.key].trim()}`)
      const full = [notes.trim(), debrief.length ? `Debrief\n${debrief.join('\n\n')}` : ''].filter(Boolean).join('\n\n')
      await log.finish({ stressAfter: after, notes: full, summary: debrief.length ? { ...summary, debrief: answers } : summary })
      releaseSession()
      nav(log.id ? `/sessions/${log.id}` : clientId ? `/clients/${clientId}` : '/')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Session complete" sub="Ask for the rating while the client is still settled." />
      <div className="rs-card space-y-6 p-6">
        <div>
          <div className="rs-label">Stress now, 0 to 10 (before: {stressBefore ?? 'not rated'})</div>
          <StressRating value={after} onChange={setAfter} lang={lang} large />
        </div>
        {t && (
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {STAGES.map((s) => (
              <div key={s} className="rounded-2xl p-3.5" style={{ background: STAGE_INFO[s].soft }}>
                <div className="font-semibold" style={{ color: STAGE_INFO[s].color }}>{STAGE_INFO[s].label}</div>
                <div className="tabular-nums">{mmss(t[s] ?? 0)}</div>
              </div>
            ))}
          </div>
        )}
        <div className="text-sm text-muted">
          <div className="font-semibold text-ink">Logged automatically</div>
          {lines.map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
        <div className="rs-well space-y-3 p-5">
          <div>
            <div className="font-semibold">Debrief</div>
            <div className="text-xs text-muted">Once the client is fully alert, ask in their words. Answers are saved in the notes.</div>
          </div>
          {DEBRIEF.map((d) => (
            <div key={d.key}>
              <label className={`mb-1 block text-sm ${lang === 'hi' ? 'hi' : ''}`} htmlFor={`d-${d.key}`}>
                {d.q[lang]}
                {lang === 'hi' && <span className="ml-2 text-xs text-faint">{d.q.en}</span>}
              </label>
              <textarea
                id={`d-${d.key}`}
                className="rs-field"
                rows={2}
                value={answers[d.key] ?? ''}
                onChange={(e) => setAnswers((a) => ({ ...a, [d.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1 flex items-end justify-between gap-2">
            <label className="rs-label mb-0" htmlFor="notes">Notes (optional)</label>
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                if (notes.trim() && !confirm('Replace your notes with the draft?')) return
                setNotes(draftNote({ title, events: log.events, summary, stressBefore, stressAfter: after }))
              }}
            >
              <FileText className="h-4 w-4" /> Draft a note from the session
            </Button>
          </div>
          <textarea id="notes" className="rs-field" rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember for next time" />
          <div className="mt-1 text-xs text-muted">The draft is written from the session’s timeline, here in the browser. Check and edit it before saving.</div>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <Button size="lg" className="w-full" busy={busy} onClick={save}>
          Save session
        </Button>
      </div>
    </div>
  )
}

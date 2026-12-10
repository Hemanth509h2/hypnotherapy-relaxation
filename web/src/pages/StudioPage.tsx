import { Check, Mic, Trash2, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { speakPreview } from '../audio/live'
import { BlockRecorder } from '../components/BlockRecorder'
import { Button, PageHeader, Pill, SectionHead, Spinner } from '../components/ui'
import { BLOCK_LIST, BLOCKS, GROUP_NAME, type BlockGroup } from '../data/protocols'
import { api } from '../lib/api'
import { mmss } from '../lib/format'
import { recKey, useRecordings } from '../lib/recordings'
import { LANG_NAME, STAGE_INFO, type Lang } from '../lib/stages'

/** Record the standard blocks once per language; every journey reuses them. */
export function StudioPage() {
  const [lang, setLang] = useState<Lang>('en')
  const [recording, setRecording] = useState<string | null>(null)
  const recs = useRecordings(null)
  const standard = BLOCK_LIST.filter((b) => b.kind === 'standard')
  const done = standard.filter((b) => recs.map.get(recKey(b.key, lang))).length
  const groups: BlockGroup[] = ['common', 'pmr', 'autogenic', 'safeplace']

  return (
    <>
      <PageHeader
        eyebrow="Your voice library"
        title="Recording studio"
        sub="Record each standard block once, in your own voice. Every journey and every client reuses it. Personal parts (a client’s name and safe place) are recorded from the client’s page."
      />

      <section className="relative mb-10 overflow-hidden rounded-[26px] bg-[var(--strong-bg)] p-6 text-[var(--strong-fg)] shadow-[var(--shadow-lift)] sm:p-7">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/50">Recording in</div>
            <div className="mt-2 inline-flex rounded-full bg-white/[0.08] p-1" role="tablist" aria-label="Language">
              {(['en', 'hi'] as Lang[]).map((l) => (
                <button
                  key={l}
                  role="tab"
                  aria-selected={lang === l}
                  onClick={() => setLang(l)}
                  className={`rounded-full px-5 py-2 text-sm font-bold transition ${lang === l ? 'bg-lime text-[#0b0b0b]' : 'text-white/70 hover:text-white'}`}
                >
                  {LANG_NAME[l]}
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-[240px] flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[44px] leading-none">{done}</span>
              <span className="text-sm font-semibold text-white/60">of {standard.length} blocks recorded</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-lime transition-all duration-700" style={{ width: `${(done / standard.length) * 100}%` }} />
            </div>
          </div>
        </div>
        {lang === 'hi' && (
          <p className="mt-5 rounded-2xl bg-white/[0.07] px-4 py-2.5 text-sm text-white/75">
            The Hindi scripts are drafts. Say them in your own natural Hindi; the recording is what clients hear.
          </p>
        )}
      </section>

      {recs.loading && !recs.data ? (
        <Spinner />
      ) : (
        <div className="space-y-10">
          {groups.map((g) => {
            const blocks = standard.filter((b) => b.group === g)
            const got = blocks.filter((b) => recs.map.get(recKey(b.key, lang))).length
            return (
              <section key={g}>
                <SectionHead
                  title={GROUP_NAME[g]}
                  actions={<Pill color={got === blocks.length ? 'var(--color-ok)' : undefined}>{got} / {blocks.length} recorded</Pill>}
                />
                <div className="rs-card rs-rows overflow-hidden">
                  {blocks.map((b, i) => {
                    const r = recs.map.get(recKey(b.key, lang))
                    return (
                      <div key={b.key} className="flex flex-wrap items-center gap-4 px-5 py-3.5 text-sm">
                        <span
                          className={`flex h-9 w-9 flex-none items-center justify-center rounded-full text-xs font-extrabold ${r ? 'bg-ok-soft text-ok' : 'bg-sand text-muted'}`}
                        >
                          {r ? <Check className="h-4 w-4" /> : String(i + 1).padStart(2, '0')}
                        </span>
                        <div className="mr-auto min-w-0">
                          <div className="font-bold">{b.title}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: STAGE_INFO[b.stage].color }} />
                            {STAGE_INFO[b.stage].label}
                            {r && <span className="text-faint">· {mmss(r.duration_s)}</span>}
                          </div>
                        </div>
                        {r ? (
                          <>
                            <audio controls preload="none" src={`/api/recordings/${r.id}/audio`} className="h-9 max-w-full" />
                            <Button size="sm" variant="ghost" onClick={() => setRecording(b.key)}>
                              <Mic className="h-3.5 w-3.5" /> Re-record
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Delete this recording"
                              aria-label={`Delete your recording of ${b.title}`}
                              onClick={async () => {
                                if (!confirm(`Delete your recording of “${b.title}”?`)) return
                                await api(`/recordings/${r.id}`, { method: 'DELETE' })
                                recs.reload()
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" variant="quiet" onClick={() => speakPreview(b.script[lang], lang)} title="Hear the script in the browser’s voice">
                              <Volume2 className="h-3.5 w-3.5" /> Hear script
                            </Button>
                            <Button size="sm" onClick={() => setRecording(b.key)}>
                              <Mic className="h-3.5 w-3.5" /> Record
                            </Button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}
      {recording && (
        <BlockRecorder
          block={BLOCKS[recording]}
          lang={lang}
          existing={recs.map.get(recKey(recording, lang))}
          onClose={() => setRecording(null)}
          onSaved={() => {
            setRecording(null)
            recs.reload()
          }}
        />
      )}
    </>
  )
}

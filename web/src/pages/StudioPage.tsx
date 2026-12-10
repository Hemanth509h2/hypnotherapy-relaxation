import { Check, Mic, Trash2, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { speakPreview } from '../audio/live'
import { BlockRecorder } from '../components/BlockRecorder'
import { Button, PageHeader, Pill, Spinner } from '../components/ui'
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
        title="Recording studio"
        sub="Record each standard block once, in your own voice. Every journey and every client reuses it. Personal parts (a client’s name and safe place) are recorded from the client’s page."
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {(['en', 'hi'] as Lang[]).map((l) => (
          <button
            key={l}
            onClick={() => setLang(l)}
            className={`rounded-[20px] border px-4 py-2 text-sm font-semibold ${lang === l ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}
          >
            {LANG_NAME[l]}
          </button>
        ))}
        <span className="text-sm text-muted">
          {done} of {standard.length} recorded
        </span>
        <div className="h-2 w-40 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-ok" style={{ width: `${(done / standard.length) * 100}%` }} />
        </div>
      </div>
      {lang === 'hi' && (
        <p className="mb-4 rounded-[20px] bg-sand px-4 py-2 text-sm">
          The Hindi scripts are drafts. Say them in your own natural Hindi; the recording is what clients hear.
        </p>
      )}
      {recs.loading && !recs.data ? (
        <Spinner />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g}>
              <h2 className="mb-2 text-xl font-semibold">{GROUP_NAME[g]}</h2>
              <div className="rs-card divide-y divide-line">
                {standard
                  .filter((b) => b.group === g)
                  .map((b) => {
                    const r = recs.map.get(recKey(b.key, lang))
                    return (
                      <div key={b.key} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                        <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: STAGE_INFO[b.stage].color }} />
                        <div className="mr-auto min-w-0">
                          <div className="font-semibold">{b.title}</div>
                          <div className="text-xs text-muted">{STAGE_INFO[b.stage].label}</div>
                        </div>
                        {r ? (
                          <>
                            <Pill color="var(--color-ok)">
                              <Check className="mr-1 h-3 w-3" /> {mmss(r.duration_s)}
                            </Pill>
                            <audio controls preload="none" src={`/api/recordings/${r.id}/audio`} className="h-9" />
                            <Button size="sm" variant="ghost" onClick={() => setRecording(b.key)}>
                              <Mic className="h-3.5 w-3.5" /> Re-record
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Delete this recording"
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
                            <Button size="sm" variant="ghost" onClick={() => speakPreview(b.script[lang], lang)} title="Hear the script in the browser’s voice">
                              <Volume2 className="h-3.5 w-3.5" />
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
          ))}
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

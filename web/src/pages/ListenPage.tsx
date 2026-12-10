import { Headphones, Moon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { StressRating } from '../components/StressRating'
import { Button, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { mmss } from '../lib/format'
import type { Lang } from '../lib/stages'

interface Track {
  title: string
  durationS: number
  clientName: string
  therapistName: string
  language: Lang
}

const T = {
  en: {
    hi: (n: string) => `Hello ${n}`,
    from: (n: string) => `Your relaxation practice from ${n}`,
    before: 'Before you start: how stressed do you feel right now?',
    start: 'Start',
    tips: 'Use headphones if you can. Find a place where you won’t be disturbed. You can lock your screen: the audio keeps playing.',
    playing: 'Close your eyes and follow the voice.',
    done: 'I’ve finished',
    after: 'How stressed do you feel now?',
    save: 'Save',
    thanks: 'Well done. See you next time.',
    change: (a: number, b: number) => `Before ${a}, now ${b}.`,
    skip: 'Skip rating',
    gone: 'This link is no longer active. Please ask your therapist for a new one.',
    lang: 'हिन्दी',
  },
  hi: {
    hi: (n: string) => `नमस्ते ${n}`,
    from: (n: string) => `${n} की ओर से आपका विश्राम अभ्यास`,
    before: 'शुरू करने से पहले: अभी आप कितना तनाव महसूस कर रहे हैं?',
    start: 'शुरू करें',
    tips: 'हो सके तो हेडफ़ोन लगाइए। ऐसी जगह चुनिए जहाँ कोई परेशान न करे। आप स्क्रीन लॉक कर सकते हैं: आवाज़ चलती रहेगी।',
    playing: 'आँखें बंद कीजिए और आवाज़ के साथ चलिए।',
    done: 'मैंने पूरा कर लिया',
    after: 'अब आप कितना तनाव महसूस कर रहे हैं?',
    save: 'सेव करें',
    thanks: 'बहुत अच्छे। अगली बार मिलते हैं।',
    change: (a: number, b: number) => `पहले ${a}, अब ${b}।`,
    skip: 'रेटिंग छोड़ें',
    gone: 'यह लिंक अब सक्रिय नहीं है। कृपया अपने थेरेपिस्ट से नया लिंक माँगिए।',
    lang: 'English',
  },
}

/** What the client opens on their phone. A plain <audio> element, so playback
    continues with the screen locked, including on iPhones. */
export function ListenPage() {
  const { token } = useParams()
  const [track, setTrack] = useState<Track | null>(null)
  const [gone, setGone] = useState(false)
  const [lang, setLang] = useState<Lang>('en')
  const [step, setStep] = useState<'before' | 'play' | 'after' | 'done'>('before')
  const [before, setBefore] = useState<number | null>(null)
  const [after, setAfter] = useState<number | null>(null)
  const [playId, setPlayId] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    api<{ track: Track }>(`/listen/${token}`)
      .then((r) => {
        setTrack(r.track)
        setLang(r.track.language)
        document.title = r.track.title
      })
      .catch(() => setGone(true))
  }, [token])

  const t = T[lang]
  const start = async () => {
    setStep('play')
    // Start playback inside the click, so phones allow it.
    void audio.current?.play()
    try {
      const r = await api<{ playId: string }>(`/listen/${token}/plays`, { body: { stressBefore: before } })
      setPlayId(r.playId)
    } catch {}
  }
  const finish = async () => {
    if (playId) await api(`/listen/${token}/plays/${playId}`, { method: 'PATCH', body: { stressAfter: after } }).catch(() => {})
    setStep('done')
  }

  if (gone)
    return (
      <Shell>
        <div className="rounded-[26px] bg-white/[0.06] px-6 py-10 text-center ring-1 ring-white/10">
          <Moon className="mx-auto mb-5 h-9 w-9 text-lime" />
          <p className="font-display text-xl leading-snug">{T.en.gone}</p>
          <p className="hi mt-3 text-lg text-white/75">{T.hi.gone}</p>
        </div>
      </Shell>
    )
  if (!track)
    return (
      <Shell>
        <Spinner />
      </Shell>
    )

  return (
    <Shell>
      <div className={lang === 'hi' ? 'hi' : ''}>
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white/55">{t.from(track.therapistName)}</p>
            <h1 className="mt-2 font-display text-[40px] leading-tight">{t.hi(track.clientName)}</h1>
            <p className="mt-2 text-white/75">
              {track.title} · {mmss(track.durationS)}
            </p>
          </div>
          <button onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="flex-none rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white/85 transition hover:bg-white/15">
            {t.lang}
          </button>
        </div>

        <audio ref={audio} src={`/api/listen/${token}/audio`} preload="metadata" controls={step === 'play'} onEnded={() => setStep('after')} className="w-full" />

        {step === 'before' && (
          <div className="mt-2 space-y-5">
            <p className="font-display text-xl leading-snug">{t.before}</p>
            <div className="rounded-[22px] bg-[#ffffff] p-3 text-ink shadow-[0_20px_50px_-25px_rgba(0,0,0,0.6)]">
              <StressRating value={before} onChange={setBefore} lang={lang} large />
            </div>
            <p className="flex gap-2 text-sm text-white/70">
              <Headphones className="mt-0.5 h-4 w-4 shrink-0" /> {t.tips}
            </p>
            <Button size="lg" className="w-full !bg-lime !text-[#0b0b0b] !shadow-[0_14px_30px_-14px_rgba(198,244,58,0.7)]" onClick={start}>
              {t.start}
            </Button>
          </div>
        )}
        {step === 'play' && (
          <div className="mt-6 space-y-6 text-center">
            <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
              <span className="rs-ripple absolute inset-0 rounded-full border border-lime/40" />
              <span className="rs-ripple absolute inset-0 rounded-full border border-lime/30 [animation-delay:2.3s]" />
              <span className="rs-ripple absolute inset-0 rounded-full border border-lime/20 [animation-delay:4.6s]" />
              <Moon className="h-10 w-10 text-lime" />
            </div>
            <p className="font-display text-2xl text-white/85">{t.playing}</p>
            <button className="text-sm text-white/60 underline" onClick={() => setStep('after')}>
              {t.done}
            </button>
          </div>
        )}
        {step === 'after' && (
          <div className="mt-6 space-y-5">
            <p className="font-display text-xl leading-snug">{t.after}</p>
            <div className="rounded-[22px] bg-[#ffffff] p-3 text-ink shadow-[0_20px_50px_-25px_rgba(0,0,0,0.6)]">
              <StressRating value={after} onChange={setAfter} lang={lang} large />
            </div>
            <Button size="lg" className="w-full !bg-lime !text-[#0b0b0b] !shadow-[0_14px_30px_-14px_rgba(198,244,58,0.7)]" onClick={finish} disabled={after === null}>
              {t.save}
            </Button>
            <button className="block w-full text-center text-sm text-white/60 underline" onClick={finish}>
              {t.skip}
            </button>
          </div>
        )}
        {step === 'done' && (
          <div className="mt-8 text-center">
            <p className="font-display text-[32px] leading-tight">{t.thanks}</p>
            {before !== null && after !== null && <p className="mt-2 text-white/70">{t.change(before, after)}</p>}
          </div>
        )}
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0e120f] bg-[radial-gradient(700px_420px_at_85%_-5%,rgba(198,244,58,0.13),transparent_65%),radial-gradient(600px_500px_at_0%_100%,rgba(120,170,160,0.12),transparent_60%)] px-5 py-10 text-white">
      <div className="mx-auto max-w-md">
        <div className="mb-10 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ffffff]">
            <img src="/staad-emblem.svg" alt="" width={20} height={20} />
          </span>
          <span className="text-[13px] font-extrabold tracking-[0.18em] text-white/80">STAAD</span>
          <span className="font-display text-[13px] italic text-white/45">Relaxation</span>
        </div>
        {children}
      </div>
    </div>
  )
}

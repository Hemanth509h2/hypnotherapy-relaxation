/* Module 2 in session: plays the journey (your recorded voice over the nature
   bed), block by block. Cue cards by default; the full-script teleprompter is
   optional. A block that is not recorded yet is spoken live: its card shows,
   and you press "Done" to carry on. */
import { FileText, LifeBuoy, MonitorUp, Pause, Play, SkipBack, SkipForward, StickyNote } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Ambient, sceneLevels } from '../audio/ambient'
import { liveContext, playBuffer, recordedVoiceTrack } from '../audio/live'
import { AfterSession } from '../components/AfterSession'
import { ClientCameraPanel, useConsoleCamera } from '../components/ClientCamera'
import { HoldToDip } from '../components/HoldToDip'
import { useConsoleVoice, VoicePanel } from '../components/VoiceLink'
import { StageMap } from '../components/StageMap'
import { StressRating } from '../components/StressRating'
import { ClientScreenLink } from '../components/ClientScreenLink'
import { Button, ErrorNote, PageHeader, Pill, Spinner } from '../components/ui'
import { BLOCKS, GROUNDING_SCRIPT, fillScript, type BlockDef } from '../data/protocols'
import { api, fetchAudio } from '../lib/api'
import { backdropLabel, loadBackdrop, type Backdrop } from '../lib/backdrop'
import { firstName, mmss } from '../lib/format'
import { planSeconds, stageSeconds } from '../lib/journey'
import { recKey, useRecordings } from '../lib/recordings'
import { openScreenWindow, screenSender, type ScreenState } from '../lib/screenChannel'
import { randomId } from '../lib/camera'
import { staadCancel, staadSpeak, voiceLanguageFor, type VoiceLanguage } from '../lib/voice/staadVoice'
import { SessionLog } from '../lib/sessionLog'
import { BREATH_FOR_STAGE, STAGE_INFO, STAGES, type Stage } from '../lib/stages'
import type { Client, Journey } from '../lib/types'

export function JourneyRunPage() {
  const { id } = useParams()
  const [journey, setJourney] = useState<Journey | null>(null)
  const [client, setClient] = useState<Client | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<'setup' | 'live' | 'after'>('setup')
  const [stressBefore, setStressBefore] = useState<number | null>(null)
  const [useVideoSound, setUseVideoSound] = useState(false)
  const [result, setResult] = useState<{ log: SessionLog; summary: Record<string, unknown> } | null>(null)
  const recs = useRecordings(journey?.client_id ?? null)
  const backdrop = useMemo(loadBackdrop, [])

  useEffect(() => {
    api<{ journey: Journey }>(`/journeys/${id}`)
      .then(async ({ journey: j }) => {
        setJourney(j)
        if (j.client_id) setClient((await api<{ client: Client }>(`/clients/${j.client_id}`)).client)
      })
      .catch((e) => setError((e as Error).message))
  }, [id])

  if (error) return <ErrorNote>{error}</ErrorNote>
  if (!journey || recs.loading) return <Spinner />
  const lang = journey.language

  if (phase === 'live')
    return (
      <LivePlayer
        journey={journey}
        client={client}
        recs={recs.map}
        stressBefore={stressBefore}
        backdrop={backdrop.kind === 'file' ? { ...backdrop, sound: useVideoSound && backdrop.sound } : backdrop}
        videoSound={useVideoSound}
        onEnd={(log, summary) => {
          setResult({ log, summary })
          setPhase('after')
        }}
      />
    )
  if (phase === 'after' && result) {
    const m = result.summary
    return (
      <AfterSession
        log={result.log}
        summary={m}
        stressBefore={stressBefore}
        lang={lang}
        clientId={journey.client_id}
        title={journey.title}
        lines={[
          `${mmss(Number(m.durationS))}; ${m.blocksPlayed} blocks played from recordings, ${m.blocksLive} spoken live, ${m.skipped} skipped.`,
          `${m.groundings} grounding, ${m.dips} times speaking over the sound.`,
        ]}
      />
    )
  }

  const recorded = journey.plan.blocks.filter((b) => recs.map.get(recKey(b.key, lang))).length
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={journey.title} sub={`${client ? client.name : 'No client'} · about ${mmss(planSeconds(journey.plan, lang, recs.map))}`} />
      <div className="rs-card space-y-6 p-6">
        <div>
          <div className="rs-label">Before you start: {client ? `${firstName(client)}’s` : 'the client’s'} stress right now, 0 to 10</div>
          <StressRating value={stressBefore} onChange={setStressBefore} lang={lang} />
        </div>
        <div className="rounded-[20px] bg-paper p-4 text-sm">
          {recorded === journey.plan.blocks.length ? (
            <p>Every block is recorded: the journey plays on its own. You can watch the client, hold the speak button to add a word, or ground at any time.</p>
          ) : (
            <p>
              {recorded} of {journey.plan.blocks.length} blocks play from your recordings. For the other {journey.plan.blocks.length - recorded}, the cue card appears and you speak live, then press “Done”.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Client screen: {backdropLabel(backdrop)}</span>
          <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
            <MonitorUp className="h-4 w-4" /> Open client screen
          </Button>
          <ClientScreenLink compact />
        </div>
        {backdrop.kind === 'file' && backdrop.sound && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useVideoSound} onChange={(e) => setUseVideoSound(e.target.checked)} />
            Use the video’s own sound instead of the journey’s nature sound
          </label>
        )}
        <Button size="lg" className="w-full" onClick={() => setPhase('live')}>
          <Play className="h-5 w-5" /> Start the journey
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ live */

type Status = 'loading' | 'voice' | 'quiet' | 'live' | 'grounding' | 'done'

function LivePlayer({
  journey,
  client,
  recs,
  stressBefore,
  backdrop,
  videoSound,
  onEnd,
}: {
  journey: Journey
  client: Client | null
  recs: Map<string, import('../lib/types').Recording>
  stressBefore: number | null
  backdrop: Backdrop
  videoSound: boolean
  onEnd: (log: SessionLog, summary: Record<string, unknown>) => void
}) {
  const lang = journey.language
  const blocks = useMemo(() => journey.plan.blocks.filter((b) => BLOCKS[b.key]), [journey])
  const [idx, setIdx] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [paused, setPaused] = useState(false)
  const [prompter, setPrompter] = useState(false)
  const [breathOn, setBreathOn] = useState(false)
  const [loadMsg, setLoadMsg] = useState('Loading your recordings…')
  const [quietLeft, setQuietLeft] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [screenOpen, setScreenOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ctxRef = useRef<AudioContext | null>(null)
  const ambient = useRef<Ambient | null>(null)
  const buffers = useRef(new Map<string, AudioBuffer>())
  const log = useRef(new SessionLog())
  const sender = useRef<ReturnType<typeof screenSender> | null>(null)
  const gen = useRef(0) // bumps on every jump, so an older run of the sequence stops
  const stopVoice = useRef<() => void>(() => {})
  const liveDone = useRef<() => void>(() => {})
  const skipQuiet = useRef<() => void>(() => {})
  const live = useRef({ stage: 'alert' as Stage, dip: false, dipStart: 0, breathOn: false, grounding: false, voice: false, epoch: Date.now(), videoEpoch: Date.now(), pausedAt: null as number | null, camera: null as { want: boolean; room: string } | null, speak: null as { id: string; text: string; lang: string } | null })
  const counts = useRef({ played: 0, live: 0, skipped: 0, ground: 0, dip: 0 })
  const timeIn = useRef<Record<Stage, number>>({ alert: 0, relaxed: 0, deep: 0, return: 0 })
  const ended = useRef(false)

  // The client's camera, to this console only (one way).
  const camera = useConsoleCamera((m) => sender.current?.rtc(m))
  const askCamera = (on: boolean) => {
    live.current.camera = { want: on, room: camera.room }
    camera.ask(on)
    log.current.log('camera', { on })
    push()
  }
  // The recorded blocks and the therapist's live mic, to the client's own device.
  const voice = useConsoleVoice((m) => sender.current?.voice(m), true)
  const screenVoice = voice.screenVoice
  const setMic = (on: boolean) => {
    voice.setMic(on)
    log.current.log('mic', { on })
  }
  const setHear = (on: boolean) => {
    voice.setHear(on)
    log.current.log('hear client', { on })
    push()
  }

  const vars = { name: client ? firstName(client) : undefined, safePlace: client?.safe_place }
  const cur: BlockDef | undefined = BLOCKS[blocks[idx]?.key]
  const next: BlockDef | undefined = BLOCKS[blocks[idx + 1]?.key]

  const screenState = useCallback((): ScreenState => {
    const l = live.current
    const d = l.grounding ? 0 : STAGE_INFO[l.stage].depth
    return {
      scene: journey.plan.scene,
      backdrop,
      videoVolume: l.grounding ? 0.5 : 0.75 * (1 - 0.45 * d) * (l.dip ? 0.18 : 1),
      depth: d,
      stage: l.stage,
      lang,
      breathOn: l.breathOn,
      breath: BREATH_FOR_STAGE[l.stage],
      breathEpoch: l.epoch,
      videoEpoch: l.videoEpoch,
      sound: ambient.current ? { levels: ambient.current.getLevels(), duck: l.pausedAt ? 0 : l.grounding ? 1 : l.dip ? 0.15 : l.voice ? 0.45 : 1 } : null,
      pausedAt: l.pausedAt,
      camera: l.camera,
      voice: { ...screenVoice(), talking: l.dip || l.voice },
      speak: l.speak,
      grounding: l.grounding,
      running: !l.pausedAt,
      ended: false,
    }
  }, [backdrop, journey.plan.scene, lang, screenVoice])
  const push = useCallback(() => sender.current?.send(screenState()), [screenState])

  /** The therapist typed a line: speak it on the client's screen and the console. */
  const speakToClient = (text: string, vlang: VoiceLanguage) => {
    const t = text.trim()
    if (!t) return
    live.current.speak = { id: randomId(), text: t, lang: vlang }
    staadSpeak({ text: t, language: vlang, type: 'instruction' })
    push()
  }

  const finish = useCallback(
    (reason: string) => {
      if (ended.current) return
      ended.current = true
      gen.current++
      stopVoice.current()
      log.current.log('end', { reason })
      ambient.current?.stop(2.5)
      sender.current?.send({ ...screenState(), ended: true })
      onEnd(log.current, {
        durationS: Math.round(log.current.now() / 1000),
        timeInStageS: Object.fromEntries(STAGES.map((k) => [k, Math.round(timeIn.current[k])])),
        blocksPlayed: counts.current.played,
        blocksLive: counts.current.live,
        skipped: counts.current.skipped,
        groundings: counts.current.ground,
        dips: counts.current.dip,
        backdrop: backdropLabel(backdrop),
        endedBy: reason,
      })
    },
    [backdrop, onEnd, screenState],
  )

  /** Plays the journey from block `from` to the end. */
  const runFrom = useCallback(
    async (from: number) => {
      const my = ++gen.current
      const ctx = ctxRef.current!
      const alive = () => gen.current === my && !ended.current
      for (let i = from; i < blocks.length; i++) {
        if (!alive()) return
        const b = blocks[i]
        const def = BLOCKS[b.key]
        setIdx(i)
        live.current.stage = def.stage
        live.current.epoch = Date.now()
        ambient.current?.setDepth(STAGE_INFO[def.stage].depth, undefined, 4)
        push()
        const buf = buffers.current.get(b.key)
        if (buf) {
          setStatus('voice')
          log.current.log('block', { key: b.key, recorded: true })
          ambient.current?.duck(0.45, undefined, 0.25)
          live.current.voice = true
          push()
          const p = playBuffer(ctx, buf)
          stopVoice.current = p.stop
          await p.done
          live.current.voice = false
          if (!alive()) return
          counts.current.played++
          ambient.current?.duck(live.current.dip ? 0.15 : 1, undefined, 0.8)
          push()
        } else {
          setStatus('live')
          log.current.log('live', { key: b.key })
          await new Promise<void>((r) => (liveDone.current = r))
          if (!alive()) return
          counts.current.live++
        }
        // the quiet after the block, measured on the audio clock so Pause holds it
        if (b.pauseAfterS > 0) {
          setStatus('quiet')
          const start = ctx.currentTime
          let skip = false
          skipQuiet.current = () => (skip = true)
          while (alive() && !skip && ctx.currentTime - start < b.pauseAfterS) {
            setQuietLeft(b.pauseAfterS - (ctx.currentTime - start))
            await new Promise((r) => setTimeout(r, 200))
          }
          if (!alive()) return
        }
      }
      if (alive()) finish('journey complete')
    },
    [blocks, finish, push],
  )

  // Load and decode every recording up front, so there are no gaps between blocks.
  useEffect(() => {
    const ctx = liveContext()
    ctxRef.current = ctx
    recordedVoiceTrack() // ready before the first block, so the client hears every block
    let cancelled = false
    ;(async () => {
      const toLoad = blocks.filter((b) => recs.get(recKey(b.key, lang)))
      let n = 0
      for (const b of toLoad) {
        if (buffers.current.has(b.key)) continue
        const r = recs.get(recKey(b.key, lang))!
        try {
          buffers.current.set(b.key, await ctx.decodeAudioData(await fetchAudio(`/api/recordings/${r.id}/audio`)))
        } catch {
          setError(`“${BLOCKS[b.key].title}” could not be loaded; you will speak it live.`)
        }
        n++
        if (!cancelled) setLoadMsg(`Loading your recordings… ${n} of ${toLoad.length}`)
      }
      if (cancelled) return
      ambient.current = new Ambient(ctx, ctx.destination, videoSound ? sceneLevels('none') : sceneLevels(journey.plan.scene))
      sender.current = screenSender(
        screenState,
        setScreenOpen,
        undefined,
        (m) => void camera.cam.handle(m),
        (m) => void voice.voice.handle(m),
      )
      if (!log.current.id) {
        try {
          await log.current.start({ module: 'journey', clientId: journey.client_id, journeyId: journey.id, stressBefore })
        } catch (e) {
          setError(`The session log could not be started: ${(e as Error).message}. The journey still plays.`)
        }
        if (cancelled) return
        log.current.log('start', { blocks: blocks.length })
      }
      // a few seconds of nature sound before the voice starts
      setStatus('quiet')
      const t0 = ctx.currentTime
      while (!cancelled && ctx.currentTime - t0 < journey.plan.leadInS) {
        setQuietLeft(journey.plan.leadInS - (ctx.currentTime - t0))
        await new Promise((r) => setTimeout(r, 200))
      }
      if (!cancelled) void runFrom(0)
    })()
    return () => {
      cancelled = true
      gen.current++
      stopVoice.current()
      staadCancel()
      ambient.current?.stop()
      sender.current?.close()
      log.current.stopAutosave()
      void log.current.save()
      if (ctx.state === 'suspended') void ctx.resume()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // clock for the header, time per stage, and the client screen
  useEffect(() => {
    const id = setInterval(() => {
      if (status === 'loading' || paused) return
      setElapsed(log.current.now() / 1000)
      timeIn.current[live.current.stage] += 0.5
      push()
    }, 500)
    return () => clearInterval(id)
  }, [status, paused, push])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const jump = (to: number) => {
    if (to < 0 || to >= blocks.length) return
    stopVoice.current()
    liveDone.current = () => {}
    if (to > idx) {
      counts.current.skipped++
      log.current.log('skip', { from: blocks[idx].key, to: blocks[to].key })
    }
    if (paused) togglePause()
    void runFrom(to)
  }
  const togglePause = () => {
    const ctx = ctxRef.current!
    const l = live.current
    if (paused) {
      void ctx.resume()
      // Shift the shared timelines by the pause, so every screen carries on where it stopped.
      const gap = Date.now() - (l.pausedAt ?? Date.now())
      l.videoEpoch += gap
      l.epoch += gap
      l.pausedAt = null
      log.current.log('resume')
    } else {
      void ctx.suspend()
      l.pausedAt = Date.now()
      log.current.log('pause')
    }
    setPaused(!paused)
    push() // the clock stops pushing while paused: tell the client screen now
  }
  const ground = () => {
    gen.current++
    stopVoice.current()
    if (paused) {
      void ctxRef.current?.resume()
      const gap = Date.now() - (live.current.pausedAt ?? Date.now())
      live.current.videoEpoch += gap
      live.current.epoch += gap
      live.current.pausedAt = null
      setPaused(false)
    }
    live.current.grounding = true
    live.current.stage = 'return'
    counts.current.ground++
    log.current.log('ground', { atBlock: blocks[idx]?.key })
    ambient.current?.setDepth(0, undefined, 0.8)
    ambient.current?.duck(1)
    setStatus('grounding')
    push()
    void log.current.save()
  }
  const setDip = (held: boolean) => {
    live.current.dip = held
    ambient.current?.duck(held ? 0.15 : status === 'voice' ? 0.45 : 1, undefined, held ? 0.08 : 0.4)
    if (held) {
      live.current.dipStart = Date.now()
      counts.current.dip++
    } else log.current.log('dip', { seconds: Math.round((Date.now() - live.current.dipStart) / 100) / 10 })
    push()
  }

  if (status === 'loading')
    return (
      <div className="py-20 text-center">
        <Spinner label={loadMsg} />
      </div>
    )

  const stage = cur?.stage ?? 'return'
  const durations = stageSeconds(journey.plan, lang, recs)
  const before = blocks.slice(0, idx).reduce((a, b) => a + (BLOCKS[b.key].stage === stage ? 1 : 0), 0)
  const inStage = blocks.filter((b) => BLOCKS[b.key].stage === stage).length || 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="text-sm text-muted">{journey.title}</div>
          <div className="font-display text-3xl font-semibold tabular-nums">{mmss(elapsed)}</div>
        </div>
        <span className={`flex items-center gap-1.5 text-sm ${screenOpen ? 'text-ok' : 'text-faint'}`}>
          <span className={`h-2 w-2 rounded-full ${screenOpen ? 'bg-ok' : 'bg-faint'}`} />
          {screenOpen ? 'Client screen open' : 'Client screen not open'}
        </span>
        {!screenOpen && (
          <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
            <MonitorUp className="h-4 w-4" /> Open
          </Button>
        )}
        <ClientScreenLink compact />
        <Button size="sm" variant="quiet" onClick={() => setPrompter(!prompter)}>
          {prompter ? <StickyNote className="h-4 w-4" /> : <FileText className="h-4 w-4" />} {prompter ? 'Cue cards' : 'Teleprompter'}
        </Button>
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input
            type="checkbox"
            checked={breathOn}
            onChange={(e) => {
              setBreathOn(e.target.checked)
              live.current.breathOn = e.target.checked
              push()
            }}
          />
          Breath pacer
        </label>
      </div>
      <ErrorNote>{error}</ErrorNote>

      <div className="rs-card p-5">
        <StageMap durations={durations} current={status === 'grounding' ? 'return' : stage} progress={(before + 0.5) / inStage} />
      </div>

      {status === 'grounding' ? (
        <div className="rounded-[28px] border-2 border-danger bg-danger-soft p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-danger">Grounding: bring the client back now</h2>
            <Button variant="danger" onClick={() => finish('grounding')}>
              Client is back: finish session
            </Button>
          </div>
          <ol className={`list-decimal space-y-1 pl-5 text-xl ${lang === 'hi' ? 'hi' : ''}`}>
            {GROUNDING_SCRIPT[lang].map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="rs-card p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">
                Block {idx + 1} of {blocks.length}
              </span>
              {cur && <Pill color={STAGE_INFO[cur.stage].color}>{STAGE_INFO[cur.stage].label}</Pill>}
              {status === 'voice' && <Pill color="var(--color-ok)">Playing your recording</Pill>}
              {status === 'live' && <Pill color="var(--color-return)">Speak this block live</Pill>}
              {status === 'quiet' && <Pill>Quiet · {Math.ceil(quietLeft)} s</Pill>}
              {paused && <Pill color="var(--color-danger)">Paused</Pill>}
            </div>
            <h2 className="mb-3 text-2xl font-semibold">{cur?.title}</h2>
            {cur && (prompter ? (
              <p className={`max-h-[50vh] overflow-y-auto text-2xl leading-relaxed ${lang === 'hi' ? 'hi' : ''}`}>{fillScript(cur.script[lang], vars)}</p>
            ) : (
              <ul className={`space-y-2 text-2xl ${lang === 'hi' ? 'hi' : ''}`}>
                {cur.cue[lang].map((c) => (
                  <li key={c}>• {fillScript(c, vars)}</li>
                ))}
              </ul>
            ))}
            {status === 'live' && (
              <Button size="lg" className="mt-6" onClick={() => liveDone.current()}>
                Done, carry on
              </Button>
            )}
            {status === 'quiet' && (
              <button className="mt-6 text-sm text-muted underline" onClick={() => skipQuiet.current()}>
                Shorten the quiet
              </button>
            )}
            {next && (
              <div className="mt-6 border-t border-line pt-4 text-sm text-muted">
                Next: <b className="text-ink">{next.title}</b>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Button variant="secondary" onClick={() => jump(idx - 1)} disabled={idx === 0} title="Previous block">
                <SkipBack className="h-4 w-4" />
              </Button>
              <Button variant="secondary" onClick={togglePause}>
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </Button>
              <Button variant="secondary" onClick={() => jump(idx + 1)} disabled={idx >= blocks.length - 1} title="Next block">
                <SkipForward className="h-4 w-4" />
              </Button>
            </div>
            <HoldToDip onChange={setDip} className="w-full py-4" />
            <button
              onClick={ground}
              className="flex w-full flex-col items-center gap-1 rounded-[32px] border-2 border-danger bg-white py-6 text-danger transition hover:shadow-lg"
            >
              <LifeBuoy className="h-8 w-8" />
              <span className="text-xl font-semibold">Ground / Stop</span>
              <span className="text-sm text-muted">one-press safety exit</span>
            </button>
            <Button variant="ghost" className="w-full" onClick={() => finish('ended early')}>
              End session now
            </Button>
            <VoicePanel voice={voice} onMic={setMic} onHear={setHear} onSpeak={speakToClient} speakLang={voiceLanguageFor(lang)} />
            <ClientCameraPanel camera={camera} onAsk={askCamera} />
          </div>
        </div>
      )}
    </div>
  )
}

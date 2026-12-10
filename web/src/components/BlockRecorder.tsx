import { Circle, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MicRecorder, type Take } from '../audio/recorder'
import { speakPreview, stopSpeaking } from '../audio/live'
import { fillScript, type BlockDef } from '../data/protocols'
import { api } from '../lib/api'
import { mmss, firstName } from '../lib/format'
import { LANG_NAME, STAGE_INFO, type Lang } from '../lib/stages'
import type { Client, Recording } from '../lib/types'
import { Button, ErrorNote, Modal, Pill } from './ui'

/** Record (or re-record) one block. Standard blocks are recorded once and reused;
    personal blocks are recorded for one client. */
export function BlockRecorder({
  block,
  lang,
  client,
  existing,
  onSaved,
  onClose,
}: {
  block: BlockDef
  lang: Lang
  client?: Client | null
  existing?: Recording
  onSaved: (r: Recording) => void
  onClose: () => void
}) {
  const [state, setState] = useState<'idle' | 'recording' | 'review' | 'saving'>('idle')
  const [take, setTake] = useState<Take | null>(null)
  const [takeUrl, setTakeUrl] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<MicRecorder | null>(null)
  const personal = block.kind === 'personal'
  const script = fillScript(block.script[lang], {
    name: client ? firstName(client) : undefined,
    safePlace: client?.safe_place,
  })
  const missingVars = personal && (!client || (block.key === 'personal.safeplace' && !client.safe_place.trim()))

  useEffect(() => {
    if (state !== 'recording') return
    const start = Date.now()
    let raf = 0
    const tick = () => {
      setElapsed((Date.now() - start) / 1000)
      setLevel(rec.current?.level() ?? 0)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state])

  useEffect(
    () => () => {
      rec.current?.cancel()
      stopSpeaking()
    },
    [],
  )
  useEffect(() => () => void (takeUrl && URL.revokeObjectURL(takeUrl)), [takeUrl])

  const start = async () => {
    setError(null)
    stopSpeaking()
    try {
      const r = new MicRecorder()
      await r.start()
      rec.current = r
      setState('recording')
    } catch (e) {
      setError(
        (e as Error).name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow the microphone for this site in the browser’s address bar, then try again.'
          : 'Could not start the microphone. Check that one is connected.',
      )
    }
  }

  const stop = async () => {
    try {
      const t = await rec.current!.stop()
      rec.current = null
      if (t.durationS < 0.8) {
        setError('That take was very short. Try again.')
        setState('idle')
        return
      }
      setTake(t)
      setTakeUrl(URL.createObjectURL(t.blob))
      setState('review')
    } catch {
      setError('The recording could not be read. Try again.')
      setState('idle')
    }
  }

  const save = async () => {
    if (!take) return
    setState('saving')
    try {
      const r = await api<{ recording: Recording }>('/recordings', {
        method: 'PUT',
        blob: take.blob,
        query: {
          blockKey: block.key,
          language: lang,
          clientId: personal ? client?.id : undefined,
          duration: take.durationS.toFixed(2),
        },
      })
      onSaved(r.recording)
    } catch (e) {
      setError((e as Error).message)
      setState('review')
    }
  }

  return (
    <Modal
      wide
      onClose={() => state !== 'recording' && state !== 'saving' && onClose()}
      title={
        <span>
          {block.title}
          <span className="ml-2 align-middle">
            <Pill color={STAGE_INFO[block.stage].color}>{STAGE_INFO[block.stage].label}</Pill>
          </span>
        </span>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{LANG_NAME[lang]}</span>
        <span>·</span>
        <span>{personal ? `Personal, for ${client ? firstName(client) : 'a client'} only` : 'Standard: recorded once, used for every client'}</span>
      </div>
      {block.caution && <div className="mb-3 rounded-2xl bg-sand px-4 py-2.5 text-sm">{block.caution}</div>}
      {missingVars && (
        <ErrorNote>
          {client
            ? 'Add this client’s safe place (in their own words) on their page first.'
            : 'Personal parts are recorded for a client. Open this from a client’s page or journey.'}
        </ErrorNote>
      )}
      <div
        className={`my-4 max-h-[46vh] overflow-y-auto rounded-[22px] bg-night px-6 py-5 font-display text-[1.4rem] leading-relaxed text-white/95 ${lang === 'hi' ? 'hi' : ''}`}
      >
        {script}
      </div>
      {lang === 'hi' && <p className="-mt-2 mb-3 text-xs text-faint">Hindi script is a draft. Adjust the wording as you speak; the recording is what clients hear.</p>}
      <p className="mb-4 text-sm text-muted">
        Speak slowly and warmly, leaving the pauses marked “…”. After this block, the journey adds {block.pauseAfterS} s of quiet nature sound.
      </p>
      <ErrorNote>{error}</ErrorNote>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {state === 'idle' && (
          <>
            <Button onClick={start} disabled={!MicRecorder.supported() || !!missingVars}>
              <Circle className="h-4 w-4 fill-current text-red-300" /> {existing ? 'Record a new take' : 'Start recording'}
            </Button>
            <Button variant="ghost" onClick={() => speakPreview(script, lang)}>
              <Volume2 className="h-4 w-4" /> Preview with browser voice
            </Button>
            {existing && (
              <div className="flex items-center gap-2 text-sm text-muted">
                Current take ({mmss(existing.duration_s)}):
                <audio controls preload="none" src={`/api/recordings/${existing.id}/audio`} className="h-9" />
              </div>
            )}
          </>
        )}
        {state === 'recording' && (
          <>
            <Button variant="danger" onClick={stop}>
              <Square className="h-4 w-4 fill-current" /> Stop
            </Button>
            <span className="font-mono text-lg tabular-nums">{mmss(elapsed)}</span>
            <div className="h-2 w-40 overflow-hidden rounded-full bg-line">
              <div className="h-full bg-ok transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <span className="text-sm text-danger">● Recording</span>
          </>
        )}
        {(state === 'review' || state === 'saving') && takeUrl && (
          <>
            <audio controls src={takeUrl} className="h-10" />
            <Button onClick={save} busy={state === 'saving'}>
              Save this take
            </Button>
            <Button variant="secondary" onClick={() => setState('idle')} disabled={state === 'saving'}>
              Retake
            </Button>
          </>
        )}
      </div>
      {!MicRecorder.supported() && <p className="mt-3 text-sm text-danger">This browser can’t record audio. Use Chrome, Edge or Safari.</p>}
    </Modal>
  )
}

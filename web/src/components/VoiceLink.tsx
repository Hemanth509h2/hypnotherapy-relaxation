import { Ear, EarOff, Mic, MicOff, Send, Video, VideoOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { recordedVoiceTrack } from '../audio/live'
import { randomId } from '../lib/camera'
import type { VoiceMsg } from '../lib/screenChannel'
import { ConsoleVoice, type MicStatus, type VoiceLinks } from '../lib/voice'
import { canSpeak, VOICE_LANGUAGES, type VoiceLanguage } from '../lib/voice/staadVoice'
import { useZonos3 } from '../lib/voice/zonos3'
import { AiVoiceSwitch } from './AiVoiceSwitch'
import { VoiceLanguageSelect } from './VoiceLanguageSelect'
import { Button } from './ui'

/** Console side of the voice link: the therapist's live mic (and, in journeys, the
    recorded blocks) to every client screen open on the client's own device, and,
    when the therapist asks and the client allows it, the client's voice back. */
export function useConsoleVoice(send: (m: VoiceMsg) => void, withRecordings: boolean) {
  const sendRef = useRef(send)
  sendRef.current = send
  const [links, setLinks] = useState<VoiceLinks>({ connected: 0, connecting: 0, failed: false, clientMics: 0 })
  const [hear, setHearState] = useState(false)
  const hearRef = useRef(false)
  const [mic, setMicStatus] = useState<MicStatus>('off')
  const [videoOn, setVideoOn] = useState(false)
  const [selfView, setSelfView] = useState<MediaStream | null>(null)
  const videoRef = useRef(false)
  // Holding to speak (the button or Space) shows the therapist's face to the client.
  const heldRef = useRef(false)
  const micOnRef = useRef(false)
  micOnRef.current = mic === 'on'
  // Off once the therapist turns the camera off; on again with "Show me".
  const faceOnHoldRef = useRef(true)
  const room = useMemo(randomId, [])
  const voice = useMemo(
    () => new ConsoleVoice((m) => sendRef.current(m), withRecordings ? recordedVoiceTrack : () => null, setLinks, setMicStatus),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => voice.close(), [voice])
  /** What the client screens are told (part of the screen state). */
  const screenVoice = useCallback(
    () => ({ room, hear: hearRef.current, video: videoRef.current, talking: heldRef.current || micOnRef.current }),
    [room],
  )
  const setVideo = async (on: boolean) => {
    videoRef.current = on
    setVideoOn(on)
    const stream = await voice.setVideo(on)
    setSelfView(stream)
    if (on && !stream) {
      // The camera could not start: revert the switch.
      videoRef.current = false
      setVideoOn(false)
    }
  }
  const setHear = (on: boolean) => {
    hearRef.current = on
    setHearState(on)
    voice.setHear(on)
  }
  /** Holding to speak: the camera starts on the first hold (the browser asks once)
      and stays ready, so later holds show the face at once. */
  const hold = (held: boolean) => {
    heldRef.current = held
    if (held && faceOnHoldRef.current && !videoRef.current) void setVideo(true)
  }
  return {
    voice,
    room,
    links,
    mic,
    setMic: (on: boolean) => void voice.setMic(on),
    hear,
    setHear,
    screenVoice,
    withRecordings,
    videoOn,
    selfView,
    setVideo: (on: boolean) => {
      faceOnHoldRef.current = on
      void setVideo(on)
    },
    hold,
  }
}

export type ConsoleVoiceState = ReturnType<typeof useConsoleVoice>

/** Languages offered in the type-to-speak box. The browser voices cover these; the
    on-device HD engine adds a real Hindi/Telugu voice. */
export const SPEAK_LANGUAGES = VOICE_LANGUAGES

const MIC_TEXT: Record<MicStatus, string> = {
  off: '',
  starting: 'Starting the microphone…',
  on: '',
  denied: 'The microphone is blocked. Allow it for this site in the browser, then try again.',
  error: 'The microphone could not start on this computer.',
}

function SelfView({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = stream
    if (stream) void v.play().catch(() => {})
  }, [stream])
  if (!stream) return null
  return (
    <div className="mt-2 overflow-hidden rounded-[16px] bg-black">
      <video ref={ref} autoPlay playsInline muted className="aspect-video w-full -scale-x-100 object-cover" />
    </div>
  )
}

export function VoicePanel({ voice, onMic, onHear, onSpeak, speakLang = 'en-IN' }: { voice: ConsoleVoiceState; onMic: (on: boolean) => void; onHear: (on: boolean) => void; onSpeak?: (text: string, lang: VoiceLanguage) => void; speakLang?: VoiceLanguage }) {
  const { links, mic, hear } = voice
  const micOn = mic === 'on'
  const linkText = links.connected
    ? `The client’s device is connected${links.connected > 1 ? ` (${links.connected} devices)` : ''}.`
    : links.connecting
      ? 'Connecting to the client’s device…'
      : links.failed
        ? 'The sound could not reach the client’s device. Some networks block it: try another network or a phone hotspot.'
        : 'Waiting for the client to open the screen link on their own device and tap “Tap to begin”.'
  return (
    <div className="rs-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="rs-label mb-0 min-w-0">
          Your voice on the client’s device{' '}
          {links.connected > 0 && <span className="ml-1 rounded-full bg-ok px-2 py-0.5 text-white">connected</span>}
        </span>
        {micOn ? (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="secondary" onClick={() => onMic(false)}>
            <Mic className="h-4 w-4" /> Mic on: turn off
          </Button>
        ) : (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="secondary" onClick={() => onMic(true)} disabled={mic === 'starting'}>
            <MicOff className="h-4 w-4" /> Turn on mic
          </Button>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">{linkText}</p>
      {voice.withRecordings && <p className="mt-1 text-sm text-muted">Recorded blocks play on the client’s device too.</p>}
      {MIC_TEXT[mic] && <p className="mt-1 text-sm text-danger">{MIC_TEXT[mic]}</p>}

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="rs-label mb-0 min-w-0">Show your face while you speak</span>
        {voice.videoOn ? (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="quiet" onClick={() => voice.setVideo(false)}>
            <VideoOff className="h-4 w-4" /> Turn off
          </Button>
        ) : (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="secondary" onClick={() => voice.setVideo(true)}>
            <Video className="h-4 w-4" /> Show me
          </Button>
        )}
      </div>
      {voice.videoOn && <SelfView stream={voice.selfView} />}
      {!voice.videoOn && (
        <p className="mt-1 text-xs text-muted">Holding to speak turns your camera on and shows your face to the client. Turn it off here to keep it off.</p>
      )}
      {voice.videoOn && (
        <p className="mt-1 text-xs text-muted">
          Your face pops up in the middle of the client’s screen while you hold to speak (or the mic is on). It goes
          straight to their device and is not recorded.
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        {micOn
          ? 'The client hears you live. Use headphones so they don’t hear the console’s sound twice.'
          : 'Turn on the mic to speak to the client through their screen. Leave it off if you are talking on Zoom or Meet.'}{' '}
        The sound goes straight to their device and is not recorded.
      </p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="rs-label mb-0 min-w-0">
          Client’s voice {hear && links.clientMics > 0 && <span className="ml-1 rounded-full bg-ok px-2 py-0.5 text-white">you hear them</span>}
        </span>
        {hear ? (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="quiet" onClick={() => onHear(false)}>
            <EarOff className="h-4 w-4" /> Stop
          </Button>
        ) : (
          <Button size="sm" className="shrink-0 whitespace-nowrap" variant="secondary" onClick={() => onHear(true)}>
            <Ear className="h-4 w-4" /> Ask to hear the client
          </Button>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">
        {!hear
          ? 'Hear the client through their own device, so you need no Zoom or Meet. They allow it with a tap and can turn it off any time.'
          : links.clientMics > 0
            ? 'You hear the client live. Nothing is recorded.'
            : links.connected
              ? 'Waiting for the client to allow the microphone on their device (or they chose “Not now”).'
              : 'Waiting for the client’s device to connect.'}
      </p>

      {onSpeak && <SpeakToClient onSpeak={onSpeak} defaultLang={speakLang} />}
    </div>
  )
}

/** Type a line; the computer speaks it on the client's screen (and on the console). */
function SpeakToClient({ onSpeak, defaultLang }: { onSpeak: (text: string, lang: VoiceLanguage) => void; defaultLang: VoiceLanguage }) {
  const [text, setText] = useState('')
  const [lang, setLang] = useState<VoiceLanguage>(defaultLang)
  useZonos3() // re-render when the AI voices come on
  const send = () => {
    const t = text.trim()
    if (!t) return
    onSpeak(t, lang)
    setText('')
  }
  return (
    <div className="mt-3 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="rs-label mb-0 min-w-0">Type to speak to the client</span>
        <VoiceLanguageSelect
          className="w-40 shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold"
          value={lang}
          onChange={setLang}
          options={SPEAK_LANGUAGES}
          showNote={false}
        />
      </div>
      {/* A language with no voice here: offer the AI voices right where it is chosen. */}
      {!canSpeak(lang) && (
        <div className="mt-2">
          <AiVoiceSwitch compact />
        </div>
      )}
      <div className="mt-2 flex flex-col gap-2">
        <textarea
          className="rs-field min-h-[72px] w-full resize-none"
          rows={2}
          placeholder="Type a line and press Enter…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        <Button size="sm" variant="secondary" className="self-end whitespace-nowrap" onClick={send} disabled={!text.trim()}>
          <Send className="h-4 w-4" /> Speak
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted">Read by the computer on the client’s screen. Enter sends; Shift+Enter makes a new line.</p>
    </div>
  )
}

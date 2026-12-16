import { ChevronDown, Ear, EarOff, Mic, MicOff, PhoneOff, Send, Video, VideoOff } from 'lucide-react'
import { CAMERA_TEXT, type ConsoleCameraState } from './ClientCamera'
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

/** A video element showing a live stream (muted: the sound travels separately). */
function StreamVideo({ stream, className }: { stream: MediaStream | null; className: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = stream
    if (stream) void v.play().catch(() => {})
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted className={className} />
}

const CAM_SIZES = { S: 'aspect-[16/9]', M: 'aspect-[4/3]', L: 'aspect-[3/4]' } as const
type CamSize = keyof typeof CAM_SIZES

/** The video call in one card: the client on camera (with you in the corner), one
    button to start or end the call, and each part's own switch folded away. Every
    part shows whether it is on. Nothing is recorded. */
export function CallPanel({
  voice,
  camera,
  inCall,
  onCall,
  onMic,
  onHear,
  onCamera,
  onSpeak,
  speakLang = 'en-IN',
}: {
  voice: ConsoleVoiceState
  camera: ConsoleCameraState
  inCall: boolean
  onCall: (on: boolean) => void
  onMic: (on: boolean) => void
  onHear: (on: boolean) => void
  onCamera: (on: boolean) => void
  onSpeak?: (text: string, lang: VoiceLanguage) => void
  speakLang?: VoiceLanguage
}) {
  const { links, mic, hear } = voice
  const micOn = mic === 'on'
  const [size, setSize] = useState<CamSize>('M')
  const device = links.connected
    ? 'connected'
    : links.connecting
      ? 'connecting…'
      : links.failed
        ? 'could not connect'
        : 'not open yet'
  // What needs the therapist's attention, if anything.
  const note = links.failed
    ? 'The client’s device could not connect. Try another network or a phone hotspot.'
    : !links.connected && !links.connecting
      ? 'The client opens the client link on their own phone or computer and taps “Tap to begin”.'
      : MIC_TEXT[mic] || (camera.want && !camera.stream ? CAMERA_TEXT[camera.status] : '') || ''
  const chips: [string, boolean][] = [
    [`Client’s device ${device}`, links.connected > 0],
    [micOn ? 'Your mic on' : 'Your mic off', micOn],
    [voice.videoOn ? 'Your camera on' : 'Your camera off', voice.videoOn],
    [camera.status === 'live' ? 'Client camera live' : 'Client camera off', camera.status === 'live'],
    [hear && links.clientMics > 0 ? 'You hear the client' : 'Client’s mic off', hear && links.clientMics > 0],
  ]
  const row = 'flex items-center justify-between gap-2 text-sm'
  const btn = 'shrink-0 whitespace-nowrap'

  return (
    <div className="rs-card overflow-hidden">
      {camera.stream || voice.videoOn ? (
        <div className={`relative ${CAM_SIZES[size]} bg-black`}>
          {/* The client, mirrored as people expect to see a face. */}
          <StreamVideo stream={camera.stream} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          {!camera.stream && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/60">{camera.want ? 'Waiting for the client’s camera…' : 'The client’s camera is off'}</div>}
          {voice.videoOn && voice.selfView && (
            <div className="absolute bottom-3 right-3 w-[30%] overflow-hidden rounded-xl border border-white/25 bg-black shadow-lg">
              <StreamVideo stream={voice.selfView} className="aspect-[4/3] w-full -scale-x-100 object-cover" />
            </div>
          )}
          {camera.status === 'live' && <span className="absolute left-3 top-3 rounded-full bg-ok px-2.5 py-0.5 text-xs font-bold text-white">Client live</span>}
          {camera.stream && (
            <div className="absolute right-3 top-3 flex overflow-hidden rounded-full bg-black/55 text-xs font-semibold text-white">
              {(Object.keys(CAM_SIZES) as CamSize[]).map((k) => (
                <button key={k} type="button" onClick={() => setSize(k)} className={`px-2.5 py-1 ${size === k ? 'bg-white text-ink' : 'hover:bg-white/20'}`}>
                  {k}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div className="space-y-3 p-4">
        {inCall ? (
          <Button variant="danger" className="w-full" onClick={() => onCall(false)}>
            <PhoneOff className="h-4 w-4" /> End video call
          </Button>
        ) : (
          <Button className="w-full" onClick={() => onCall(true)}>
            <Video className="h-4 w-4" /> Start video call
          </Button>
        )}
        <div className="flex flex-wrap gap-1.5">
          {chips.map(([label, on]) => (
            <span key={label} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${on ? 'bg-ok-soft text-ok' : 'bg-sand text-muted'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-ok' : 'bg-faint'}`} />
              {label}
            </span>
          ))}
        </div>
        {note && <p className={`text-sm ${MIC_TEXT[mic] && note === MIC_TEXT[mic] ? 'text-danger' : 'text-muted'}`}>{note}</p>}
        {inCall && <p className="text-xs text-muted">Use headphones so the console’s sound doesn’t echo back to the client.</p>}

        <details className="group border-t border-line pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" /> Turn parts on or off
          </summary>
          <div className="mt-3 space-y-2.5">
            <div className={row}>
              <span>Your mic</span>
              <Button size="sm" className={btn} variant={micOn ? 'quiet' : 'secondary'} onClick={() => onMic(!micOn)} disabled={mic === 'starting'}>
                {micOn ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {micOn ? 'Turn off' : 'Turn on'}
              </Button>
            </div>
            <div className={row}>
              <span>Your camera</span>
              <Button size="sm" className={btn} variant={voice.videoOn ? 'quiet' : 'secondary'} onClick={() => voice.setVideo(!voice.videoOn)}>
                {voice.videoOn ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />} {voice.videoOn ? 'Turn off' : 'Turn on'}
              </Button>
            </div>
            <div className={row}>
              <span>Client’s camera</span>
              <Button size="sm" className={btn} variant={camera.want ? 'quiet' : 'secondary'} onClick={() => onCamera(!camera.want)}>
                {camera.want ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />} {camera.want ? 'Stop' : 'Ask'}
              </Button>
            </div>
            <div className={row}>
              <span>Client’s voice</span>
              <Button size="sm" className={btn} variant={hear ? 'quiet' : 'secondary'} onClick={() => onHear(!hear)}>
                {hear ? <EarOff className="h-4 w-4" /> : <Ear className="h-4 w-4" />} {hear ? 'Stop' : 'Hear them'}
              </Button>
            </div>
            {!voice.videoOn && <p className="text-xs text-muted">Holding to speak turns your camera on and shows your face to the client.</p>}
          </div>
        </details>

        {onSpeak && <SpeakToClient onSpeak={onSpeak} defaultLang={speakLang} />}
        <p className="text-xs text-faint">Straight between the two devices. Nothing is recorded.</p>
      </div>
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
    <details className="group border-t border-line pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" /> Type a line to read aloud
      </summary>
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
        <div className="flex items-center justify-end gap-2">
          <VoiceLanguageSelect
            className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold"
            value={lang}
            onChange={setLang}
            options={SPEAK_LANGUAGES}
            showNote={false}
          />
          <Button size="sm" variant="secondary" className="whitespace-nowrap" onClick={send} disabled={!text.trim()}>
            <Send className="h-4 w-4" /> Speak
          </Button>
        </div>
      </div>
    </details>
  )
}

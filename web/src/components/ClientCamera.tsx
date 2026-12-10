import { Video, VideoOff } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ConsoleCamera, randomId, type ConsoleCamStatus } from '../lib/camera'
import type { RtcMsg } from '../lib/screenChannel'
import { Button } from './ui'

/** Console side of the client camera: one way only, the client's video to the
    therapist. The therapist's camera is never used. */
export function useConsoleCamera(send: (m: RtcMsg) => void) {
  const sendRef = useRef(send)
  sendRef.current = send
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<ConsoleCamStatus>('off')
  const [want, setWant] = useState(false)
  const room = useMemo(randomId, [])
  const cam = useMemo(() => new ConsoleCamera((m) => sendRef.current(m), setStream, setStatus), [])
  useEffect(() => () => cam.close(), [cam])
  const ask = (on: boolean) => {
    cam.enabled = on
    setWant(on)
    if (!on) cam.close()
    setStatus(on ? 'asking' : 'off')
  }
  return { cam, stream, status, want, room, ask }
}

export type ConsoleCameraState = ReturnType<typeof useConsoleCamera>

const STATUS: Record<ConsoleCamStatus, string> = {
  off: 'See the client on camera while they use the screen on their own device. Only you see it; nothing is recorded.',
  asking: 'Waiting for the client to allow the camera on their device…',
  connecting: 'Connecting the video…',
  live: '',
  declined: 'The client turned the camera off (or chose “Not now”).',
  failed: 'The video could not connect. Some networks block direct video: try another network or a phone hotspot.',
}

const SIZES = { S: 'aspect-[4/1]', M: 'aspect-[4/3]', L: 'aspect-[3/4]' } as const
type CamSize = keyof typeof SIZES

export function ClientCameraPanel({ camera, onAsk }: { camera: ConsoleCameraState; onAsk: (on: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [size, setSize] = useState<CamSize>('M')
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = camera.stream
    if (camera.stream) void v.play().catch(() => {})
  }, [camera.stream])
  return (
    <div className="rs-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <span className="rs-label mb-0">Client camera {camera.status === 'live' && <span className="ml-1 rounded-full bg-ok px-2 py-0.5 text-white">live</span>}</span>
        <div className="flex items-center gap-2">
          {camera.stream && (
            <div className="flex overflow-hidden rounded-full border border-line text-xs font-semibold">
              {(Object.keys(SIZES) as CamSize[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSize(k)}
                  className={`px-2.5 py-1 ${size === k ? 'bg-[var(--strong-bg)] text-white' : 'bg-surface text-muted hover:text-ink'}`}
                  title={k === 'S' ? 'Small' : k === 'M' ? 'Medium' : 'Large'}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          {camera.want ? (
            <Button size="sm" variant="quiet" onClick={() => onAsk(false)}>
              <VideoOff className="h-4 w-4" /> Stop
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => onAsk(true)}>
              <Video className="h-4 w-4" /> Ask for camera
            </Button>
          )}
        </div>
      </div>
      <div className={camera.stream ? `relative ${SIZES[size]} bg-black` : 'hidden'}>
        {/* Mirrored, as people expect to see a face; muted (there is no sound in it). */}
        <video ref={ref} autoPlay playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
      </div>
      {!camera.stream && <p className="px-4 pb-4 text-sm text-muted">{STATUS[camera.status]}</p>}
      {camera.stream && <p className="px-4 py-2 text-xs text-muted">Only you see this. It goes straight from their device to yours and is not recorded.</p>}
    </div>
  )
}

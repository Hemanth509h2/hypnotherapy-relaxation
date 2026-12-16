import { useEffect, useMemo, useRef, useState } from 'react'
import { ConsoleCamera, randomId, type ConsoleCamStatus } from '../lib/camera'
import type { RtcMsg } from '../lib/screenChannel'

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

/** What the console says about the client's camera while it is not showing. */
export const CAMERA_TEXT: Record<ConsoleCamStatus, string> = {
  off: 'Works when the client opens the client link on their own phone or computer.',
  asking: 'Waiting for the client’s camera…',
  connecting: 'Connecting the video…',
  live: '',
  declined: 'The client turned the camera off.',
  failed: 'The video could not connect. Try another network or a phone hotspot.',
}

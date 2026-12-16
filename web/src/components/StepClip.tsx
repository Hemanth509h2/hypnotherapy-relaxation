import { useEffect, useRef } from 'react'
import { clipSrc } from '../lib/clipCache'

/** The current step's clip on the therapist's side: silent and looping. */
export function StepClip({ url, className }: { url: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.src = clipSrc(url, 'console')
    void v.play().catch(() => {})
    // Without this a removed video can keep downloading.
    return () => {
      v.removeAttribute('src')
      v.load()
    }
  }, [url])
  return <video ref={ref} className={className} autoPlay loop muted playsInline />
}

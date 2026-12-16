import { useEffect, useRef, type CSSProperties } from 'react'
import { youTubeEmbedUrl } from '../lib/backdrop'

/** A muted, looping YouTube video that holds still while the session is paused. */
export function YouTubeFrame({ id, paused = false, className, style }: { id: string; paused?: boolean; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const wasPaused = useRef(false)
  useEffect(() => {
    const send = (func: 'pauseVideo' | 'playVideo') =>
      ref.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube-nocookie.com')
    if (!paused) {
      if (wasPaused.current) send('playVideo')
      wasPaused.current = false
      return
    }
    wasPaused.current = true
    send('pauseVideo')
    // The player ignores commands until it has loaded, so keep asking while paused.
    const t = setInterval(() => send('pauseVideo'), 1000)
    return () => clearInterval(t)
  }, [paused, id])
  return (
    <iframe
      ref={ref}
      key={id}
      src={youTubeEmbedUrl(id)}
      title="Nature video"
      allow="autoplay; encrypted-media"
      referrerPolicy="strict-origin-when-cross-origin"
      tabIndex={-1}
      className={`pointer-events-none border-0 ${className ?? ''}`}
      style={style}
    />
  )
}

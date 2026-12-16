import { clipSrc } from '../lib/clipCache'
import { useEffect, useRef, useState } from 'react'
import { SCENE_BY_KEY, type SceneDef } from '../audio/ambient'
import type { Backdrop } from '../lib/backdrop'
import { YouTubeFrame } from './YouTubeFrame'

/* What the client sees: a looping video or a drawn nature scene, dimmed and
   slowed by depth. Visuals matter mainly in the first minutes (eyes close after
   that), so this stays light. */

interface Props {
  scene: string
  backdrop: Backdrop
  depth: number // 0..1
  grounding?: boolean
  videoVolume?: number
  /** Local Date.now() when the shared video timeline started: keeps every screen's video in step. */
  videoEpoch?: number
  /** Session paused: the video holds still (the shared timeline is shifted on resume). */
  paused?: boolean
  /** Called if a video with sound was blocked from autoplaying (needs a click). */
  onSoundBlocked?: (blocked: boolean) => void
  className?: string
}

export function SceneView({ scene, backdrop, depth, grounding, videoVolume = 1, videoEpoch, paused = false, onSoundBlocked, className = '' }: Props) {
  // Grounding brightens everything at once.
  const dim = grounding ? 0 : 0.55 * depth
  // If a video file can't load (missing, or offline), fall back to the drawn scene.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const fileOk = backdrop.kind === 'file' && failedUrl !== backdrop.url
  // Callers usually pass "absolute inset-0"; without a position class, default to relative.
  const position = /\b(absolute|fixed|relative)\b/.test(className) ? '' : 'relative'
  return (
    <div className={`overflow-hidden bg-black ${position} ${className}`} style={{ containerType: 'size' }}>
      {backdrop.kind === 'youtube' ? (
        <YouTubeFrame
          id={backdrop.id}
          paused={paused}
          className="absolute top-1/2 left-1/2"
          style={{
            width: 'max(100cqw, calc(100cqh * 16 / 9))',
            height: 'max(100cqh, calc(100cqw * 9 / 16))',
            // A little larger than the frame hides YouTube's title and logo strips.
            transform: 'translate(-50%, -50%) scale(1.18)',
          }}
        />
      ) : backdrop.kind === 'file' && fileOk ? (
        <FileVideo
          url={backdrop.url}
          sound={backdrop.sound}
          contain={backdrop.fit === 'contain'}
          volume={videoVolume}
          epoch={videoEpoch}
          paused={paused}
          onSoundBlocked={onSoundBlocked}
          onFail={() => setFailedUrl(backdrop.url)}
        />
      ) : (
        <SceneCanvas scene={SCENE_BY_KEY[scene] ?? SCENE_BY_KEY.forest} depth={depth} grounding={!!grounding} />
      )}
      <div
        className="pointer-events-none absolute inset-0 transition-[background-color] duration-[3000ms]"
        style={{ backgroundColor: `rgba(8, 12, 24, ${dim})` }}
      />
      {grounding && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-amber-200/25 to-transparent transition-opacity duration-1000" />
      )}
    </div>
  )
}

function FileVideo({
  url,
  sound,
  contain,
  volume,
  epoch,
  paused,
  onSoundBlocked,
  onFail,
}: {
  url: string
  sound: boolean
  contain?: boolean
  volume: number
  epoch?: number
  paused: boolean
  onSoundBlocked?: (b: boolean) => void
  onFail: () => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const failRef = useRef(onFail)
  failRef.current = onFail
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (paused) v.pause()
    else if (v.paused && v.readyState >= 2) void v.play().catch(() => {})
  }, [paused])
  // Attach the video. HLS (.m3u8) plays natively in Safari; other browsers use hls.js,
  // loaded only when needed.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    let cancelled = false
    let hls: { destroy(): void } | null = null
    if (!url.endsWith('.m3u8') || v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = clipSrc(url)
    } else {
      import('hls.js')
        .then(({ default: Hls }) => {
          if (cancelled) return
          if (!Hls.isSupported()) return failRef.current()
          const h = new Hls({ maxBufferLength: 20 })
          hls = h
          // After sleep or a network drop, try to recover before giving up on the video.
          let recoveries = 0
          h.on(Hls.Events.ERROR, (_e, d) => {
            if (!d.fatal) return
            if (recoveries++ < 5 && d.type === Hls.ErrorTypes.NETWORK_ERROR) setTimeout(() => h.startLoad(), 1500 * recoveries)
            else if (recoveries < 5 && d.type === Hls.ErrorTypes.MEDIA_ERROR) h.recoverMediaError()
            else failRef.current()
          })
          h.on(Hls.Events.FRAG_LOADED, () => {
            recoveries = 0
          })
          h.loadSource(url)
          h.attachMedia(v)
        })
        .catch(() => failRef.current())
    }
    return () => {
      cancelled = true
      hls?.destroy()
      v.removeAttribute('src')
      v.load()
    }
  }, [url])
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = !sound
    let stopped = false
    const start = () => {
      if (stopped || pausedRef.current) return
      v.play()
        .then(() => onSoundBlocked?.(false))
        .catch((e: DOMException) => {
          // hls.js attaching the video interrupts an early play(): try again once it has loaded.
          if (e?.name === 'AbortError') {
            v.addEventListener('loadeddata', start, { once: true })
            return
          }
          // Browsers block autoplay with sound until the page is clicked. Start muted
          // so the picture runs, and ask for a click to turn the sound on.
          if (sound) {
            v.muted = true
            void v.play().catch(() => {})
            onSoundBlocked?.(true)
          }
        })
    }
    start()
    return () => {
      stopped = true
      v.removeEventListener('loadeddata', start)
    }
  }, [url, sound, onSoundBlocked])
  // Follow the shared timeline: position = (now - epoch), looped. Small drift is
  // corrected by playing a few percent faster or slower (no audible jump); only a
  // large gap (after loading or a stall) is fixed by seeking.
  useEffect(() => {
    const v = ref.current
    if (!v || epoch === undefined) return
    const id = setInterval(() => {
      const dur = v.duration
      if (pausedRef.current) {
        if (!v.paused) v.pause()
        return
      }
      // The browser pauses video in the background or when the device sleeps: start it again.
      if (v.paused && document.visibilityState === 'visible' && v.readyState >= 2) {
        void v.play().catch(() => {})
        return
      }
      if (!Number.isFinite(dur) || dur <= 0 || v.paused || v.seeking || v.readyState < 3) return
      const target = ((((Date.now() - epoch) / 1000) % dur) + dur) % dur
      let d = v.currentTime - target
      if (d > dur / 2) d -= dur
      if (d < -dur / 2) d += dur
      if (Math.abs(d) > 1) {
        v.playbackRate = 1
        const to = (target + 0.2) % dur // a little ahead: the seek itself takes time
        // Where the video can't be moved to (not downloaded, and the server sends only
        // whole files), a seek would restart it every time: let it play on instead.
        if (v.seekable.length && v.seekable.end(v.seekable.length - 1) >= to) v.currentTime = to
      } else if (Math.abs(d) > 0.03) {
        v.playbackRate = Math.max(0.94, Math.min(1.06, 1 - d * 0.5))
      } else if (v.playbackRate !== 1) {
        v.playbackRate = 1
      }
    }, 500)
    return () => {
      clearInterval(id)
      v.playbackRate = 1
    }
  }, [epoch, url])
  useEffect(() => {
    const v = ref.current
    if (!v) return
    // Smooth volume steps so a dip never clicks.
    const target = Math.max(0, Math.min(1, volume))
    const id = setInterval(() => {
      const d = target - v.volume
      if (Math.abs(d) < 0.02) {
        v.volume = target
        clearInterval(id)
      } else v.volume = v.volume + d * 0.3
    }, 40)
    return () => clearInterval(id)
  }, [volume])
  return (
    <video
      ref={ref}
      loop
      autoPlay
      playsInline
      muted={!sound}
      preload="auto"
      onError={onFail}
      className={`absolute inset-0 h-full w-full ${contain ? 'object-contain' : 'object-cover'}`}
    />
  )
}

/** Turns on a file video's sound after a click (autoplay rules). */
export function unmuteBackdropVideos() {
  document.querySelectorAll('video').forEach((v) => {
    v.muted = false
    void v.play()
  })
}

/* ------------------------------------------------------------ drawn scene */

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (p: number, s: number) => (p >> s) & 255
  const c = (s: number) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t)
  return `rgb(${c(16)}, ${c(8)}, ${c(0)})`
}

interface Particle {
  x: number
  y: number
  v: number
  s: number
  p: number
}

function SceneCanvas({ scene, depth, grounding }: { scene: SceneDef; depth: number; grounding: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ depth, grounding })
  live.current = { depth, grounding }
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

  useEffect(() => {
    const canvas = ref.current!
    const g = canvas.getContext('2d')!
    let raf = 0
    let w = 0
    let h = 0
    let t = 0
    let last = performance.now()
    let shownDepth = live.current.depth
    const parts: Particle[] = []
    const count = scene.particles === 'rain' ? 140 : scene.particles === 'mist' ? 10 : 46
    for (let i = 0; i < count; i++) {
      parts.push({ x: Math.random(), y: Math.random(), v: 0.5 + Math.random(), s: Math.random(), p: Math.random() * 6.28 })
    }

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const night = scene.key === 'night'
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      shownDepth += (live.current.depth - shownDepth) * Math.min(1, dt * 0.6)
      const d = live.current.grounding ? 0 : shownDepth
      const speed = (reduced ? 0.25 : 1) * (1 - 0.65 * d)
      t += dt * speed

      // sky, deepening towards dusk with depth
      const sky = g.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, mix(scene.sky[0], night ? '#0b0f22' : '#3a4a6b', d * 0.6))
      sky.addColorStop(1, mix(scene.sky[1], night ? '#141b38' : '#5d5a7a', d * 0.5))
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)

      // sun or moon, slowly sinking with depth
      const sx = w * 0.68
      const sy = h * (0.26 + 0.12 * d)
      const r = Math.min(w, h) * 0.07
      const glow = g.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 5)
      glow.addColorStop(0, `${scene.sun}cc`)
      glow.addColorStop(1, `${scene.sun}00`)
      g.fillStyle = glow
      g.fillRect(0, 0, w, h)
      g.fillStyle = scene.sun
      g.globalAlpha = 0.9
      g.beginPath()
      g.arc(sx, sy, r, 0, Math.PI * 2)
      g.fill()
      g.globalAlpha = 1

      if (night) {
        for (let i = 0; i < 60; i++) {
          const x = (i * 97.13) % 1
          const y = ((i * 53.71) % 1) * 0.5
          g.fillStyle = `rgba(255,255,240,${0.3 + 0.3 * Math.sin(t * 0.8 + i)})`
          g.fillRect(x * w, y * h, 1.5, 1.5)
        }
      }

      // three layers of land or water, back to front
      scene.land.forEach((col, i) => {
        const base = h * (0.55 + i * 0.13)
        g.fillStyle = col
        g.beginPath()
        g.moveTo(0, h)
        for (let x = 0; x <= w + 10; x += 10) {
          const u = x / w
          let y: number
          if (scene.shape === 'waves') {
            y = base + Math.sin(u * 9 + t * (0.6 + i * 0.25) + i) * (6 + i * 4) + Math.sin(u * 23 - t * 0.9) * 2
          } else if (scene.shape === 'mountains' && i === 0) {
            const peak = Math.abs(((u * 3 + 0.2) % 1) - 0.5) * 2
            y = base - h * 0.22 * (1 - peak) + Math.sin(u * 40) * 3
          } else {
            y = base + Math.sin(u * (3 + i) + i * 1.7) * h * 0.04 + Math.sin(u * 11 + i) * h * 0.012
          }
          g.lineTo(x, y)
        }
        g.lineTo(w, h)
        g.closePath()
        g.fill()
      })

      // particles
      for (const p of parts) {
        if (scene.particles === 'rain') {
          p.y += dt * speed * (1.2 + p.v)
          if (p.y > 1) {
            p.y = -0.05
            p.x = Math.random()
          }
          g.strokeStyle = 'rgba(220,230,240,0.35)'
          g.lineWidth = 1
          g.beginPath()
          g.moveTo(p.x * w, p.y * h)
          g.lineTo(p.x * w - 3, p.y * h + 14)
          g.stroke()
        } else if (scene.particles === 'fireflies') {
          const x = (p.x + Math.sin(t * 0.2 * p.v + p.p) * 0.03) * w
          const y = (0.5 + p.y * 0.45 + Math.cos(t * 0.25 * p.v + p.p) * 0.03) * h
          const a = 0.25 + 0.5 * Math.max(0, Math.sin(t * p.v + p.p))
          g.fillStyle = `rgba(250, 240, 150, ${a})`
          g.beginPath()
          g.arc(x, y, 1.5 + p.s * 1.5, 0, Math.PI * 2)
          g.fill()
        } else if (scene.particles === 'leaves') {
          p.y += dt * speed * 0.04 * p.v
          p.x += dt * speed * 0.015 * Math.sin(t + p.p)
          if (p.y > 1) {
            p.y = -0.03
            p.x = Math.random()
          }
          g.fillStyle = `rgba(${200 + p.s * 40}, ${170 + p.s * 40}, 90, 0.55)`
          g.beginPath()
          g.ellipse(p.x * w, p.y * h, 4, 2, t * p.v + p.p, 0, Math.PI * 2)
          g.fill()
        } else if (scene.particles === 'sparkle') {
          const x = p.x * w
          const y = (0.62 + p.y * 0.35) * h
          const a = Math.max(0, Math.sin(t * 1.5 * p.v + p.p)) * 0.6
          g.fillStyle = `rgba(255,255,255,${a})`
          g.fillRect(x, y, 2, 1)
        } else {
          // mist drifting across the valley
          p.x += dt * speed * 0.01 * p.v
          if (p.x > 1.3) p.x = -0.3
          const y = (0.55 + p.y * 0.3) * h
          const grad = g.createRadialGradient(p.x * w, y, 0, p.x * w, y, w * 0.25)
          grad.addColorStop(0, 'rgba(255,255,255,0.18)')
          grad.addColorStop(1, 'rgba(255,255,255,0)')
          g.fillStyle = grad
          g.fillRect(0, 0, w, h)
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [scene, reduced])

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />
}

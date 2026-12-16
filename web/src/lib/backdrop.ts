/* What the client sees behind the breath pacer.

   - youtube: a looping YouTube video, muted (the app's own nature sound plays).
   - file:    a video served from web/public/videos/, cut into short HLS pieces
              (Workers serves files up to 25 MiB each). It may use its own
              sound; the depth dial and the hold-to-dip button still lower it.
   - scene:   the drawn, animated nature scene. Works offline.

   The choice is remembered per browser. */

export type Backdrop =
  | { kind: 'scene' }
  | { kind: 'youtube'; id: string; label?: string }
  | { kind: 'file'; url: string; label?: string; sound: boolean; /** Show the whole frame (letterboxed) instead of filling the screen. */ fit?: 'contain' }

export const DEFAULT_YOUTUBE = { id: 'TfuNwm3D3Qc', label: 'Mountains, drone view (4K)' }

/** Videos shipped with the site (see the README for how to add one). Each belongs
    to a nature-sound scene: picking that sound shows its video, and the reverse. */
export const LOCAL_VIDEOS: { url: string; label: string; hasSound: boolean; scene: string }[] = [
  { url: '/videos/mountains/index.m3u8', label: 'Alpine mountains (with sound)', hasSound: true, scene: 'mountainWind' },
  { url: '/videos/stream/index.m3u8', label: 'Mountain stream (with sound)', hasSound: true, scene: 'forestRiver' },
  { url: '/videos/ocean/index.m3u8', label: 'Ocean waves (with sound)', hasSound: true, scene: 'ocean' },
  { url: '/videos/forest/index.m3u8', label: 'Forest (with sound)', hasSound: true, scene: 'forest' },
  { url: '/videos/night-sky/index.m3u8', label: 'Starry night sky (with sound)', hasSound: true, scene: 'night' },
]

/** The shipped video that belongs to a nature-sound scene, if there is one. */
export function videoForScene(scene: string) {
  return LOCAL_VIDEOS.find((v) => v.scene === scene)
}

/** The nature-sound scene a shipped video belongs to. */
export function sceneForVideo(url: string) {
  return LOCAL_VIDEOS.find((v) => v.url === url)?.scene
}

// Version 2: the video's own sound became the default, so earlier saved choices
// (saved with it off) start again from the default.
const KEY = 'rs-backdrop-2'

export function defaultBackdrop(): Backdrop {
  const local = LOCAL_VIDEOS[0]
  if (local) return { kind: 'file', url: local.url, label: local.label, sound: local.hasSound }
  return { kind: 'youtube', ...DEFAULT_YOUTUBE }
}

export function loadBackdrop(): Backdrop {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const b = JSON.parse(raw) as Backdrop
      // Earlier versions served the video as one .mp4 file.
      if (b.kind === 'file' && b.url === '/videos/mountains.mp4') b.url = LOCAL_VIDEOS[0].url
      if (b.kind === 'scene' || (b.kind === 'youtube' && b.id) || (b.kind === 'file' && b.url)) return b
    }
  } catch {}
  return defaultBackdrop()
}

export function saveBackdrop(b: Backdrop) {
  try {
    localStorage.setItem(KEY, JSON.stringify(b))
  } catch {}
}

/** Accepts a YouTube link in any common form, or a bare video id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
  try {
    const u = new URL(s)
    if (u.hostname === 'youtu.be') return u.pathname.slice(1, 12) || null
    if (u.hostname.endsWith('youtube.com') || u.hostname.endsWith('youtube-nocookie.com')) {
      const v = u.searchParams.get('v')
      if (v) return v.slice(0, 11)
      const m = /\/(embed|shorts|live)\/([A-Za-z0-9_-]{11})/.exec(u.pathname)
      if (m) return m[2]
    }
  } catch {}
  return null
}

/** Muted, looping, chrome-free embed. Looping one video needs playlist=<same id>. */
export function youTubeEmbedUrl(id: string) {
  const p = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    loop: '1',
    playlist: id,
    controls: '0',
    disablekb: '1',
    fs: '0',
    modestbranding: '1',
    rel: '0',
    playsinline: '1',
    iv_load_policy: '3',
    enablejsapi: '1', // lets the page pause it (YouTubeFrame)
  })
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`
}

export function backdropLabel(b: Backdrop) {
  if (b.kind === 'scene') return 'Animated scene'
  if (b.kind === 'youtube') return b.label || 'YouTube video'
  return b.label || 'Video file'
}

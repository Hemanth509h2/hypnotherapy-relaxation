import { useState } from 'react'
import { PICK_SCENES } from '../audio/ambient'
import { DEFAULT_YOUTUBE, LOCAL_VIDEOS, parseYouTubeId, videoForScene, type Backdrop } from '../lib/backdrop'

/** Chooses what the client sees, and which nature sound plays. */
export function BackdropPicker({
  backdrop,
  onBackdrop,
  scene,
  onScene,
}: {
  backdrop: Backdrop
  onBackdrop: (b: Backdrop) => void
  scene: string
  onScene: (s: string) => void
}) {
  const [link, setLink] = useState(backdrop.kind === 'youtube' ? `https://www.youtube.com/watch?v=${backdrop.id}` : '')
  const [linkError, setLinkError] = useState<string | null>(null)
  const fileSound = backdrop.kind === 'file' && backdrop.sound

  // Each shipped video belongs to a nature sound. While a shipped video is showing,
  // picking a sound shows its video; picking a video picks its sound (unless the
  // video's own sound is playing alone). Backdrop first: the page may reset the
  // sound when the backdrop changes.
  const pickScene = (key: string) => {
    const v = videoForScene(key)
    if (backdrop.kind === 'file' && v && v.url !== backdrop.url) {
      onBackdrop({ kind: 'file', url: v.url, label: v.label, sound: v.hasSound && backdrop.sound })
    }
    onScene(key)
  }
  const pickVideo = (v: (typeof LOCAL_VIDEOS)[number]) => {
    const sound = v.hasSound && (backdrop.kind !== 'file' || backdrop.sound)
    onBackdrop({ kind: 'file', url: v.url, label: v.label, sound })
    if (scene !== 'none' && v.scene !== scene) onScene(v.scene)
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="rs-label">Nature sound</div>
        <div className="flex flex-wrap gap-2">
          {PICK_SCENES.filter((s) => s.key !== 'none' || (backdrop.kind === 'file' && backdrop.sound)).map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => pickScene(s.key)}
              className={`rounded-full border px-4 py-2 text-sm font-bold transition ${
                scene === s.key ? 'border-transparent bg-[var(--strong-bg)] text-white' : 'border-line bg-surface hover:border-[var(--line-2)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {fileSound && (
          <p className="mt-1 text-xs text-muted">
            The video plays its own sound on the client screen. Pick “Video sound only”, or add a nature layer on top.
          </p>
        )}
      </div>

      <div>
        <div className="rs-label">What the client sees</div>
        <div className="space-y-2">
          <Option on={backdrop.kind === 'youtube'} onClick={() => onBackdrop({ kind: 'youtube', ...DEFAULT_YOUTUBE })} title="Looping video (YouTube)" sub="Plays muted. Needs internet.">
            {backdrop.kind === 'youtube' && (
              <div className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
                <input
                  className="rs-field"
                  value={link}
                  placeholder="Paste a YouTube link"
                  onChange={(e) => {
                    setLink(e.target.value)
                    setLinkError(null)
                  }}
                  onBlur={() => {
                    if (!link.trim()) return
                    const id = parseYouTubeId(link)
                    if (!id) setLinkError('That doesn’t look like a YouTube link.')
                    else if (id !== backdrop.id) onBackdrop({ kind: 'youtube', id, label: 'YouTube video' })
                  }}
                />
              </div>
            )}
            {linkError && <p className="mt-1 text-xs text-danger">{linkError}</p>}
          </Option>
          {LOCAL_VIDEOS.map((v) => (
            <Option
              key={v.url}
              on={backdrop.kind === 'file' && backdrop.url === v.url}
              onClick={() => pickVideo(v)}
              title={v.label}
              sub={v.hasSound ? 'Video with its own nature sound. Works offline.' : 'Video file. Works offline.'}
            >
              {backdrop.kind === 'file' && backdrop.url === v.url && v.hasSound && (
                <label className="mt-2 flex items-center gap-2 text-sm" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={backdrop.sound} onChange={(e) => onBackdrop({ ...backdrop, sound: e.target.checked })} />
                  Use the video’s own sound
                </label>
              )}
            </Option>
          ))}
          <Option on={backdrop.kind === 'scene'} onClick={() => onBackdrop({ kind: 'scene' })} title="Animated scene" sub="Drawn to match the nature sound. Works offline." />
        </div>
      </div>
    </div>
  )
}

function Option({
  on,
  onClick,
  title,
  sub,
  children,
}: {
  on: boolean
  onClick: () => void
  title: string
  sub: string
  children?: React.ReactNode
}) {
  return (
    <div
      role="radio"
      aria-checked={on}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
      className={`cursor-pointer rounded-[22px] border px-4 py-3 transition ${on ? 'border-transparent bg-[var(--strong-bg)] text-white' : 'border-line bg-surface hover:border-[var(--line-2)]'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${on ? 'border-lime bg-lime shadow-[inset_0_0_0_3px_#0b0b0b]' : 'border-faint'}`} />
        <div>
          <div className="text-sm font-semibold">{title}</div>
          <div className={`text-xs ${on ? 'text-white/70' : 'text-muted'}`}>{sub}</div>
        </div>
      </div>
      {children}
    </div>
  )
}

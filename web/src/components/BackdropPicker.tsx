import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SOUND_SCENES, DEFAULT_SCENE } from '../audio/ambient'
import { DEFAULT_YOUTUBE, parseYouTubeId, sceneForVideo, videoForScene, type Backdrop } from '../lib/backdrop'

/** One choice sets both the picture and the matching nature sound. Each scene is a
    video with its own sound layer; scenes with no video use the drawn animation. The
    video's own sound is the default; the nature mix instead, and a YouTube link,
    are under Advanced (open). */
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
  const [advanced, setAdvanced] = useState(true)
  const [link, setLink] = useState(backdrop.kind === 'youtube' ? `https://www.youtube.com/watch?v=${backdrop.id}` : '')
  const [linkError, setLinkError] = useState<string | null>(null)

  // Pick a scene: its video (or the drawn animation when it has none) and its sound.
  const pick = (sceneKey: string) => {
    const v = videoForScene(sceneKey)
    if (v) {
      // The video's own sound by default; the nature mix stays silent under it.
      onBackdrop({ kind: 'file', url: v.url, label: v.label, sound: v.hasSound })
      onScene(v.hasSound ? 'none' : sceneKey)
    } else {
      onBackdrop({ kind: 'scene' })
      onScene(sceneKey)
    }
  }

  const onThisVideo = (sceneKey: string) => {
    const v = videoForScene(sceneKey)
    return !!v && backdrop.kind === 'file' && backdrop.url === v.url
  }
  const onThisAnim = (sceneKey: string) => !videoForScene(sceneKey) && backdrop.kind === 'scene' && scene === sceneKey
  const isOn = (sceneKey: string) => onThisVideo(sceneKey) || onThisAnim(sceneKey)

  return (
    <div className="space-y-4">
      <div>
        <div className="rs-label">Scene</div>
        <p className="mb-3 text-xs text-muted">What the client sees and hears. Each one works offline.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {SOUND_SCENES.map((s) => {
            const v = videoForScene(s.key)
            return (
              <Option
                key={s.key}
                on={isOn(s.key)}
                onClick={() => pick(s.key)}
                title={s.label}
                sub={v ? 'Video with its own sound' : 'Drawn animation with nature sound'}
              />
            )
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setAdvanced((a) => !a)}
        className="flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${advanced ? 'rotate-180' : ''}`} /> Other options
      </button>

      {advanced && (
        <div className="space-y-3 border-t border-line pt-3">
          {backdrop.kind === 'file' && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={backdrop.sound}
                onChange={(e) => {
                  const useVideo = e.target.checked
                  onBackdrop({ ...backdrop, sound: useVideo })
                  onScene(useVideo ? 'none' : scene !== 'none' ? scene : (sceneForVideo(backdrop.url) ?? DEFAULT_SCENE))
                }}
              />
              Use the video’s own sound instead of the nature mix
            </label>
          )}

          <Option
            on={backdrop.kind === 'youtube'}
            onClick={() => {
              onBackdrop({ kind: 'youtube', ...DEFAULT_YOUTUBE })
              if (scene === 'none') onScene(DEFAULT_SCENE)
            }}
            title="Looping video (YouTube)"
            sub="Plays muted, with the nature sound on top. Needs internet."
          >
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
        </div>
      )}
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

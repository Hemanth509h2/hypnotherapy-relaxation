import { Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSessionVisible } from '../lib/keepAlive'

/** While held (or while Space is held), the nature sound dips so the therapist's
    voice is clear, including on Zoom or Meet where the two can't be mixed automatically. */
export function HoldToDip({ onChange, className = '' }: { onChange: (held: boolean) => void; className?: string }) {
  const [held, setHeld] = useState(false)
  const visible = useSessionVisible()
  const cb = useRef(onChange)
  cb.current = onChange

  const set = (v: boolean) => {
    setHeld((was) => {
      if (was !== v) cb.current(v)
      return v
    })
  }

  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
    }
    if (!visible) return
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !typing(e)) {
        e.preventDefault()
        set(true)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !typing(e)) set(false)
    }
    const blur = () => set(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [visible])

  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex select-none touch-none items-center justify-center gap-2 rounded-[22px] border-2 px-4 py-3 font-bold transition ${
        held ? 'border-[var(--strong-bg)] bg-[var(--strong-bg)] text-lime' : 'border-[var(--line-2)] bg-surface text-ink hover:border-ink'
      } ${className}`}
    >
      <Mic className="h-5 w-5" />
      {held ? 'Sound dipped: speaking' : 'Hold to speak (or hold Space)'}
    </button>
  )
}

/* The language the steps are read aloud in. Every language can be chosen. One this
   device has no voice for is marked, and here the line is read in English instead
   (an English voice reading Tamil script says nothing sensible); the client's own
   device still uses the chosen language if it has the voice. */
import { useEffect, useState } from 'react'
import { canSpeak, VOICE_LANGUAGES, type VoiceLanguage } from '../lib/voice/staadVoice'
import { useZonos3 } from '../lib/voice/zonos3'

type LangOption = (typeof VOICE_LANGUAGES)[number]

/** Re-renders when the browser finishes listing (or changes) its voices. */
export function useVoicesReady() {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const on = () => bump((n) => n + 1)
    window.speechSynthesis.addEventListener?.('voiceschanged', on)
    const t = setTimeout(on, 600) // some browsers never fire voiceschanged
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', on)
      clearTimeout(t)
    }
  }, [])
}

export function VoiceLanguageSelect({
  id,
  value,
  onChange,
  options = VOICE_LANGUAGES,
  className = 'rs-field',
  showNote = true,
}: {
  id?: string
  value: VoiceLanguage
  onChange: (l: VoiceLanguage) => void
  options?: LangOption[]
  className?: string
  showNote?: boolean
}) {
  useVoicesReady()
  useZonos3() // re-render when the AI voices come on or go off
  const missing = options.filter((l) => !canSpeak(l.code))
  const current = options.find((l) => l.code === value)
  return (
    <>
      <select id={id} aria-label="Language the steps are read in" className={className} value={value} onChange={(e) => onChange(e.target.value as VoiceLanguage)}>
        {options.map((l) => {
          const ok = canSpeak(l.code)
          return (
            <option key={l.code} value={l.code}>
              {l.label}
              {l.label !== l.english ? ` (${l.english})` : ''}
              {ok ? '' : ' · no voice on this device'}
            </option>
          )
        })}
      </select>
      {showNote && current && !canSpeak(current.code) && (
        <p className="mt-1.5 text-xs font-semibold text-danger">
          This computer has no {current.english} voice, so it reads in English here. The client’s device uses {current.english} if it has the voice.
        </p>
      )}
      {showNote && missing.length > 0 && (
        <p className="mt-1.5 text-xs text-muted">
          No voice yet on this device for {missing.map((l) => l.english).join(', ')}. Turn on the AI voices to speak them all.
        </p>
      )}
    </>
  )
}

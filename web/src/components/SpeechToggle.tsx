/* The Speech switch on a live console. Off by default: nothing is read aloud
   (on the console or the client's screen) until the therapist turns it on. */
import { Headphones, Volume2, VolumeX } from 'lucide-react'
import { Button } from './ui'

export function SpeechToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Button
      size="sm"
      variant={on ? 'primary' : 'quiet'}
      onClick={() => onChange(!on)}
      aria-pressed={on}
      title={on ? 'Speech is on: steps and prompts are read aloud. Click to turn it off.' : 'Speech is off: nothing is read aloud. Click to turn it on.'}
    >
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />} Speech {on ? 'on' : 'off'}
    </Button>
  )
}

/** Marks a try run on a live console. */
export function TrialBadge() {
  return (
    <span className="rounded-full bg-[var(--strong-bg)] px-3 py-1 text-xs font-bold text-lime" title="A try run: nothing is saved">
      Try run · nothing is saved
    </span>
  )
}

/** Try: hear the current step read aloud once, on this computer only. */
export function TryButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <Button
      size="lg"
      variant="secondary"
      className={className}
      onClick={onClick}
      title="Hear this step read aloud once, on this computer only. The client does not hear it, and Speech stays as it is."
    >
      <Headphones className="h-4 w-4" /> Try
    </Button>
  )
}

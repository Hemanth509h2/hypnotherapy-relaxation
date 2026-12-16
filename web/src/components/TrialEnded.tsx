/* After a try run: nothing was saved, so there are no notes to write. */
import { Check, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from './ui'

export function TrialEnded({ title, onAgain, backTo, backLabel }: { title: string; onAgain: () => void; backTo: string; backLabel: string }) {
  return (
    <div className="mx-auto max-w-xl">
      <div className="rs-card space-y-5 p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lime text-[#0b0b0b]">
          <Check className="h-6 w-6" />
        </span>
        <div>
          <h1 className="font-display text-[32px] leading-tight">Try run finished</h1>
          <p className="mt-2 text-sm text-muted">{title}: nothing was saved, and no session was added to any client’s history.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="secondary" onClick={onAgain}>
            <RotateCcw className="h-4 w-4" /> Back to set-up
          </Button>
          <Link to={backTo}>
            <Button>{backLabel}</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}

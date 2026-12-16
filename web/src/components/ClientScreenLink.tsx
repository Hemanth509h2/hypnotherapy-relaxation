import { Check, Copy, MonitorUp, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { usePublicBase } from '../lib/auth'
import { getScreenRoom, newScreenRoom, openScreenWindow, screenLink } from '../lib/screenChannel'
import { Button } from './ui'

/** The client-screen link: open it here, or send it to the client's own device. */
export function ClientScreenLink({ compact = false }: { compact?: boolean }) {
  const base = usePublicBase()
  const [room, setRoom] = useState(getScreenRoom)
  const [copied, setCopied] = useState(false)
  const link = screenLink(base, room.code)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this link', link)
    }
  }

  if (compact)
    return (
      <Button size="sm" variant="secondary" onClick={copy} title={link}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Client link'}
      </Button>
    )

  return (
    <div className="space-y-2">
      <div className="rs-label">Client screen link</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-full border border-line bg-sand px-4 py-2 text-sm" title={link}>
          {link}
        </code>
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="text-xs text-muted">
        Code <b className="tracking-widest text-ink">{room.code}</b>: the client can also type it at {base.replace(/^https?:\/\//, '')}/screen.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => openScreenWindow()}>
          <MonitorUp className="h-4 w-4" /> Open on this computer
        </Button>
        <Button
          size="sm"
          variant="quiet"
          title="Make a new link. The old link stops working."
          onClick={() => {
            if (window.confirm('Make a new link? The old link will stop working.')) setRoom(newScreenRoom())
          }}
        >
          <RefreshCw className="h-4 w-4" /> New link
        </Button>
      </div>
    </div>
  )
}

/** Whether a client screen is open, with a button to open one here when none is. */
export function ScreenStatus({ open }: { open: boolean }) {
  if (open)
    return (
      <span className="flex items-center gap-1.5 text-sm text-ok">
        <span className="h-2 w-2 rounded-full bg-ok" /> Client screen open
      </span>
    )
  return (
    <Button size="sm" variant="secondary" onClick={() => openScreenWindow()} title="No client screen is open yet">
      <span className="h-2 w-2 rounded-full bg-faint" /> <MonitorUp className="h-4 w-4" /> Open client screen
    </Button>
  )
}

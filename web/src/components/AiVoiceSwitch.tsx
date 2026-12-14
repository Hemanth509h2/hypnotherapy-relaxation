/* The AI voices for the Indian languages (ZONOS3, made on this device). Off until
   turned on here; turning on downloads the model once (about 1 GB), after which it
   loads from the browser's storage. English keeps the Indian English browser voice. */
import { Sparkles } from 'lucide-react'
import { hasWebGpu, setZonos3Enabled, useZonos3 } from '../lib/voice/zonos3'
import { Button } from './ui'

const mb = (n: number) => Math.round(n / 2 ** 20)

export function AiVoiceSwitch({ compact = false }: { compact?: boolean }) {
  const z = useZonos3()
  const supported = hasWebGpu()
  const pct = z.progress && z.progress.total ? Math.min(100, Math.round((z.progress.loaded / z.progress.total) * 100)) : 0
  const on = z.enabled && z.status === 'ready'

  let state: React.ReactNode
  if (!supported || z.status === 'unsupported')
    state = <span className="text-danger">This browser can’t run them. They need a recent Chrome or Edge on a computer with WebGPU.</span>
  else if (z.enabled && (z.status === 'loading' || z.status === 'idle'))
    state = (
      <span className="block">
        <span className="font-semibold">Getting the voices ready… {z.progress?.total ? `${mb(z.progress.loaded)} of ${mb(z.progress.total)} MB` : ''}</span>
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sand">
          <span className="block h-full rounded-full bg-lime transition-all" style={{ width: `${pct}%` }} />
        </span>
        <span className="mt-1 block text-xs text-muted">The first time takes a while (about 1 GB). After that they load from this browser in seconds.</span>
      </span>
    )
  else if (z.enabled && z.status === 'error') state = <span className="text-danger">The voices could not start: {z.error}</span>
  else if (on) state = <span className="font-semibold text-ok">On. Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali and Gujarati are spoken in a natural voice.</span>
  else
    state = compact ? (
      <span className="text-muted">Natural voices for the Indian languages.</span>
    ) : (
      <span className="text-muted">
        Natural voices for Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali and Gujarati, made on this computer (nothing is sent anywhere). English stays
        in the Indian English voice. The first time downloads about 1 GB.
      </span>
    )

  return (
    <div className={`flex items-start gap-3 rounded-2xl border border-line ${compact ? 'p-3 text-xs' : 'p-4 text-sm'}`}>
      <Sparkles className="mt-0.5 h-4 w-4 flex-none text-muted" />
      <div className="min-w-0 flex-1">
        <div className="font-bold">AI voices for Indian languages</div>
        <div className="mt-0.5">{state}</div>
      </div>
      {supported && z.status !== 'unsupported' && (
        <Button
          size="sm"
          variant={z.enabled ? 'quiet' : 'secondary'}
          className="flex-none"
          onClick={() => setZonos3Enabled(!z.enabled || z.status === 'error')}
        >
          {z.enabled && z.status !== 'error' ? 'Turn off' : z.status === 'error' ? 'Try again' : 'Turn on'}
        </Button>
      )}
    </div>
  )
}

import { ChevronDown, Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet'

/* STAAD's pill buttons: black primary, white-on-hairline secondary. */
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[var(--strong-bg)] text-[var(--strong-fg)] shadow-[var(--shadow-lift)] hover:-translate-y-0.5 disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0',
  secondary:
    'bg-surface text-ink border border-line shadow-[var(--shadow-sm)] hover:border-[var(--line-2)] hover:-translate-y-0.5 disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0',
  ghost: 'text-ink hover:bg-line disabled:opacity-40',
  danger: 'bg-danger text-white shadow-[var(--shadow-lift)] hover:-translate-y-0.5 disabled:opacity-50',
  quiet: 'bg-sand text-ink border border-line hover:bg-lime hover:border-transparent disabled:opacity-50',
}

export function Button({
  variant = 'primary',
  size = 'md',
  busy,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; busy?: boolean }) {
  const sz = size === 'sm' ? 'h-9 px-4 text-[12.5px]' : size === 'lg' ? 'h-13 px-7 text-[15px]' : 'h-11 px-5 text-[13.5px]'
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition ${sz} ${VARIANTS[variant]} ${className}`}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-muted justify-center">
      <Loader2 className="h-5 w-5 animate-spin" /> {label}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return <div className="rounded-[22px] bg-danger-soft px-5 py-3 text-sm font-semibold text-danger">{children}</div>
}

/** STAAD's page head: eyebrow, light Sora title, lead line, actions on the right. */
export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="phead mb-7">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="phead__title">{title}</h1>
        {sub && <p className="phead__lead">{sub}</p>}
      </div>
      {actions && <div className="phead__acts">{actions}</div>}
    </div>
  )
}

export function Pill({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ background: color ? `color-mix(in srgb, ${color} 16%, white)` : 'var(--surface)', color: color ?? 'var(--muted)' }}
    >
      {children}
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-[28px] border border-dashed border-[var(--line-2)] px-5 py-9 text-center text-sm font-semibold text-muted">{children}</div>
}

export function Modal({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-10" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`rs-card w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-[32px] p-7 shadow-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-2xl leading-none text-muted hover:bg-lime hover:text-ink" aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** A section title with an optional line of help and actions on the right. */
export function SectionHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="rs-h2">{title}</h2>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** A card that folds away: closed by default, one click to open. What it holds
    stays mounted while closed, so its state (a running teleprompter, say) lives on. */
export function Fold({ title, aside, open = false, children }: { title: ReactNode; aside?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rs-card group">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-4 w-4 flex-none text-muted transition-transform group-open:rotate-180" />
        <span className="mr-auto">{title}</span>
        {aside && <span className="text-right text-xs font-semibold text-muted">{aside}</span>}
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  )
}

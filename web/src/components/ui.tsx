import { Loader2, X } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet'

/* Pill buttons: deep pine primary, linen-white secondary, sunken quiet. */
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[var(--strong-bg)] text-[var(--strong-fg)] shadow-[var(--shadow-lift)] hover:bg-brand-2 hover:-translate-y-0.5 disabled:opacity-45 disabled:shadow-none disabled:hover:translate-y-0',
  secondary:
    'bg-surface text-ink border border-[var(--line-2)] hover:border-ink hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0',
  ghost: 'text-ink hover:bg-sand disabled:opacity-40',
  danger: 'bg-danger text-white shadow-[var(--shadow-lift)] hover:-translate-y-0.5 disabled:opacity-50',
  quiet: 'bg-sand text-ink hover:bg-sage disabled:opacity-50',
}

export function Button({
  variant = 'primary',
  size = 'md',
  busy,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; busy?: boolean }) {
  const sz = size === 'sm' ? 'h-9 px-4 text-[12.5px]' : size === 'lg' ? 'h-14 px-8 text-[15px]' : 'h-11 px-5 text-[13.5px]'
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
    <div className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-muted">
      <Loader2 className="h-5 w-5 animate-spin" /> {label}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return <div className="rounded-2xl border border-danger/20 bg-danger-soft px-5 py-3 text-sm font-semibold text-danger">{children}</div>
}

/** The page head: a dotted kicker, a soft serif title, a lead line, actions on the right. */
export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-9 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <div className="rs-eyebrow mb-3">{eyebrow}</div>}
        <h1 className="font-display text-[34px] leading-[1.08] tracking-[-0.02em] sm:text-[44px]">{title}</h1>
        {sub && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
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

export function Pill({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold"
      style={{ background: color ? `color-mix(in srgb, ${color} 13%, var(--surface-2))` : 'var(--surface)', color: color ?? 'var(--muted)' }}
    >
      {color && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[22px] border border-dashed border-[var(--line-2)] bg-[color-mix(in_srgb,var(--surface)_45%,transparent)] px-6 py-10 text-center text-sm font-semibold leading-relaxed text-muted">
      {children}
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#13201c]/45 p-4 backdrop-blur-[3px] sm:p-10" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-[26px] border border-line bg-surface p-7 shadow-[0_40px_80px_-30px_rgba(19,32,28,0.55)]`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-[26px] leading-tight">{title}</h2>
          <button onClick={onClose} className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-sand text-muted transition hover:bg-sage hover:text-ink" aria-label="Close">
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

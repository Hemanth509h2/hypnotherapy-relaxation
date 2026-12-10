export function mmss(totalS: number) {
  const s = Math.max(0, Math.round(totalS))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function minutes(totalS: number) {
  const m = Math.round(totalS / 60)
  return m < 1 ? '<1 min' : `${m} min`
}

export function dateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export function date(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function bytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function firstName(c: { name: string; preferred_name?: string }) {
  return c.preferred_name?.trim() || c.name.trim().split(/\s+/)[0]
}

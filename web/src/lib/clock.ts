/* Devices' clocks can be seconds apart. Each device measures its offset from the
   server's clock (several quick requests, keeping the fastest round trip), so a
   moment chosen on the console means the same moment on every client screen. */

let offset = 0 // server time minus this device's time, in ms
let first: Promise<void> | null = null

async function sample() {
  const t0 = performance.now()
  const local0 = Date.now()
  const r = await fetch('/api/time', { cache: 'no-store' })
  const { now } = (await r.json()) as { now: number }
  const rtt = performance.now() - t0
  return { rtt, off: now - (local0 + rtt / 2) }
}

async function measure() {
  const got: { rtt: number; off: number }[] = []
  for (let i = 0; i < 6; i++) {
    try {
      got.push(await sample())
    } catch {
      /* offline: keep the last offset */
    }
  }
  if (got.length) offset = got.sort((a, b) => a.rtt - b.rtt)[0].off
}

/** Measures once (and again every 10 minutes). Resolves when the first measurement is done. */
export function syncClock(): Promise<void> {
  if (!first) {
    first = measure()
    setInterval(() => void measure(), 10 * 60_000)
  }
  return first
}

export const toServerTime = (localMs: number) => localMs + offset
export const toLocalTime = (serverMs: number) => serverMs - offset

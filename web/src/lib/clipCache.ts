/* Short step clips, fetched ahead of time so a step's video starts the moment
   the step does, instead of downloading then. Each clip is held in memory as a
   blob (a few MB); only the most recent few are kept.

   A clip must never be fetched here while a <video> streams the same address:
   the browser makes the two requests take turns, so the video would show nothing
   until the whole fetch is done. clipSrc() therefore drops an unfinished fetch. */

const MAX = 6
const ready = new Map<string, string>() // clip url -> blob url
let queue: string[] = []
let current: { url: string; abort: AbortController } | null = null

/** Fetch these clips in the background, one at a time (an mp4 each; HLS streams are skipped).
    Replaces what was still waiting from an earlier call. */
export function preloadClips(urls: (string | null | undefined)[]) {
  queue = [...new Set(urls)].filter((u): u is string => !!u && u.endsWith('.mp4') && !ready.has(u) && u !== current?.url)
  void next()
}

async function next() {
  if (current) return
  const url = queue.shift()
  if (!url) return
  const mine = { url, abort: new AbortController() }
  current = mine
  try {
    // Low priority: the clip on screen comes first.
    const r = await fetch(url, { signal: mine.abort.signal, priority: 'low' })
    if (r.ok && r.headers.get('content-type')?.startsWith('video/')) {
      const blob = await r.blob()
      if (!mine.abort.signal.aborted) ready.set(url, URL.createObjectURL(blob))
      // Drop the oldest beyond the limit (a clip on screen is never among them:
      // it was preloaded more recently than the ones before it).
      while (ready.size > MAX) {
        const [old, blobUrl] = ready.entries().next().value as [string, string]
        ready.delete(old)
        URL.revokeObjectURL(blobUrl)
      }
    }
  } catch {
    // Dropped, or offline: the video streams it instead.
  }
  if (current === mine) current = null
  void next()
}

/** The address to play a clip from: in memory if it was preloaded, otherwise streamed.
    Call it once when the video is attached, not on every render. `tag` keeps two windows
    of one browser (the console and the client screen) from waiting for each other. */
export function clipSrc(url: string, tag?: string) {
  const blob = ready.get(url)
  if (blob) return blob
  queue = queue.filter((u) => u !== url)
  if (current?.url === url) {
    current.abort.abort()
    current = null
    void next()
  }
  return tag && url.endsWith('.mp4') ? `${url}?${tag}` : url
}

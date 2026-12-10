/* Short step clips, fetched ahead of time so a step's video starts the moment
   the step does, instead of downloading then. Each clip is held in memory as a
   blob (a few MB); only the most recent few are kept. */

const MAX = 6
const ready = new Map<string, string>() // clip url -> blob url
const loading = new Set<string>()

/** Fetch these clips in the background (an mp4 each; HLS streams are skipped). */
export function preloadClips(urls: (string | null | undefined)[]) {
  for (const url of urls) {
    if (!url || !url.endsWith('.mp4') || ready.has(url) || loading.has(url)) continue
    loading.add(url)
    fetch(url)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (!b) return
        ready.set(url, URL.createObjectURL(b))
        // Drop the oldest beyond the limit (a clip on screen is never among them:
        // it was preloaded more recently than the ones before it).
        while (ready.size > MAX) {
          const [old, blobUrl] = ready.entries().next().value as [string, string]
          ready.delete(old)
          URL.revokeObjectURL(blobUrl)
        }
      })
      .catch(() => {})
      .finally(() => loading.delete(url))
  }
}

/** The address to play a clip from: in memory if it was preloaded. */
export function clipSrc(url: string) {
  return ready.get(url) ?? url
}

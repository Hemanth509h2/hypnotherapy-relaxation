export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

type Query = Record<string, string | number | null | undefined>

function withQuery(path: string, query?: Query) {
  if (!query) return path
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `${path}?${s}` : path
}

export async function api<T = any>(
  path: string,
  opts: { method?: string; body?: unknown; blob?: Blob; query?: Query } = {},
): Promise<T> {
  const init: RequestInit = { method: opts.method ?? (opts.body || opts.blob ? 'POST' : 'GET'), credentials: 'same-origin' }
  if (opts.blob) {
    init.body = opts.blob
    init.headers = { 'Content-Type': opts.blob.type || 'audio/webm' }
  } else if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body)
    init.headers = { 'Content-Type': 'application/json' }
  }
  let res: Response
  try {
    res = await fetch(withQuery(`/api${path}`, opts.query), init)
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`)
  }
  return data as T
}

/** Fetches audio bytes for decoding in the browser. */
export async function fetchAudio(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw new ApiError(res.status, 'Could not load a recording.')
  return res.arrayBuffer()
}

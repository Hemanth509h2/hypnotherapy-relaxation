import type { Context } from 'hono'
import { HttpError, bad } from './http'
import type { AppEnv, Env } from './types'

/* Audio lives in Workers KV, in 2 MiB pieces ("<key>/0", "<key>/1", ...). A range
   request reads only the pieces it needs and whole pieces are piped through
   without being copied, so even a long home track stays within the Workers Free
   plan's CPU limit. */

/** Largest upload: about 50 minutes of 64 kbps MP3. */
export const MAX_AUDIO = 25 * 1024 * 1024
const PIECE = 2 * 1024 * 1024

export const recKey = (id: string) => `rec/${id}`
export const trackKey = (id: string) => `track/${id}`
const pieceKey = (key: string, i: number) => `${key}/${i}`
const pieceCount = (size: number) => Math.max(1, Math.ceil(size / PIECE))

/** Reads an uploaded audio body and its type. */
export async function readAudio(c: Context<AppEnv>, minBytes: number) {
  const mime = (c.req.header('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!/^audio\/[a-z0-9.+-]+$/.test(mime)) throw bad('Unsupported audio type.')
  if (Number(c.req.header('content-length') || 0) > MAX_AUDIO) throw new HttpError(413, 'That file is too large.')
  const data = await c.req.arrayBuffer()
  if (data.byteLength > MAX_AUDIO) throw new HttpError(413, 'That file is too large.')
  if (data.byteLength < minBytes) throw bad('The recording is empty.')
  return { data, mime }
}

export async function putAudio(env: Env, key: string, data: ArrayBuffer) {
  const n = pieceCount(data.byteLength)
  await Promise.all(Array.from({ length: n }, (_, i) => env.AUDIO.put(pieceKey(key, i), data.slice(i * PIECE, (i + 1) * PIECE))))
}

/** Removes audio after the response is sent. */
export function dropAudio(c: Context<AppEnv>, items: { key: string; size: number }[]) {
  const keys = items.flatMap(({ key, size }) => Array.from({ length: pieceCount(size) }, (_, i) => pieceKey(key, i)))
  if (keys.length) c.executionCtx.waitUntil(Promise.all(keys.map((k) => c.env.AUDIO.delete(k))))
}

/** Sends audio with Range support (iPhones need it to play <audio>). */
export function sendAudio(c: Context<AppEnv>, key: string, mime: string, size: number, filename?: string) {
  const headers = new Headers({
    'Content-Type': mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
  })
  if (filename) headers.set('Content-Disposition', `inline; filename="${filename.replace(/[^\w.\- ]/g, '')}"`)

  let start = 0
  let end = size - 1
  let status = 200
  const m = /^bytes=(\d*)-(\d*)$/.exec(c.req.header('range') || '')
  if (m && size > 0) {
    start = m[1] === '' ? size - Number(m[2]) : Number(m[1])
    end = m[1] === '' || m[2] === '' ? size - 1 : Number(m[2])
    if (start < 0) start = 0
    end = Math.min(end, size - 1)
    if (start > end || start >= size) {
      headers.set('Content-Range', `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }
    status = 206
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  }

  const length = end - start + 1
  const { readable, writable } = new FixedLengthStream(length)
  const pump = async () => {
    for (let i = Math.floor(start / PIECE); i <= Math.floor(end / PIECE); i++) {
      const from = Math.max(start - i * PIECE, 0)
      const to = Math.min(end - i * PIECE, PIECE - 1) // inclusive, within this piece
      const whole = from === 0 && to === PIECE - 1
      if (whole) {
        const s = await c.env.AUDIO.get(pieceKey(key, i), 'stream')
        if (!s) throw new Error(`missing audio piece ${key}/${i}`)
        await s.pipeTo(writable, { preventClose: true })
      } else {
        const b = await c.env.AUDIO.get(pieceKey(key, i), 'arrayBuffer')
        if (!b) throw new Error(`missing audio piece ${key}/${i}`)
        const w = writable.getWriter()
        await w.write(new Uint8Array(b.slice(from, Math.min(to + 1, b.byteLength))))
        w.releaseLock()
      }
    }
    await writable.close()
  }
  c.executionCtx.waitUntil(
    pump().catch((e) => {
      console.error(e)
      return writable.abort(e).catch(() => {})
    }),
  )
  return new Response(readable, { status, headers })
}

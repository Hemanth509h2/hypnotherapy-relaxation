import type { Context } from 'hono'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const bad = (msg: string) => new HttpError(400, msg)
export const notFound = (what = 'Not found') => new HttpError(404, what)

/** The JSON body, or {} when there is none. */
export async function body(c: Context): Promise<Record<string, any>> {
  try {
    const b = await c.req.json()
    return b && typeof b === 'object' ? b : {}
  } catch {
    return {}
  }
}

export function str(v: unknown, field: string, { max = 2000, min = 0 } = {}): string {
  if (typeof v !== 'string') throw bad(`${field} is required.`)
  const s = v.trim()
  if (s.length < min) throw bad(`${field} is required.`)
  if (s.length > max) throw bad(`${field} is too long.`)
  return s
}

export function optStr(v: unknown, field: string, max = 2000): string | undefined {
  if (v === undefined || v === null) return undefined
  return str(v, field, { max })
}

export function lang(v: unknown): 'en' | 'hi' {
  if (v === 'en' || v === 'hi') return v
  throw bad('language must be en or hi.')
}

export function rating(v: unknown, field: string): number | null {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 10) throw bad(`${field} must be a whole number from 0 to 10.`)
  return n
}

export function uuidOrNull(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw bad('Invalid id.')
  return v
}

/** Path ids: anything that is not a uuid simply does not exist. */
export function idParam(v: string | undefined): string {
  if (!v || !/^[0-9a-f-]{36}$/i.test(v)) throw notFound()
  return v
}

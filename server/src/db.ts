import { neon, neonConfig } from '@neondatabase/serverless'

type Row = Record<string, any>

export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>
  one<T = Row>(text: string, params?: unknown[]): Promise<T | undefined>
}

/** Neon over HTTP: no connection to keep open, which suits Workers. `httpEndpoint`
    is for a plain Postgres (Docker): queries then go through a Neon-compatible HTTP
    proxy at that address instead of Neon's own. */
export function makeDb(url: string, httpEndpoint?: string): Db {
  if (httpEndpoint) neonConfig.fetchEndpoint = httpEndpoint
  const sql = neon(url)
  return {
    query: async (text, params = []) => (await sql.query(text, params)) as any[],
    one: async (text, params = []) => ((await sql.query(text, params)) as any[])[0],
  }
}

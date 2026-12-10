import { neon } from '@neondatabase/serverless'

type Row = Record<string, any>

export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>
  one<T = Row>(text: string, params?: unknown[]): Promise<T | undefined>
}

/** Neon over HTTP: no connection to keep open, which suits Workers. */
export function makeDb(url: string): Db {
  const sql = neon(url)
  return {
    query: async (text, params = []) => (await sql.query(text, params)) as any[],
    one: async (text, params = []) => ((await sql.query(text, params)) as any[])[0],
  }
}

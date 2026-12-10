import { BLOCKS } from '../data/protocols'
import { api } from './api'
import type { Lang } from './stages'
import type { Recording } from './types'
import { useAsync } from './useAsync'

export const recKey = (blockKey: string, lang: Lang) => `${blockKey}|${lang}`

/** Standard recordings, plus the given client's personal ones, keyed by block and language. */
export function useRecordings(clientId?: string | null) {
  const res = useAsync(() => api<{ recordings: Recording[] }>('/recordings', { query: { clientId } }), [clientId])
  const map = new Map<string, Recording>()
  for (const r of res.data?.recordings ?? []) {
    const personal = BLOCKS[r.block_key]?.kind === 'personal'
    if (personal ? r.client_id === clientId && clientId : r.client_id === null) map.set(recKey(r.block_key, r.language), r)
  }
  return { ...res, map }
}

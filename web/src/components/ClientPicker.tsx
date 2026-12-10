import { api } from '../lib/api'
import { useAsync } from '../lib/useAsync'
import type { Client } from '../lib/types'

export function ClientPicker({
  value,
  onChange,
  allowNone = true,
}: {
  value: string | null
  onChange: (id: string | null, client: Client | null) => void
  allowNone?: boolean
}) {
  const { data } = useAsync(() => api<{ clients: Client[] }>('/clients'), [])
  const clients = (data?.clients ?? []).filter((c) => !c.archived || c.id === value)
  return (
    <select
      className="rs-field"
      value={value ?? ''}
      onChange={(e) => {
        const id = e.target.value || null
        onChange(id, clients.find((c) => c.id === id) ?? null)
      }}
    >
      {allowNone && <option value="">No client (practice run)</option>}
      {!allowNone && !value && <option value="">Choose a client…</option>}
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  )
}

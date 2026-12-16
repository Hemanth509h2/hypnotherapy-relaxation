import type { Stage } from './stages'
import type { Lang } from './stages'

export interface Me {
  id: string
  email: string
  name: string
  /** PUBLIC_URL from the server: where clients open their links. */
  publicUrl?: string
}

export interface Client {
  id: string
  name: string
  preferred_name: string
  language: Lang
  safe_place: string
  notes: string
  archived: boolean
  created_at: string
  last_session_at?: string | null
  session_count?: number
}

export interface Recording {
  id: string
  client_id: string | null
  block_key: string
  language: Lang
  mime: string
  duration_s: number
  size_bytes: number
  created_at: string
}

export interface PlanBlock {
  key: string
  pauseAfterS: number
  /** A step the therapist wrote (or a library step they reworded) for this
      journey. Its key is "custom.<id>", so its recording is its own. */
  custom?: CustomStep
  /** A clip this protocol shows for the step (e.g. safe-place nature footage),
      for library steps shared with protocols that show none. */
  video?: string
  /** This protocol's own name for the step (library steps keep their name elsewhere). */
  title?: string
}

export interface CustomStep {
  title: string
  stage: Stage
  /** The words, in the journey's language. */
  text: string
  /** Kept from the library step it was made from. */
  video?: string
  from?: string
}

export interface JourneyPlan {
  blocks: PlanBlock[]
  scene: string
  leadInS: number
}

export interface Journey {
  id: string
  client_id: string | null
  client_name: string | null
  title: string
  protocol_key: string
  language: Lang
  plan: JourneyPlan
  created_at: string
  updated_at: string
}

export interface SessionEvent {
  t: number // ms since the session started
  type: string
  [k: string]: unknown
}

export interface SessionRow {
  id: string
  client_id: string | null
  client_name: string | null
  module: 'descent' | 'journey'
  journey_id: string | null
  journey_title: string | null
  started_at: string
  ended_at: string | null
  stress_before: number | null
  stress_after: number | null
  summary: Record<string, any>
  notes: string
  events?: SessionEvent[]
}

export interface HomeTrack {
  id: string
  client_id: string
  journey_id: string | null
  title: string
  duration_s: number
  size_bytes: number
  share_token: string
  revoked: boolean
  created_at: string
  play_count: number
  plays: { started_at: string; finished_at: string | null; stress_before: number | null; stress_after: number | null }[] | null
}

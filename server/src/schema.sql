-- Applied at every start. Every statement must be safe to run again.
-- Everything lives in its own schema, "relaxation", so this app can share a
-- database with other apps without touching their tables.
create schema if not exists relaxation;

create table if not exists relaxation.therapists (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists relaxation.clients (
  id             uuid primary key default gen_random_uuid(),
  therapist_id   uuid not null references relaxation.therapists(id) on delete cascade,
  name           text not null,
  preferred_name text not null default '',
  language       text not null default 'en' check (language in ('en', 'hi')),
  safe_place     text not null default '',
  notes          text not null default '',
  archived       boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists clients_therapist_idx on relaxation.clients (therapist_id);

-- Narration the therapist records. Standard blocks (client_id null) are recorded
-- once and reused for every client; personal blocks belong to one client.
create table if not exists relaxation.recordings (
  id           uuid primary key default gen_random_uuid(),
  therapist_id uuid not null references relaxation.therapists(id) on delete cascade,
  client_id    uuid references relaxation.clients(id) on delete cascade,
  block_key    text not null,
  language     text not null check (language in ('en', 'hi')),
  mime         text not null,
  duration_s   real not null default 0,
  size_bytes   integer not null default 0,
  data         bytea,          -- unused: the audio is stored in Workers KV
  created_at   timestamptz not null default now()
);
create unique index if not exists recordings_standard_uq
  on relaxation.recordings (therapist_id, block_key, language) where client_id is null;
create unique index if not exists recordings_personal_uq
  on relaxation.recordings (therapist_id, client_id, block_key, language) where client_id is not null;

-- A planned guided journey (Module 2): a protocol's blocks, in order, for a client.
create table if not exists relaxation.journeys (
  id           uuid primary key default gen_random_uuid(),
  therapist_id uuid not null references relaxation.therapists(id) on delete cascade,
  client_id    uuid references relaxation.clients(id) on delete set null,
  title        text not null,
  protocol_key text not null,
  language     text not null default 'en' check (language in ('en', 'hi')),
  plan         jsonb not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists journeys_therapist_idx on relaxation.journeys (therapist_id);

-- One live session, from either module, with its automatic log.
create table if not exists relaxation.sessions (
  id            uuid primary key default gen_random_uuid(),
  therapist_id  uuid not null references relaxation.therapists(id) on delete cascade,
  client_id     uuid references relaxation.clients(id) on delete cascade,
  module        text not null check (module in ('descent', 'journey')),
  journey_id    uuid references relaxation.journeys(id) on delete set null,
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  stress_before smallint check (stress_before between 0 and 10),
  stress_after  smallint check (stress_after between 0 and 10),
  events        jsonb not null default '[]',
  summary       jsonb not null default '{}',
  notes         text not null default ''
);
create index if not exists sessions_therapist_idx on relaxation.sessions (therapist_id, started_at desc);
create index if not exists sessions_client_idx on relaxation.sessions (client_id, started_at desc);

-- Home practice audio: one mixed file per journey, opened by the client from a link.
create table if not exists relaxation.home_tracks (
  id           uuid primary key default gen_random_uuid(),
  therapist_id uuid not null references relaxation.therapists(id) on delete cascade,
  client_id    uuid not null references relaxation.clients(id) on delete cascade,
  journey_id   uuid references relaxation.journeys(id) on delete set null,
  title        text not null,
  mime         text not null,
  duration_s   real not null default 0,
  size_bytes   integer not null default 0,
  data         bytea,          -- unused: the audio is stored in Workers KV
  share_token  text not null unique,
  revoked      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists home_tracks_client_idx on relaxation.home_tracks (client_id);

-- Each time the client plays a home track, with their stress before and after.
create table if not exists relaxation.home_plays (
  id            uuid primary key default gen_random_uuid(),
  track_id      uuid not null references relaxation.home_tracks(id) on delete cascade,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  stress_before smallint check (stress_before between 0 and 10),
  stress_after  smallint check (stress_after between 0 and 10)
);
create index if not exists home_plays_track_idx on relaxation.home_plays (track_id, started_at desc);

-- Audio moved to Workers KV: the old bytea columns are no longer required.
alter table relaxation.recordings alter column data drop not null;
alter table relaxation.home_tracks alter column data drop not null;

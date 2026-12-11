-- The Filming Director: a person is walked through a short film shot by shot. A session holds
-- the plan (three beats of three shots, src/lib/director/types.ts); each take that was checked
-- is a row, and the ones kept have their file in the footage bucket under
-- director/<session>/<file>. Nobody signed in reads these tables directly: the server does,
-- after checking who asks (the studio's team, or the client the session belongs to).

create table public.film_sessions (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- Whose film it is. Without a client, it is the studio's own.
  client_id uuid references public.clients (id) on delete cascade,
  -- The video its clips are for, when it is tied to one: the kept takes become its footage.
  video_id uuid references public.videos (id) on delete set null,
  title text not null check (btrim(title) <> ''),
  plan jsonb not null,
  status text not null default 'filming' check (status in ('filming', 'done')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index film_sessions_agency_idx on public.film_sessions (agency_id, created_at desc);
create index film_sessions_client_idx on public.film_sessions (client_id);
create index film_sessions_video_idx on public.film_sessions (video_id);
create index film_sessions_created_by_idx on public.film_sessions (created_by);
create trigger film_sessions_set_agency before insert or update on public.film_sessions
  for each row execute function private.set_agency('clients:client_id', 'videos:video_id', 'profiles:created_by');

create table public.film_takes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  session_id uuid not null references public.film_sessions (id) on delete cascade,
  -- The shot of the plan it is a take of, and which take (1, 2, 3...).
  shot_id text not null,
  number integer not null check (number > 0),
  good boolean not null,
  -- What the check said: the badge, the note, and what it measured.
  badge text not null default '',
  note text,
  findings jsonb not null default '[]',
  seconds numeric,
  -- A small picture of the take, for the board.
  thumb text,
  -- Kept takes only: where the file is, and whether it has arrived.
  storage_path text unique,
  file_name text,
  size_bytes bigint,
  content_type text,
  uploaded boolean not null default false,
  filmed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (session_id, shot_id, number)
);
create index film_takes_agency_idx on public.film_takes (agency_id);
create index film_takes_filmed_by_idx on public.film_takes (filmed_by);
create trigger film_takes_set_agency before insert or update on public.film_takes
  for each row execute function private.set_agency('film_sessions:session_id', 'profiles:filmed_by');

revoke all on public.film_sessions, public.film_takes from anon;
alter table public.film_sessions enable row level security;
alter table public.film_takes enable row level security;
create policy "film_sessions: own agency" on public.film_sessions as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "film_takes: own agency" on public.film_takes as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

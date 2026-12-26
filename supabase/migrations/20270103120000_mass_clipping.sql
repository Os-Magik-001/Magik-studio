-- Mass clipping: long footage (a podcast, an interview, a talk, a stream) cut by the engine into
-- many short vertical videos. A project holds the footage and what was asked for; the engine
-- finds the moments and makes the clips; people keep the ones they like.

create table public.clip_projects (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- Null: the studio's own.
  client_id uuid references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  -- What was asked for: how many, how long, the look, titles, notes (src/lib/clips/settings.ts).
  settings jsonb not null default '{}',
  -- The step it is at. 'waiting' for the engine, 'working', 'done', 'failed'.
  step text not null default 'fetch' check (step in ('fetch', 'listen', 'choose', 'make', 'done')),
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'failed')),
  -- How far the step is, 0 to 100, and a word on it.
  progress smallint not null default 0 check (progress between 0 and 100),
  detail text,
  -- Moments the engine looked at, and the ones it left out: [{ about, why }].
  found integer,
  left_out jsonb not null default '[]',
  error text,
  attempts integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clip_projects_agency_idx on public.clip_projects (agency_id, created_at desc);
create index clip_projects_client_idx on public.clip_projects (client_id);
create index clip_projects_created_by_idx on public.clip_projects (created_by);
create index clip_projects_todo_idx on public.clip_projects (step, created_at) where status in ('waiting', 'working');
create trigger clip_projects_set_agency before insert or update on public.clip_projects
  for each row execute function private.set_agency('clients:client_id', 'profiles:created_by');
create trigger clip_projects_touch_updated_at before update on public.clip_projects
  for each row execute function private.touch_updated_at();

create table public.clip_sources (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  project_id uuid not null references public.clip_projects (id) on delete cascade,
  position smallint not null default 0,
  -- 'drive': a file in Google Drive; 'link': a video online the studio may use; 'storage': a file
  -- of the footage bucket.
  kind text not null check (kind in ('drive', 'link', 'storage')),
  drive_file_id text,
  url text,
  storage_path text,
  name text not null default '',
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'failed')),
  error text,
  seconds numeric,
  width integer,
  height integer,
  language text,
  -- What was said: every word with its times, and the sentences (engine/src/clips/listen.ts).
  talk jsonb,
  created_at timestamptz not null default now(),
  check ((kind = 'drive' and drive_file_id is not null) or (kind = 'link' and url is not null) or (kind = 'storage' and storage_path is not null))
);
create index clip_sources_project_idx on public.clip_sources (project_id, position);
create index clip_sources_agency_idx on public.clip_sources (agency_id);
create trigger clip_sources_set_agency before insert or update on public.clip_sources
  for each row execute function private.set_agency('clip_projects:project_id');

create table public.clips (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  project_id uuid not null references public.clip_projects (id) on delete cascade,
  source_id uuid not null references public.clip_sources (id) on delete cascade,
  -- Its place on the wall, the best first; and which version of the moment it is.
  number smallint not null,
  version smallint not null default 1,
  status text not null default 'queued' check (status in ('queued', 'making', 'ready', 'failed')),
  -- What a person made of it.
  decision text not null default 'new' check (decision in ('new', 'kept', 'skipped')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  -- Why someone would watch it, in one sentence.
  why text not null default '',
  title text check (char_length(title) <= 120),
  title_accent text,
  post text not null default '' check (char_length(post) <= 2200),
  hashtags text[] not null default '{}' check (cardinality(hashtags) <= 5),
  -- The words it keeps (engine/src/clips/moments.ts) and how it is dressed: what a person can change.
  cut jsonb not null default '{}',
  -- Words of the captions a person corrected: { "word's place": "word" }.
  fixes jsonb not null default '{}',
  seconds numeric,
  -- Things worth a look the engine noticed.
  notes text[] not null default '{}',
  -- The light copy to watch, its picture, and the full one (only once it is kept).
  preview_path text,
  poster_path text,
  file_path text,
  size_bytes bigint,
  -- Goes up with every new render, so an old copy isn't shown.
  made integer not null default 0,
  error text,
  attempts integer not null default 0,
  started_at timestamptz,
  -- Someone wants the full file: the engine sends it. Cleared when an old file is put away.
  wanted_at timestamptz,
  -- Once it is sent to production.
  video_id uuid references public.videos (id) on delete set null,
  -- Which making of it is there: one made since is sent as a new version.
  sent_made integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index clips_place_idx on public.clips (project_id, number, version);
create index clips_agency_idx on public.clips (agency_id);
create index clips_source_idx on public.clips (source_id);
create index clips_decided_by_idx on public.clips (decided_by);
create index clips_video_idx on public.clips (video_id);
create index clips_todo_idx on public.clips (created_at) where status in ('queued', 'making');
create index clips_wanted_idx on public.clips (wanted_at) where file_path is null;
create trigger clips_set_agency before insert or update on public.clips
  for each row execute function private.set_agency('clip_projects:project_id', 'clip_sources:source_id', 'videos:video_id', 'profiles:decided_by');
create trigger clips_touch_updated_at before update on public.clips
  for each row execute function private.touch_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clips', 'clips', false, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do nothing;

-- Read by the managers and by the editors who work with the client; written by the server and the
-- engine only. The files are only reached through links the server signs.
revoke all on public.clip_projects, public.clip_sources, public.clips from anon;
revoke insert, update, delete, truncate on public.clip_projects, public.clip_sources, public.clips from authenticated;
alter table public.clip_projects enable row level security;
alter table public.clip_sources enable row level security;
alter table public.clips enable row level security;
create policy "clip_projects: own agency" on public.clip_projects as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "clip_sources: own agency" on public.clip_sources as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "clips: own agency" on public.clips as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "clip_projects: read" on public.clip_projects for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and (client_id is null or private.can_access_client(client_id))
);
create policy "clip_sources: read" on public.clip_sources for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and exists (
    select 1 from public.clip_projects p where p.id = project_id and (p.client_id is null or private.can_access_client(p.client_id))
  )
);
create policy "clips: read" on public.clips for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and exists (
    select 1 from public.clip_projects p where p.id = project_id and (p.client_id is null or private.can_access_client(p.client_id))
  )
);

-- A client handed to a franchise, or taken back, takes their clips along (the rest of this function
-- is as 20270102120000_trial_reels.sql wrote it).
create or replace function public.move_client(p_client uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p_from uuid;
  first_agency uuid := (select id from public.agencies where slug = 'magik');
  people uuid[];
  vids uuid[];
  vers uuid[];
  films uuid[];
  links uuid[];
  pages uuid[];
  events uuid[];
begin
  select agency_id into p_from from public.clients where id = p_client for update;
  if not found then raise exception 'gone' using errcode = 'P0002'; end if;
  if p_from = p_to then return; end if;
  if not ((p_from = first_agency and exists (select 1 from public.franchises where agency_id = p_to and status <> 'ended'))
    or (p_to = first_agency and exists (select 1 from public.franchises where agency_id = p_from))) then
    raise exception 'A client only moves between the first agency and its franchises.' using errcode = '42501';
  end if;

  people := array(select id from public.profiles where client_id = p_client);
  vids := array(select id from public.videos where client_id = p_client for update);
  vers := array(select id from public.versions where video_id = any (vids));
  films := array(select id from public.film_sessions where client_id = p_client);
  links := array(select id from public.analytics_connections where client_id = p_client);
  pages := array(select id from public.analytics_accounts where connection_id = any (links));
  events := array(select id from public.calendar_events where owner_id = any (people));

  -- Something is being made for them, or they are paying: later.
  if exists (select 1 from public.edit_jobs where video_id = any (vids) and status in ('queued', 'running'))
    or exists (select 1 from public.agent_runs where (client_id = p_client or video_id = any (vids)) and status in ('queued', 'running'))
    or exists (select 1 from public.thumbnail_jobs where video_id = any (vids) and status in ('queued', 'running'))
    or exists (select 1 from public.reference_videos where client_id = p_client and status in ('queued', 'running'))
    or exists (select 1 from public.trial_openings where video_id = any (vids) and status in ('queued', 'running'))
    or exists (select 1 from public.trial_reels where client_id = p_client and status = 'sending')
    or exists (select 1 from public.trend_reports where client_id = p_client and status in ('queued', 'running'))
    or exists (select 1 from public.clip_projects where client_id = p_client and status in ('waiting', 'working'))
    or exists (select 1 from public.clips c join public.clip_projects p on p.id = c.project_id where p.client_id = p_client and c.status in ('queued', 'making'))
    or exists (select 1 from public.client_logos where client_id = p_client and status = 'working' and started_at > now() - interval '15 minutes')
    or exists (select 1 from public.card_charges where client_id = p_client and status = 'open' and way = 'card') then
    raise exception 'busy' using errcode = 'P0003';
  end if;

  perform set_config('private.moving', 'on', true);

  update public.clients set agency_id = p_to, seller_id = null,
    -- The same pack at the other agency, when it sells one of that name.
    pack_id = (select n.id from public.packs n join public.packs o on lower(o.name) = lower(n.name) where o.id = clients.pack_id and n.agency_id = p_to and n.active order by n.sort limit 1),
    from_agency_id = case when p_to = first_agency then null else p_from end,
    given_at = case when p_to = first_agency then null else now() end
  where id = p_client;
  update public.profiles set agency_id = p_to where id = any (people);

  -- The brand and the setup.
  update public.brand_kits set agency_id = p_to where client_id = p_client;
  update public.brand_questionnaires set agency_id = p_to where client_id = p_client;
  update public.brand_strategies set agency_id = p_to where client_id = p_client;
  update public.onboardings set agency_id = p_to, card_skipped_at = null where client_id = p_client;
  update public.client_inspirations set agency_id = p_to where client_id = p_client;
  update public.client_logos set agency_id = p_to where client_id = p_client;
  update public.logo_requests set agency_id = p_to where client_id = p_client;
  update public.reference_videos set agency_id = p_to, library_id = null where client_id = p_client;
  update public.trend_reports set agency_id = p_to where client_id = p_client;
  delete from public.client_team where client_id = p_client;
  -- A link that opens an account at the address they leave.
  update public.client_invites set revoked_at = now() where client_id = p_client and used_at is null and revoked_at is null;

  -- The videos. Whoever edits and films them works at the other agency now.
  update public.videos set agency_id = p_to, editor_id = null, videographer_id = null where id = any (vids);
  update public.scripts set agency_id = p_to where video_id = any (vids);
  update public.script_revisions set agency_id = p_to where video_id = any (vids);
  update public.shoots set agency_id = p_to where video_id = any (vids);
  update public.footage set agency_id = p_to where video_id = any (vids);
  update public.versions set agency_id = p_to where id = any (vers);
  update public.comments set agency_id = p_to where version_id = any (vers);
  update public.edit_jobs set agency_id = p_to where video_id = any (vids);
  update public.thumbnail_jobs set agency_id = p_to where video_id = any (vids);
  update public.thumbnails set agency_id = p_to where video_id = any (vids);
  update public.agent_runs set agency_id = p_to where client_id = p_client or video_id = any (vids);
  update public.film_sessions set agency_id = p_to where id = any (films);
  update public.film_takes set agency_id = p_to where session_id = any (films);

  -- The pages they connected themselves. The ones read through the agency's own sign-in can't
  -- follow: they stop being this client's.
  update public.analytics_connections set agency_id = p_to where id = any (links);
  update public.analytics_accounts set agency_id = p_to where id = any (pages);
  update public.analytics_days set agency_id = p_to where account_id = any (pages);
  -- Their kept pictures sit in the agency's own folder; the app copies the files first.
  update public.analytics_posts set agency_id = p_to,
    picture_path = regexp_replace(picture_path, '^' || p_from::text || '/', p_to::text || '/')
  where account_id = any (pages);
  update public.analytics_breakdowns set agency_id = p_to where account_id = any (pages);

  -- Their trial reels. The ones that would have gone out through the agency's own sign-in can't any
  -- more; the ones already out keep their numbers.
  delete from public.trial_plans where account_id in (select id from public.analytics_accounts where client_id = p_client and not (id = any (pages)));
  update public.trial_plans set agency_id = p_to, set_by = null where account_id = any (pages);
  delete from public.trial_reels where client_id = p_client and status in ('planned', 'failed', 'skipped') and not (account_id = any (pages) and account_id is not null);
  update public.trial_openings set agency_id = p_to where video_id = any (vids);
  update public.trial_reels set agency_id = p_to, account_id = case when account_id = any (pages) then account_id end where client_id = p_client;
  update public.analytics_accounts set client_id = null, active = false where client_id = p_client and not (id = any (pages));
  update public.lead_sources set client_id = null where client_id = p_client;

  -- The clips cut from their long footage.
  update public.clip_projects set agency_id = p_to where client_id = p_client;
  update public.clip_sources set agency_id = p_to where project_id in (select id from public.clip_projects where client_id = p_client);
  update public.clips set agency_id = p_to where project_id in (select id from public.clip_projects where client_id = p_client);

  -- Their calls with the client service; the recordings stay with the phone line that made them.
  update public.support_requests set agency_id = p_to where client_id = p_client;
  update public.support_calls set agency_id = p_to, phone_call_id = null where client_id = p_client;

  -- Their own calendar and notices.
  update public.calendar_feeds set agency_id = p_to where user_id = any (people);
  update public.calendar_google set agency_id = p_to where user_id = any (people);
  update public.calendar_google_items set agency_id = p_to where user_id = any (people);
  delete from public.calendar_attendees where (event_id = any (events)) <> (user_id = any (people));
  update public.calendar_attendees set agency_id = p_to where event_id = any (events);
  update public.calendar_events set agency_id = p_to where id = any (events);
  update public.notifications set agency_id = p_to where user_id = any (people);

  -- The agency they leave stops charging their card each month.
  update public.client_cards set monthly = false, next_on = null where client_id = p_client and monthly;

  perform set_config('private.moving', '', true);
end;
$$;

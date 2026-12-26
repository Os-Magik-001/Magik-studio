-- Trial reels: a client's approved video, shown first to people who don't follow the account.
-- Planned here, posted by the server at their hour (src/lib/trials), then their numbers are read.

-- Another start for an approved video, made by the engine: the same video from a later moment
-- ('start'), or with a strong moment shown first ('moment'). Nothing the client hasn't approved.
create table public.trial_openings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  video_id uuid not null references public.videos (id) on delete cascade,
  version_id uuid not null references public.versions (id) on delete cascade,
  kind text not null check (kind in ('start', 'moment')),
  -- In seconds of the version: where it starts; for a moment, where that moment ends.
  from_s numeric not null check (from_s >= 0),
  to_s numeric check (to_s > from_s),
  status text not null default 'queued' check (status in ('queued', 'running', 'ready', 'failed')),
  storage_path text,
  seconds numeric,
  error text,
  attempts integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'start' or to_s is not null),
  check (status <> 'ready' or storage_path is not null)
);
create index trial_openings_video_idx on public.trial_openings (video_id, created_at);
create index trial_openings_version_idx on public.trial_openings (version_id);
create index trial_openings_agency_idx on public.trial_openings (agency_id);
create index trial_openings_requested_by_idx on public.trial_openings (requested_by);
create index trial_openings_todo_idx on public.trial_openings (created_at) where status in ('queued', 'running');
create trigger trial_openings_set_agency before insert or update on public.trial_openings
  for each row execute function private.set_agency('videos:video_id', 'versions:version_id', 'profiles:requested_by');

create table public.trial_reels (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- The Instagram account it goes out on. Kept without it once the account is disconnected.
  account_id uuid references public.analytics_accounts (id) on delete set null,
  account_name text not null default '',
  client_id uuid references public.clients (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  version_id uuid references public.versions (id) on delete set null,
  -- Null: the video as it was approved.
  opening_id uuid references public.trial_openings (id) on delete set null,
  caption text not null default '' check (char_length(caption) <= 2200),
  cover_path text,
  post_at timestamptz not null,
  -- After 72 hours: Instagram shares it with everyone if it does well, or a person decides.
  graduation text not null default 'manual' check (graduation in ('auto', 'manual')),
  -- Planned by the automatic mode.
  auto boolean not null default false,
  -- 'skipped': one the automatic mode planned and a person took out; it isn't planned again.
  status text not null default 'planned' check (status in ('planned', 'sending', 'posted', 'failed', 'skipped')),
  -- One run at a time works on it.
  claimed_at timestamptz,
  -- The video as Instagram holds it, before it is published.
  container_id text,
  -- Set just before Instagram is asked to publish: from then on, Instagram is asked what happened
  -- before anything is sent again, so a reel never goes out twice.
  publishing_at timestamptz,
  media_id text,
  permalink text,
  posted_at timestamptz,
  tries integer not null default 0,
  try_after timestamptz,
  -- Why it waits or didn't go: a word the app explains (src/lib/trials/problems.ts), and what
  -- Instagram itself said.
  problem text,
  problem_note text,
  metrics jsonb not null default '{}',
  -- How it grew: [{ "h": hours since it was posted, "v": views }].
  history jsonb not null default '[]',
  numbers_at timestamptz,
  numbers_problem text,
  reminded_at timestamptz,
  -- Shared with everyone, as someone noted.
  shared_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trial_reels_agency_idx on public.trial_reels (agency_id, post_at desc);
create index trial_reels_account_idx on public.trial_reels (account_id, post_at);
create index trial_reels_client_idx on public.trial_reels (client_id);
create index trial_reels_video_idx on public.trial_reels (video_id);
create index trial_reels_version_idx on public.trial_reels (version_id);
create index trial_reels_opening_idx on public.trial_reels (opening_id);
create index trial_reels_created_by_idx on public.trial_reels (created_by);
create index trial_reels_due_idx on public.trial_reels (post_at) where status in ('planned', 'sending');
create index trial_reels_numbers_idx on public.trial_reels (posted_at) where status = 'posted';
-- Two runs of the automatic mode never plan the same hour, or the same video, twice.
create unique index trial_reels_auto_hour_idx on public.trial_reels (account_id, post_at) where auto;
create unique index trial_reels_auto_video_idx on public.trial_reels (account_id, video_id) where auto;
create trigger trial_reels_set_agency before insert or update on public.trial_reels
  for each row execute function private.set_agency('analytics_accounts:account_id', 'clients:client_id', 'videos:video_id', 'versions:version_id', 'trial_openings:opening_id', 'profiles:created_by');
create trigger trial_reels_touch_updated_at before update on public.trial_reels
  for each row execute function private.touch_updated_at();

-- The automatic mode, one per Instagram account: the days and the hour (in the account's own time
-- zone) the next approved video goes out.
create table public.trial_plans (
  account_id uuid primary key references public.analytics_accounts (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  active boolean not null default false,
  -- 0 is Sunday.
  days smallint[] not null default '{1,3,5}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(days) between 1 and 7),
  post_time time not null default '18:00',
  graduation text not null default 'manual' check (graduation in ('auto', 'manual')),
  set_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index trial_plans_agency_idx on public.trial_plans (agency_id);
create index trial_plans_set_by_idx on public.trial_plans (set_by);
create trigger trial_plans_set_agency before insert or update on public.trial_plans
  for each row execute function private.set_agency('analytics_accounts:account_id', 'profiles:set_by');
create trigger trial_plans_touch_updated_at before update on public.trial_plans
  for each row execute function private.touch_updated_at();

-- Read by the managers and by the editors who work with the client; written by the server only,
-- after it has checked who asks.
revoke all on public.trial_openings, public.trial_reels, public.trial_plans from anon;
revoke insert, update, delete, truncate on public.trial_openings, public.trial_reels, public.trial_plans from authenticated;
alter table public.trial_openings enable row level security;
alter table public.trial_reels enable row level security;
alter table public.trial_plans enable row level security;
create policy "trial_openings: own agency" on public.trial_openings as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "trial_reels: own agency" on public.trial_reels as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "trial_plans: own agency" on public.trial_plans as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "trial_openings: read" on public.trial_openings for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and exists (
    select 1 from public.videos v where v.id = video_id and (v.client_id is null or private.can_access_client(v.client_id))
  )
);
create policy "trial_reels: read" on public.trial_reels for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and (client_id is null or private.can_access_client(client_id))
);
create policy "trial_plans: read" on public.trial_plans for select to authenticated using (
  (select private.my_role()) in ('admin', 'editor') and private.can_see_analytics_account(account_id)
);

-- A client handed to a franchise, or taken back, takes their trial reels along (the rest of this
-- function is as 20270101120000_franchises.sql wrote it).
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

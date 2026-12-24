-- After a shoot, the client says how it went: on time or not, then a few stars. One answer per
-- shoot (the videos filmed at the same time with the same videographer are one shoot), read by
-- the studio's managers.

create table public.shoot_ratings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  videographer_id uuid not null references public.profiles (id) on delete cascade,
  -- When the shoot started: with the client and the videographer, it names the shoot.
  starts_at timestamptz not null,
  rated_by uuid references public.profiles (id) on delete set null,
  -- False: the client says it never took place, and nothing else is asked.
  held boolean not null default true,
  arrival text check (arrival in ('on_time', 'late', 'very_late')),
  attitude smallint check (attitude between 1 and 5),
  direction smallint check (direction between 1 and 5),
  preparation smallint check (preparation between 1 and 5),
  overall smallint check (overall between 1 and 5),
  comment text check (comment is null or length(comment) <= 1000),
  created_at timestamptz not null default now(),
  constraint shoot_ratings_one_per_shoot unique (client_id, videographer_id, starts_at),
  constraint shoot_ratings_complete check (
    (held and arrival is not null and attitude is not null and direction is not null and preparation is not null and overall is not null)
    or (not held and arrival is null and attitude is null and direction is null and preparation is null and overall is null)
  )
);
create index shoot_ratings_agency_idx on public.shoot_ratings (agency_id, created_at desc);
create index shoot_ratings_videographer_idx on public.shoot_ratings (videographer_id);
create index shoot_ratings_rated_by_idx on public.shoot_ratings (rated_by) where rated_by is not null;
create trigger shoot_ratings_set_agency before insert or update on public.shoot_ratings
  for each row execute function private.set_agency('clients:client_id', 'profiles:videographer_id', 'profiles:rated_by');

-- Read and written by the server only, after it has checked who asks: the client is told only
-- the managers read their answers, so no policy lets anyone signed in at them directly.
revoke all on public.shoot_ratings from anon;
alter table public.shoot_ratings enable row level security;
create policy "shoot_ratings: own agency" on public.shoot_ratings as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

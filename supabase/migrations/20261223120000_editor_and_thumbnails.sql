-- The client's look, saved once: fonts, colors, gradients and the way captions are written
-- (src/lib/typography.ts). Every video of the client starts from it; a video's own choice stays
-- on that video. Null: the look comes from the strategist's choice or the brand kit's colors.
alter table public.brand_kits add column typography jsonb;

-- What the editor's timeline shows without loading the whole video: a strip of small frames and
-- the sound's peaks, plus a clean copy of the cut (no text on it) that a thumbnail can be made from. The
-- engine writes it with the version; a version uploaded by hand has none.
alter table public.versions add column preview jsonb;

-- An edit that only changes the look (fonts, colors, captions): the engine draws the same cut
-- again and plans nothing.
alter table public.edit_jobs add column restyle boolean not null default false;

-- Thumbnails: the cover of a video, drawn by the engine from a frame of it. Each request makes a
-- few options; one is picked. The files sit beside the version, under "<video_id>/thumbs/".
create table public.thumbnail_jobs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  video_id uuid not null references public.videos (id) on delete cascade,
  version_id uuid not null references public.versions (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  -- What was asked for, in words; the frame to use; or the thumbnail to set again with other words.
  instructions text check (instructions is null or length(instructions) <= 2000),
  at_ms integer check (at_ms >= 0),
  base_id uuid,
  headline text check (headline is null or length(headline) <= 120),
  progress text,
  error text,
  attempts integer not null default 0,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index thumbnail_jobs_queue_idx on public.thumbnail_jobs (created_at) where status = 'queued';
create index thumbnail_jobs_video_id_idx on public.thumbnail_jobs (video_id, created_at desc);
create index thumbnail_jobs_version_id_idx on public.thumbnail_jobs (version_id);
create index thumbnail_jobs_agency_id_idx on public.thumbnail_jobs (agency_id);
create index thumbnail_jobs_requested_by_idx on public.thumbnail_jobs (requested_by) where requested_by is not null;
create trigger thumbnail_jobs_set_agency before insert or update on public.thumbnail_jobs
  for each row execute function private.set_agency('videos:video_id');

create table public.thumbnails (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  video_id uuid not null references public.videos (id) on delete cascade,
  version_id uuid not null references public.versions (id) on delete cascade,
  storage_path text not null unique,
  -- The frame under the words, and how it was laid out, to set it again with other words.
  frame_path text,
  headline text not null default '',
  spec jsonb not null default '{}',
  why text,
  picked boolean not null default false,
  created_at timestamptz not null default now()
);
create index thumbnails_video_id_idx on public.thumbnails (video_id, created_at desc);
create index thumbnails_version_id_idx on public.thumbnails (version_id);
create index thumbnails_agency_id_idx on public.thumbnails (agency_id);
create unique index thumbnails_one_picked_idx on public.thumbnails (video_id) where picked;
create trigger thumbnails_set_agency before insert or update on public.thumbnails
  for each row execute function private.set_agency('videos:video_id');

-- Read by the people who work on the video; written by the server and the engine only.
revoke all on public.thumbnail_jobs, public.thumbnails from anon;
revoke insert, update, delete on public.thumbnail_jobs, public.thumbnails from authenticated;
alter table public.thumbnail_jobs enable row level security;
alter table public.thumbnails enable row level security;
create policy "thumbnail_jobs: own agency" on public.thumbnail_jobs as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "thumbnails: own agency" on public.thumbnails as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "thumbnail_jobs: staff read" on public.thumbnail_jobs
  for select to authenticated using (
    (select private.my_role()) <> 'client' and private.can_access_video(video_id)
  );
-- A client sees the picked cover of a version they were sent, nothing else.
create policy "thumbnails: read" on public.thumbnails
  for select to authenticated using (
    private.can_access_video(video_id) and (
      (select private.my_role()) <> 'client'
      or (picked and exists (select 1 from public.versions v where v.id = version_id))
    )
  );

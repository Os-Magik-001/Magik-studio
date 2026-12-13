-- A client's inspiration: the creators they like (Instagram, TikTok) and the reference videos
-- they love, picked by the client in Settings > Inspiration, seen by the team on the client's
-- page and given to the strategist and the scriptwriter. Pictures are the platforms' own (their
-- links can expire: the app falls back on initials or a plain tile).

create table public.client_inspirations (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('creator', 'video')),
  platform text not null check (platform in ('instagram', 'tiktok')),
  -- The clean link: a profile for a creator, the post for a video.
  url text not null check (url ~ '^https://(www\.)?(instagram|tiktok)\.com/'),
  handle text,
  name text,
  picture_url text,
  thumbnail_url text,
  title text,
  note text check (note is null or char_length(note) <= 300),
  position integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (client_id, kind, url)
);
create index client_inspirations_client_idx on public.client_inspirations (client_id, kind, position);
create index client_inspirations_agency_idx on public.client_inspirations (agency_id);
create index client_inspirations_created_by_idx on public.client_inspirations (created_by);
create trigger client_inspirations_set_agency before insert or update on public.client_inspirations
  for each row execute function private.set_agency('clients:client_id', 'profiles:created_by');

revoke all on public.client_inspirations from anon;
alter table public.client_inspirations enable row level security;
create policy "client_inspirations: own agency" on public.client_inspirations as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
-- Everyone who works on the client (and the client) sees it.
create policy "client_inspirations: read" on public.client_inspirations
  for select to authenticated using (private.can_access_client(client_id));
-- The client for their own, the studio's managers and the client's editors.
create policy "client_inspirations: insert" on public.client_inspirations
  for insert to authenticated with check (
    (select private.my_role()) in ('admin', 'editor', 'client') and private.can_access_client(client_id)
  );
create policy "client_inspirations: update" on public.client_inspirations
  for update to authenticated
  using ((select private.my_role()) in ('admin', 'editor', 'client') and private.can_access_client(client_id))
  with check ((select private.my_role()) in ('admin', 'editor', 'client') and private.can_access_client(client_id));
create policy "client_inspirations: delete" on public.client_inspirations
  for delete to authenticated using (
    (select private.my_role()) in ('admin', 'editor', 'client') and private.can_access_client(client_id)
  );

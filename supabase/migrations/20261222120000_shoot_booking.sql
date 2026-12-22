-- Clients book their own shoot. Each videographer opens the hours clients can book them in (how
-- long a shoot is, which days, how much notice), and a client picks a free time for the videos
-- waiting to be filmed. The videographer is told right away.

create table public.shoot_calendars (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- How long one shoot lasts, in minutes.
  minutes integer not null default 120 check (minutes in (60, 90, 120, 180, 240, 360, 480)),
  -- {"mon": [540, 1020], ...}: from and to, in minutes after midnight. A day left out is off.
  hours jsonb not null default '{"mon": [540, 1020], "tue": [540, 1020], "wed": [540, 1020], "thu": [540, 1020], "fri": [540, 1020]}',
  timezone text not null default 'America/Toronto',
  -- How soon a shoot can be booked (and still be called off by the client), and how far ahead.
  notice_hours integer not null default 48 check (notice_hours between 0 and 336),
  days_ahead integer not null default 30 check (days_ahead between 1 and 120),
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger shoot_calendars_set_agency before insert or update on public.shoot_calendars
  for each row execute function private.set_agency('profiles:profile_id');
create trigger shoot_calendars_touch_updated_at before update on public.shoot_calendars
  for each row execute function private.touch_updated_at();

-- Read and written by the server only, after it has checked who asks: no policy lets a signed-in
-- person at them directly.
revoke all on public.shoot_calendars from anon;
alter table public.shoot_calendars enable row level security;
create policy "shoot_calendars: own agency" on public.shoot_calendars as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- A shoot the client booked: who booked it, and what they want the videographer to know.
alter table public.shoots
  add column booked_by uuid references public.profiles (id) on delete set null,
  add column client_note text check (client_note is null or length(client_note) <= 1000);
create index shoots_booked_by_idx on public.shoots (booked_by) where booked_by is not null;
drop trigger shoots_set_agency on public.shoots;
create trigger shoots_set_agency before insert or update on public.shoots
  for each row execute function private.set_agency('videos:video_id', 'profiles:booked_by');

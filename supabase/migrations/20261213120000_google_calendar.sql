-- Google Calendar, both ways, for each person who connects it (Settings > Calendar): the
-- studio's calendar is copied into a calendar of its own in their Google account, and their
-- Google events show in the studio's Calendar app. The Google keys are the studio's own (the
-- ones entered for Analytics). Only the server reads these tables: the access Google gave is
-- stored encrypted (lib/analytics/secrets.ts).

create table public.calendar_google (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- The Google account (its stable id) and its address, to show who is connected.
  google_sub text not null,
  email text,
  -- {"refresh": "..."} sealed.
  secrets text not null,
  scopes text[] not null default '{}',
  -- The calendar made in their Google account for the studio's events.
  calendar_id text,
  -- Their own Google events in the studio's Calendar app.
  show_google boolean not null default true,
  -- What went wrong last time, in plain words (English; translated when shown).
  error text,
  synced_at timestamptz,
  created_at timestamptz not null default now()
);
create index calendar_google_agency_idx on public.calendar_google (agency_id);
create trigger calendar_google_set_agency before insert or update on public.calendar_google
  for each row execute function private.set_agency('profiles:user_id');

-- Each studio event copied into someone's Google calendar, with a fingerprint of what was sent:
-- only what changed is sent again.
create table public.calendar_google_items (
  user_id uuid not null references public.calendar_google (user_id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- The event in the studio's calendar: "ev:<id>", "shoot:<id>", "post:<id>", "due:<id>", "inv:<id>".
  item text not null,
  google_id text not null,
  digest text not null,
  starts_at timestamptz not null,
  primary key (user_id, item)
);
create index calendar_google_items_agency_idx on public.calendar_google_items (agency_id);
create trigger calendar_google_items_set_agency before insert or update on public.calendar_google_items
  for each row execute function private.set_agency('profiles:user_id');

revoke all on public.calendar_google, public.calendar_google_items from anon;
alter table public.calendar_google enable row level security;
alter table public.calendar_google_items enable row level security;
create policy "calendar_google: own agency" on public.calendar_google as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "calendar_google_items: own agency" on public.calendar_google_items as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
-- No other policy: only the server reads and writes them, after checking who asks.

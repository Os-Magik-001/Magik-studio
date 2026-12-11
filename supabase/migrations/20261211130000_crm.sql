-- The CRM, for the studio's sellers: every lead is a contact a seller owns and follows up,
-- every call is written down, and each seller has a booking calendar people can pick a time in.

-- A lead becomes a full contact: a last name, the seller who owns it, when to call next, what
-- the deal is worth, and when someone last reached them. Contacts added by hand are leads too
-- (source "manual"), so the quiz's leads and the sellers' own sit in one list.
alter table public.leads
  add column last_name text,
  add column owner_id uuid references public.profiles (id) on delete set null,
  add column follow_up_at timestamptz,
  add column value_cents bigint check (value_cents is null or value_cents >= 0),
  add column last_contact_at timestamptz;
create index leads_owner_id_idx on public.leads (owner_id);
create index leads_follow_up_idx on public.leads (agency_id, follow_up_at) where follow_up_at is not null;
drop trigger leads_set_agency on public.leads;
create trigger leads_set_agency before insert or update on public.leads
  for each row execute function private.set_agency('packs:pack_id', 'clients:client_id', 'profiles:owner_id');

-- A call a seller made: who, to whom, how it went, how long, what was said.
create table public.lead_calls (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete cascade,
  seller_id uuid references public.profiles (id) on delete set null,
  outcome text not null check (outcome in ('no_answer', 'voicemail', 'call_back', 'talked', 'booked', 'not_interested', 'wrong_number')),
  seconds integer not null default 0 check (seconds >= 0),
  notes text check (notes is null or length(notes) <= 4000),
  called_at timestamptz not null default now()
);
create index lead_calls_lead_idx on public.lead_calls (lead_id, called_at desc);
create index lead_calls_seller_idx on public.lead_calls (seller_id, called_at desc);
create index lead_calls_agency_idx on public.lead_calls (agency_id, called_at desc);
create trigger lead_calls_set_agency before insert or update on public.lead_calls
  for each row execute function private.set_agency('leads:lead_id', 'profiles:seller_id');

-- A seller's booking calendar: the link people open to pick a time with them, how long a call
-- is, and the hours they take calls in (by weekday, in their own time zone). A booking becomes
-- an event in the seller's calendar, tied to the contact.
create table public.seller_calendars (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- The end of the link: /book/<slug>. One per studio.
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  title text not null default 'Discovery call' check (length(btrim(title)) between 1 and 80),
  minutes integer not null default 30 check (minutes in (15, 20, 30, 45, 60)),
  -- {"mon": [540, 1020], ...}: from and to, in minutes after midnight. A day left out is off.
  hours jsonb not null default '{"mon": [540, 1020], "tue": [540, 1020], "wed": [540, 1020], "thu": [540, 1020], "fri": [540, 1020]}',
  timezone text not null default 'America/Toronto',
  -- How soon a call can be booked, and how far ahead.
  notice_hours integer not null default 4 check (notice_hours between 0 and 168),
  days_ahead integer not null default 21 check (days_ahead between 1 and 90),
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (agency_id, slug)
);
create trigger seller_calendars_set_agency before insert or update on public.seller_calendars
  for each row execute function private.set_agency('profiles:profile_id');
create trigger seller_calendars_touch_updated_at before update on public.seller_calendars
  for each row execute function private.touch_updated_at();

-- A calendar event can be about a contact (a booked call).
alter table public.calendar_events add column lead_id uuid references public.leads (id) on delete set null;
create index calendar_events_lead_idx on public.calendar_events (lead_id) where lead_id is not null;
drop trigger calendar_events_set_agency on public.calendar_events;
create trigger calendar_events_set_agency before insert or update on public.calendar_events
  for each row execute function private.set_agency('profiles:owner_id', 'clients:client_id', 'videos:video_id', 'leads:lead_id');

-- Calls and booking calendars are read and written by the server only, after it has checked
-- who asks (the studio manager and sellers): no policy lets a signed-in person at them directly.
revoke all on public.lead_calls, public.seller_calendars from anon;
alter table public.lead_calls enable row level security;
alter table public.seller_calendars enable row level security;
create policy "lead_calls: own agency" on public.lead_calls as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "seller_calendars: own agency" on public.seller_calendars as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

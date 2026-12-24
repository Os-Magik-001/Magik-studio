-- Client service: the studio supports its clients by phone. A client asks for a call, or calls
-- the studio's number; the team calls them from the app, and writes down how it went.

-- A call to call someone back. A client has one open at a time: asking again changes it, and a
-- call that ends with "later" moves it to that time.
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  -- Who asked, when it was one of the client's people.
  asked_by uuid references public.profiles (id) on delete set null,
  -- client: they asked in the app. team: the studio said it would call back.
  source text not null default 'client' check (source in ('client', 'team')),
  topic text check (topic is null or topic in ('video', 'shoot', 'billing', 'account', 'other')),
  note text check (note is null or length(note) <= 1000),
  -- The number they want to be called at, when it isn't the one on file.
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- When to call. Null: as soon as possible.
  call_at timestamptz,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null
);
create unique index support_requests_one_open_idx on public.support_requests (client_id) where status = 'open';
create index support_requests_client_idx on public.support_requests (client_id, created_at desc);
create index support_requests_agency_idx on public.support_requests (agency_id, status, created_at desc);
create index support_requests_asked_by_idx on public.support_requests (asked_by);
create index support_requests_closed_by_idx on public.support_requests (closed_by);
create trigger support_requests_set_agency before insert or update on public.support_requests
  for each row execute function private.set_agency('clients:client_id', 'profiles:asked_by', 'profiles:closed_by');

-- The phone calls of the app are now with a contact of the CRM or with a client, and a client who
-- calls the studio's number is written down too: one nobody picked up is a call to give back.
alter table public.phone_calls
  alter column lead_id drop not null,
  add column client_id uuid references public.clients (id) on delete cascade,
  add column direction text not null default 'out' check (direction in ('out', 'in')),
  add constraint phone_calls_one_party check (num_nonnulls(lead_id, client_id) = 1);
create index phone_calls_client_idx on public.phone_calls (client_id, created_at desc) where client_id is not null;
drop trigger phone_calls_set_agency on public.phone_calls;
create trigger phone_calls_set_agency before insert or update on public.phone_calls
  for each row execute function private.set_agency('leads:lead_id', 'clients:client_id', 'profiles:seller_id');

-- How a call with a client went, in the words of whoever made it.
create table public.support_calls (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  request_id uuid references public.support_requests (id) on delete set null,
  staff_id uuid references public.profiles (id) on delete set null,
  outcome text not null check (outcome in ('solved', 'follow_up', 'no_answer', 'voicemail')),
  seconds integer not null default 0 check (seconds between 0 and 86400),
  notes text check (notes is null or length(notes) <= 4000),
  called_at timestamptz not null default now(),
  phone_call_id uuid references public.phone_calls (id) on delete set null
);
create unique index support_calls_phone_call_idx on public.support_calls (phone_call_id) where phone_call_id is not null;
create index support_calls_client_idx on public.support_calls (client_id, called_at desc);
create index support_calls_agency_idx on public.support_calls (agency_id, called_at desc);
create index support_calls_request_idx on public.support_calls (request_id);
create index support_calls_staff_idx on public.support_calls (staff_id);
create trigger support_calls_set_agency before insert or update on public.support_calls
  for each row execute function private.set_agency('clients:client_id', 'support_requests:request_id', 'profiles:staff_id', 'phone_calls:phone_call_id');

-- Read and written by the server only, after it has checked who asks.
revoke all on public.support_requests, public.support_calls from anon;
alter table public.support_requests enable row level security;
alter table public.support_calls enable row level security;
create policy "support_requests: own agency" on public.support_requests as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "support_calls: own agency" on public.support_calls as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- Calling from the CRM. A studio links its own phone account (Twilio) once; its sellers then
-- call contacts from the browser, and people who call the number back reach the studio's phone.

-- The studio's line: its account, the number its calls come from, and where call-backs ring.
-- Filled in two steps: the account first, then the number. One row per studio. The secrets are
-- stored encrypted by the server, and no policy lets a signed-in person read this table.
create table public.phone_lines (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  account_sid text not null,
  auth_token text not null,
  -- A trial account only calls numbers verified at the provider.
  trial boolean not null default false,
  -- Made by the app at the provider: the key that signs calls in, and the app they go through.
  key_sid text,
  key_secret text,
  app_sid text,
  number text check (number is null or number ~ '^\+[1-9][0-9]{6,14}$'),
  number_sid text,
  -- The phone that rings when someone calls the number back.
  forward_to text check (forward_to is null or forward_to ~ '^\+[1-9][0-9]{6,14}$'),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index phone_lines_updated_by_idx on public.phone_lines (updated_by);
create trigger phone_lines_set_agency before insert or update on public.phone_lines
  for each row execute function private.set_agency('profiles:updated_by');
create trigger phone_lines_touch_updated_at before update on public.phone_lines
  for each row execute function private.touch_updated_at();

-- A call placed from the app. The row is written before the call: the provider then asks the
-- server whom to dial, and only a fresh row gets an answer, so a browser can't dial anything
-- else. What happened (answered, busy, how long) comes back from the provider.
create table public.phone_calls (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete cascade,
  seller_id uuid references public.profiles (id) on delete set null,
  number text not null check (number ~ '^\+[1-9][0-9]{6,14}$'),
  status text not null default 'starting' check (status in ('starting', 'ringing', 'completed', 'busy', 'no_answer', 'failed')),
  seconds integer not null default 0 check (seconds >= 0),
  provider_sid text,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index phone_calls_lead_idx on public.phone_calls (lead_id, created_at desc);
create index phone_calls_seller_idx on public.phone_calls (seller_id);
create index phone_calls_agency_idx on public.phone_calls (agency_id, created_at desc);
create trigger phone_calls_set_agency before insert or update on public.phone_calls
  for each row execute function private.set_agency('leads:lead_id', 'profiles:seller_id');

-- What a seller writes down about a call placed from the app points to it, once.
alter table public.lead_calls add column phone_call_id uuid references public.phone_calls (id) on delete set null;
create unique index lead_calls_phone_call_idx on public.lead_calls (phone_call_id) where phone_call_id is not null;
drop trigger lead_calls_set_agency on public.lead_calls;
create trigger lead_calls_set_agency before insert or update on public.lead_calls
  for each row execute function private.set_agency('leads:lead_id', 'profiles:seller_id', 'phone_calls:phone_call_id');

-- Read and written by the server only, after it has checked who asks.
revoke all on public.phone_lines, public.phone_calls from anon;
alter table public.phone_lines enable row level security;
alter table public.phone_calls enable row level security;
create policy "phone_lines: own agency" on public.phone_lines as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "phone_calls: own agency" on public.phone_calls as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

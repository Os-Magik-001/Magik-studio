-- Texting contacts from the CRM, through the studio's own phone line (the number its calls come
-- from). Sellers write from a contact's page; replies come back to the server, land in the same
-- conversation, and the sellers are told.

-- The number's texts come to this server: set at the provider the first time someone texts, or
-- when the number is picked.
alter table public.phone_lines add column texts_ready boolean not null default false;

-- The person asked for no more texts (STOP, ARRÊT): the app sends them none until they write
-- START.
alter table public.leads add column texts_stopped_at timestamptz;

-- A text to or from a contact.
create table public.lead_messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete cascade,
  -- Who wrote it, for a text the studio sent.
  seller_id uuid references public.profiles (id) on delete set null,
  direction text not null check (direction in ('out', 'in')),
  -- The contact's number, the way the network takes it.
  number text not null check (number ~ '^\+[1-9][0-9]{6,14}$'),
  body text not null check (length(body) <= 1600),
  -- Pictures or files that came with a reply (they stay at the provider).
  media smallint not null default 0 check (media >= 0),
  status text not null default 'sending' check (status in ('sending', 'sent', 'delivered', 'failed', 'received')),
  -- Why it didn't go, in plain words.
  error text check (error is null or length(error) <= 300),
  provider_sid text,
  -- A reply someone at the studio has seen.
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (length(body) >= 1 or media > 0)
);
create index lead_messages_lead_idx on public.lead_messages (lead_id, created_at desc);
create index lead_messages_agency_idx on public.lead_messages (agency_id, created_at desc);
create index lead_messages_number_idx on public.lead_messages (agency_id, number, created_at desc);
create index lead_messages_seller_idx on public.lead_messages (seller_id);
create index lead_messages_unread_idx on public.lead_messages (agency_id, lead_id) where direction = 'in' and read_at is null;
-- The provider may send the same reply twice: it is kept once.
create unique index lead_messages_provider_idx on public.lead_messages (provider_sid) where provider_sid is not null;
create trigger lead_messages_set_agency before insert or update on public.lead_messages
  for each row execute function private.set_agency('leads:lead_id', 'profiles:seller_id');

-- Read and written by the server only, after it has checked who asks.
revoke all on public.lead_messages from anon;
alter table public.lead_messages enable row level security;
create policy "lead_messages: own agency" on public.lead_messages as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- A fuller contact file in the CRM: two more places a deal can stand (a quote sent, not
-- qualified), calls recorded with what was said and a short summary, the contact sent to the
-- studio's Zoho CRM when a quote goes out, and the emails each person exchanged with a contact,
-- read from their own Microsoft 365 mailbox.

-- ---------------------------------------------------------------- where a deal stands

alter table public.leads drop constraint leads_status_check;
alter table public.leads add constraint leads_status_check
  check (status in ('new', 'contacted', 'call_booked', 'quote', 'won', 'lost', 'unqualified'));

alter table public.lead_calls drop constraint lead_calls_outcome_check;
alter table public.lead_calls add constraint lead_calls_outcome_check
  check (outcome in ('no_answer', 'voicemail', 'call_back', 'talked', 'booked', 'not_interested', 'not_qualified', 'wrong_number'));

-- ---------------------------------------------------------------- calls recorded

-- The studio records the calls made from the CRM (a manager turns it on; the contact hears that
-- the call is recorded before the two are joined).
alter table public.phone_lines add column record_calls boolean not null default false;

alter table public.phone_calls
  add column recording_sid text check (recording_sid is null or recording_sid ~ '^RE[0-9a-f]{32}$'),
  add column recording_seconds integer check (recording_seconds is null or recording_seconds >= 0),
  -- A few lines on what was said, written once the call is over.
  add column summary text check (summary is null or length(summary) <= 3000),
  add column summary_state text check (summary_state is null or summary_state in ('waiting', 'working', 'done', 'failed', 'none'));

-- What each side said, line by line, as the phone company heard it.
create table public.call_lines (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  phone_call_id uuid not null references public.phone_calls (id) on delete cascade,
  -- Who spoke: the person calling from the CRM, or the contact.
  track text not null check (track in ('seller', 'contact')),
  -- The provider numbers each side's lines; the same line may come twice.
  seq integer not null check (seq >= 0),
  said text not null check (length(said) between 1 and 4000),
  said_at timestamptz not null default now(),
  unique (phone_call_id, track, seq)
);
create trigger call_lines_set_agency before insert or update on public.call_lines
  for each row execute function private.set_agency('phone_calls:phone_call_id');

revoke all on public.call_lines from anon;
alter table public.call_lines enable row level security;
create policy "call_lines: own agency" on public.call_lines as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- ---------------------------------------------------------------- Zoho CRM

-- The studio's Zoho CRM, linked once by a studio manager: the client they made at Zoho, the
-- sign-in that came back, and the Zoho stage a deal gets when a quote goes out.
create table public.zoho_links (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  -- Zoho's data centre: zoho.com, zoho.ca, zoho.eu...
  region text not null check (region in ('com', 'ca', 'eu', 'in', 'com.au', 'jp', 'sa', 'uk')),
  client_id text not null check (length(client_id) between 10 and 200),
  -- Encrypted by the server.
  client_secret text not null,
  refresh_token text,
  -- The last pass Zoho gave (an hour long), encrypted, so it isn't asked for at every send.
  access_token text,
  access_until timestamptz,
  quote_stage text check (quote_stage is null or length(quote_stage) <= 120),
  -- The company Zoho knows the studio as, and the part of its Zoho addresses that names it.
  account_name text check (account_name is null or length(account_name) <= 200),
  org text check (org is null or org ~ '^[A-Za-z0-9_-]{1,60}$'),
  connected_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger zoho_links_set_agency before insert or update on public.zoho_links
  for each row execute function private.set_agency('profiles:updated_by');
create trigger zoho_links_touch_updated_at before update on public.zoho_links
  for each row execute function private.touch_updated_at();

revoke all on public.zoho_links from anon;
alter table public.zoho_links enable row level security;
create policy "zoho_links: own agency" on public.zoho_links as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- Where the contact is in Zoho once sent, and why the last try didn't go.
alter table public.leads
  add column zoho_contact_id text check (zoho_contact_id is null or zoho_contact_id ~ '^[0-9]{5,30}$'),
  add column zoho_deal_id text check (zoho_deal_id is null or zoho_deal_id ~ '^[0-9]{5,30}$'),
  add column zoho_sent_at timestamptz,
  add column zoho_problem text check (zoho_problem is null or length(zoho_problem) <= 300),
  -- When the team's mailboxes were last searched for this contact's emails.
  add column mail_read_at timestamptz;

-- ---------------------------------------------------------------- emails

-- The studio's Microsoft app (Entra ID), registered once by a studio manager in their own
-- Microsoft 365: each person then signs in with their own mailbox.
create table public.mail_apps (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  tenant_id text not null check (tenant_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  client_id text not null check (client_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  -- Encrypted by the server.
  client_secret text not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger mail_apps_set_agency before insert or update on public.mail_apps
  for each row execute function private.set_agency('profiles:updated_by');
create trigger mail_apps_touch_updated_at before update on public.mail_apps
  for each row execute function private.touch_updated_at();

-- One mailbox per person, signed in by that person.
create table public.mail_boxes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  address text not null check (length(address) between 3 and 320),
  -- Encrypted by the server.
  refresh_token text not null,
  access_token text,
  access_until timestamptz,
  -- Mail up to this moment has been read.
  read_until timestamptz,
  problem text check (problem is null or length(problem) <= 300),
  problem_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger mail_boxes_set_agency before insert or update on public.mail_boxes
  for each row execute function private.set_agency('profiles:user_id');
create trigger mail_boxes_touch_updated_at before update on public.mail_boxes
  for each row execute function private.touch_updated_at();

-- An email between someone of the studio and a contact.
create table public.lead_emails (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete cascade,
  -- The mailbox it was read from (or sent with).
  user_id uuid references public.profiles (id) on delete set null,
  direction text not null check (direction in ('in', 'out')),
  -- The same email in two teammates' mailboxes is kept once.
  internet_id text not null check (length(internet_id) between 3 and 500),
  message_id text check (message_id is null or length(message_id) <= 500),
  from_address text check (from_address is null or length(from_address) <= 320),
  to_addresses text[] not null default '{}',
  subject text check (subject is null or length(subject) <= 500),
  body text check (body is null or length(body) <= 20000),
  attachments smallint not null default 0 check (attachments >= 0),
  link text check (link is null or length(link) <= 2000),
  sent_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (lead_id, internet_id)
);
create index lead_emails_lead_idx on public.lead_emails (lead_id, sent_at desc);
create index lead_emails_user_idx on public.lead_emails (user_id);
create trigger lead_emails_set_agency before insert or update on public.lead_emails
  for each row execute function private.set_agency('leads:lead_id', 'profiles:user_id');

-- Read and written by the server only, after it has checked who asks.
revoke all on public.mail_apps from anon;
revoke all on public.mail_boxes from anon;
revoke all on public.lead_emails from anon;
alter table public.mail_apps enable row level security;
alter table public.mail_boxes enable row level security;
alter table public.lead_emails enable row level security;
create policy "mail_apps: own agency" on public.mail_apps as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "mail_boxes: own agency" on public.mail_boxes as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "lead_emails: own agency" on public.lead_emails as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

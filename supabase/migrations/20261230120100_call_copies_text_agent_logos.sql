-- 1. The client service access. It reads the studio's clients, like a seller does; the rest of a
-- client (videos, invoices, scripts) stays behind private.can_access_client, which gives it nothing.
create policy "clients: support reads" on public.clients for select to authenticated
  using ((select private.my_role())::text = 'support');

-- 2. A copy of every recorded call, in the studio's own files. The phone company keeps the
-- recording too, for as long as the studio's account there is open.
alter table public.phone_calls
  add column recording_path text check (recording_path is null or length(recording_path) <= 200),
  -- How many times copying it was tried: one the phone company no longer has is left alone.
  add column recording_tries smallint not null default 0 check (recording_tries between 0 and 100);
create index phone_calls_to_copy_idx on public.phone_calls (agency_id, created_at) where recording_sid is not null and recording_path is null;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('calls', 'calls', false, 52428800, array['audio/mpeg'])
  on conflict (id) do nothing;

-- Keeping a copy and writing down what was said are two choices: the second needs a box ticked at
-- the phone company. Lines that recorded until now did both; every line keeps a copy from here on.
alter table public.phone_lines add column transcribe_calls boolean not null default false;
update public.phone_lines set transcribe_calls = record_calls;
alter table public.phone_lines alter column record_calls set default true;
update public.phone_lines set record_calls = true where not record_calls;

-- 3. The agent that texts new leads on its own. Off until a studio's manager turns it on.
create table public.text_agents (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  active boolean not null default false,
  -- Only the leads that came in after this are followed.
  active_since timestamptz,
  -- What the studio offers, in its own words: the agent says nothing else about it.
  offer text check (offer is null or length(offer) <= 600),
  -- Whether a text may carry the seller's booking link.
  link boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index text_agents_updated_by_idx on public.text_agents (updated_by);
create trigger text_agents_set_agency before insert or update on public.text_agents
  for each row execute function private.set_agency('profiles:updated_by');
create trigger text_agents_touch_updated_at before update on public.text_agents
  for each row execute function private.touch_updated_at();

-- Each lead it follows, with the next text to send. One line per lead.
create table public.text_agent_leads (
  lead_id uuid primary key references public.leads (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- 0: the hello, then the reminders.
  step smallint not null default 0 check (step between 0 and 10),
  next_at timestamptz,
  status text not null default 'on' check (status in ('on', 'done', 'stopped')),
  -- Why it stopped: they answered, asked for no more, someone of the team took over...
  why text check (why is null or why in ('replied', 'stop', 'team', 'stage', 'manual', 'number', 'failed')),
  tries smallint not null default 0 check (tries between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint text_agent_leads_next check (status <> 'on' or next_at is not null)
);
create index text_agent_leads_due_idx on public.text_agent_leads (agency_id, next_at) where status = 'on';
create index text_agent_leads_agency_idx on public.text_agent_leads (agency_id, updated_at desc);
create trigger text_agent_leads_set_agency before insert or update on public.text_agent_leads
  for each row execute function private.set_agency('leads:lead_id');
create trigger text_agent_leads_touch_updated_at before update on public.text_agent_leads
  for each row execute function private.touch_updated_at();

-- Texts the agent wrote, told apart from a seller's.
alter table public.lead_messages add column by_agent boolean not null default false;
create index lead_messages_by_agent_idx on public.lead_messages (agency_id, created_at desc) where by_agent;

-- 4. The logo a client can have made, from their own idea. One each: the row is the client's. A
-- drawing that failed can be asked again; one that was made can't.
create table public.client_logos (
  client_id uuid primary key references public.clients (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  idea text not null check (length(btrim(idea)) between 1 and 600),
  status text not null default 'working' check (status in ('working', 'done', 'failed')),
  -- The logo as it is drawn (src/lib/logo-templates.ts), once made.
  spec jsonb,
  asked_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint client_logos_made check (status <> 'done' or spec is not null)
);
create index client_logos_agency_idx on public.client_logos (agency_id);
create index client_logos_asked_by_idx on public.client_logos (asked_by);
create trigger client_logos_set_agency before insert or update on public.client_logos
  for each row execute function private.set_agency('clients:client_id', 'profiles:asked_by');

-- A logo asked of the studio's designers, by a client who didn't like theirs or wants one made by
-- a person. One open at a time.
create table public.logo_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  asked_by uuid references public.profiles (id) on delete set null,
  note text check (note is null or length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null
);
create unique index logo_requests_one_open_idx on public.logo_requests (client_id) where status = 'open';
create index logo_requests_client_idx on public.logo_requests (client_id, created_at desc);
create index logo_requests_agency_idx on public.logo_requests (agency_id, status, created_at desc);
create index logo_requests_asked_by_idx on public.logo_requests (asked_by);
create index logo_requests_closed_by_idx on public.logo_requests (closed_by);
create trigger logo_requests_set_agency before insert or update on public.logo_requests
  for each row execute function private.set_agency('clients:client_id', 'profiles:asked_by', 'profiles:closed_by');

-- Read and written by the server only, after it has checked who asks.
revoke all on public.text_agents, public.text_agent_leads, public.client_logos, public.logo_requests from anon;
alter table public.text_agents enable row level security;
alter table public.text_agent_leads enable row level security;
alter table public.client_logos enable row level security;
alter table public.logo_requests enable row level security;
create policy "text_agents: own agency" on public.text_agents as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "text_agent_leads: own agency" on public.text_agent_leads as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "client_logos: own agency" on public.client_logos as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "logo_requests: own agency" on public.logo_requests as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

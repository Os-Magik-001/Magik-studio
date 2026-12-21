-- Texts on the team's own cell phones. A seller or a manager who turns it on gets the contacts'
-- texts on their cell, sent from the studio's number, and answers right there: the answer goes
-- to the contact from the studio's number and joins the conversation in the CRM.

-- One cell per person.
create table public.text_cells (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- Their cell, the way the network takes it.
  number text not null check (number ~ '^\+[1-9][0-9]{6,14}$'),
  -- Paused: the texts stay in the CRM only.
  active boolean not null default true,
  -- Whom an answer from this cell goes to: the contact whose text came to it last, or the one
  -- picked with #1234.
  lead_id uuid references public.leads (id) on delete set null,
  -- Whom this cell wrote to last: an answer that goes to someone else says so.
  wrote_lead_id uuid references public.leads (id) on delete set null,
  -- The last text that came from this cell (the provider may bring it twice).
  last_sid text,
  -- Why the last text to this cell didn't go (the provider's code), and when.
  problem text check (problem is null or length(problem) <= 40),
  problem_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A text from a cell must say whose it is.
  unique (agency_id, number)
);
create index text_cells_lead_idx on public.text_cells (lead_id);
create index text_cells_wrote_lead_idx on public.text_cells (wrote_lead_id);
create trigger text_cells_set_agency before insert or update on public.text_cells
  for each row execute function private.set_agency('profiles:user_id', 'leads:lead_id', 'leads:wrote_lead_id');
create trigger text_cells_touch_updated_at before update on public.text_cells
  for each row execute function private.touch_updated_at();

-- Read and written by the server only, after it has checked who asks.
revoke all on public.text_cells from anon;
alter table public.text_cells enable row level security;
create policy "text_cells: own agency" on public.text_cells as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- A text the studio sent that someone wrote on their cell, not in the CRM.
alter table public.lead_messages add column from_cell boolean not null default false;

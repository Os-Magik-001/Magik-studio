-- Leads: the businesses that finish the studio's public quiz (/plan). The quiz asks about the
-- business, its money and its content; the app scores the answers against the studio's own packs
-- and shows the person a plan. Sales (the studio manager and the sellers) follow each lead up
-- from the Sales app and start its onboarding from there.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  first_name text not null check (btrim(first_name) <> ''),
  business text not null check (btrim(business) <> ''),
  email text,
  phone text,
  instagram text,
  -- The language the quiz was answered in.
  locale text not null default 'en' check (locale in ('en', 'fr')),
  -- Question id -> the id of the answer picked (src/lib/lead-quiz.ts).
  answers jsonb not null default '{}',
  -- 0 to 100, with the reasons behind it in plain words, as they stood when the lead came in:
  -- a pack's price changing later doesn't rewrite them.
  score integer not null default 0 check (score between 0 and 100),
  tier text not null default 'not_yet' check (tier in ('qualified', 'possible', 'not_yet')),
  reasons text[] not null default '{}',
  -- The pack their budget points to.
  pack_id uuid references public.packs (id) on delete set null,
  wants_call boolean not null default false,
  call_time text check (call_time in ('morning', 'afternoon', 'evening')),
  -- Where the link was opened from, when the address says so (?from=instagram).
  source text,
  status text not null default 'new' check (status in ('new', 'contacted', 'call_booked', 'won', 'lost')),
  notes text,
  -- The client it became, once its onboarding starts.
  client_id uuid references public.clients (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create index leads_agency_created_idx on public.leads (agency_id, created_at desc);
create index leads_pack_id_idx on public.leads (pack_id);
create index leads_client_id_idx on public.leads (client_id);
create trigger leads_set_agency before insert or update on public.leads
  for each row execute function private.set_agency('packs:pack_id', 'clients:client_id');
create trigger leads_touch_updated_at before update on public.leads
  for each row execute function private.touch_updated_at();

alter table public.leads enable row level security;
create policy "leads: own agency" on public.leads as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
-- Written by the server when someone finishes the quiz (nobody is signed in then); sales read
-- them. Changes go through the server too, after it has checked who asks.
create policy "leads: sales read" on public.leads for select to authenticated
  using ((select private.my_role()) in ('admin', 'seller'));

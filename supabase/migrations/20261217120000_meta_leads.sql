-- Leads from Meta's lead ads (the forms people fill in on Facebook and Instagram) come into the
-- CRM as contacts. The studio's manager picks the Facebook Pages whose forms feed it; the server
-- reads their new leads with the Meta sign-in made for it (an analytics_connections row), every
-- few minutes while someone has the CRM open, when someone presses Refresh, and in the daily
-- round. What each ad cost comes along, so the CRM can say which ads bring leads that buy.

-- A Page whose lead forms feed the CRM. Its key is the sign-in's.
create table public.lead_sources (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  connection_id uuid not null references public.analytics_connections (id) on delete cascade,
  page_id text not null,
  name text not null,
  picture_url text,
  active boolean not null default false,
  -- The newest lead read so far: the next reading asks only for the ones after it.
  last_lead_at timestamptz,
  synced_at timestamptz,
  sync_started_at timestamptz,
  -- Why the last reading failed, in plain words (English; shown in French by the app).
  sync_error text,
  created_at timestamptz not null default now(),
  unique (agency_id, page_id)
);
create index lead_sources_connection_idx on public.lead_sources (connection_id);
create trigger lead_sources_set_agency before insert or update on public.lead_sources
  for each row execute function private.set_agency('analytics_connections:connection_id');

-- One form sent: which Page, form and ad, and what the person answered. It belongs to a contact:
-- someone who sends a form twice (or was already a contact) stays one contact with two of these.
create table public.meta_leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  lead_id uuid not null references public.leads (id) on delete cascade,
  -- Meta's id for the lead: never read twice.
  external_id text not null,
  page_id text not null,
  form_id text,
  form_name text,
  ad_id text,
  ad_name text,
  adset_name text,
  campaign_id text,
  campaign_name text,
  -- Where the form was filled in: facebook, instagram, or null when Meta doesn't say.
  platform text check (platform is null or platform in ('facebook', 'instagram')),
  -- Sent from the Page itself, without an ad.
  organic boolean not null default false,
  -- [{ "key", "label", "value" }]: every answer, in the form's order.
  answers jsonb not null default '[]',
  -- When the person sent it (Meta's time).
  created_at timestamptz not null,
  read_at timestamptz not null default now(),
  unique (agency_id, external_id)
);
create index meta_leads_lead_idx on public.meta_leads (lead_id);
create index meta_leads_agency_created_idx on public.meta_leads (agency_id, created_at desc);
create index meta_leads_ad_idx on public.meta_leads (agency_id, ad_id) where ad_id is not null;
create trigger meta_leads_set_agency before insert or update on public.meta_leads
  for each row execute function private.set_agency('leads:lead_id');

-- What the ads behind the leads cost, as Meta counts it, over the last 7 and 30 days. In the ad
-- account's own currency.
create table public.lead_ads (
  agency_id uuid not null references public.agencies (id) on delete restrict,
  ad_id text not null,
  account_id text,
  name text,
  adset_name text,
  campaign_id text,
  campaign_name text,
  status text,
  currency text,
  spend_7 numeric not null default 0 check (spend_7 >= 0),
  spend_30 numeric not null default 0 check (spend_30 >= 0),
  -- The leads Meta counted for the ad (its forms only).
  leads_7 integer not null default 0 check (leads_7 >= 0),
  leads_30 integer not null default 0 check (leads_30 >= 0),
  impressions_30 bigint not null default 0 check (impressions_30 >= 0),
  clicks_30 bigint not null default 0 check (clicks_30 >= 0),
  updated_at timestamptz not null default now(),
  primary key (agency_id, ad_id)
);
create trigger lead_ads_set_agency before insert or update on public.lead_ads
  for each row execute function private.set_agency();

-- Read and written by the server only, after it has checked who asks (the studio manager and
-- sellers): no policy lets a signed-in person at them directly.
revoke all on public.lead_sources, public.meta_leads, public.lead_ads from anon;
alter table public.lead_sources enable row level security;
alter table public.meta_leads enable row level security;
alter table public.lead_ads enable row level security;
create policy "lead_sources: own agency" on public.lead_sources as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "meta_leads: own agency" on public.meta_leads as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "lead_ads: own agency" on public.lead_ads as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

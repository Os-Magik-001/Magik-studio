-- Whose leads a Page brings: one of the studio's clients, or the studio's own (null). The desktop
-- and the monthly report then show each client's leads with where they stand.
alter table public.lead_sources add column client_id uuid references public.clients (id) on delete set null;
create index lead_sources_client_idx on public.lead_sources (client_id) where client_id is not null;
drop trigger lead_sources_set_agency on public.lead_sources;
create trigger lead_sources_set_agency before insert or update on public.lead_sources
  for each row execute function private.set_agency('analytics_connections:connection_id', 'clients:client_id');

-- A Page already followed in Analytics for one client, and only for them, brings that client's leads.
update public.lead_sources s
set client_id = a.client_id
from (
  select agency_id, external_id, (array_agg(client_id))[1] as client_id
  from public.analytics_accounts
  where kind = 'facebook' and active
  group by agency_id, external_id
  having count(*) = count(client_id) and count(distinct client_id) = 1
) a
where a.agency_id = s.agency_id and a.external_id = s.page_id;

-- What each ad cost and brought, calendar month by calendar month, as Meta counts it: the monthly
-- report. (lead_ads holds the last 7 and 30 days only.) In the ad account's own currency.
create table public.lead_ad_months (
  agency_id uuid not null references public.agencies (id) on delete restrict,
  ad_id text not null,
  -- The first day of the month.
  month date not null check (extract(day from month) = 1),
  account_id text,
  name text,
  campaign_id text,
  campaign_name text,
  currency text,
  spend numeric not null default 0 check (spend >= 0),
  leads integer not null default 0 check (leads >= 0),
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  updated_at timestamptz not null default now(),
  primary key (agency_id, ad_id, month)
);
create index lead_ad_months_month_idx on public.lead_ad_months (agency_id, month);
create trigger lead_ad_months_set_agency before insert or update on public.lead_ad_months
  for each row execute function private.set_agency();

-- Read and written by the server only, after it has checked who asks.
revoke all on public.lead_ad_months from anon;
alter table public.lead_ad_months enable row level security;
create policy "lead_ad_months: own agency" on public.lead_ad_months as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

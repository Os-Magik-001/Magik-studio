-- The keys a studio enters in the Analytics app so its pages can be connected: its own Meta app
-- (App ID and secret) and its own Google client (Client ID and secret). One row per studio. The
-- secrets are stored encrypted by the server (src/lib/analytics/secrets.ts), and no policy lets a
-- signed-in person read this table: only the server does.
create table public.analytics_apps (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  meta_app_id text,
  meta_secret text,
  -- Optional: the login configuration of a "Facebook Login for Business" app.
  meta_config_id text,
  google_client_id text,
  google_secret text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index analytics_apps_updated_by_idx on public.analytics_apps (updated_by);
create trigger analytics_apps_set_agency before insert or update on public.analytics_apps
  for each row execute function private.set_agency('profiles:updated_by');
create trigger analytics_apps_touch_updated_at before update on public.analytics_apps
  for each row execute function private.touch_updated_at();

revoke all on public.analytics_apps from anon;
alter table public.analytics_apps enable row level security;
create policy "analytics_apps: own agency" on public.analytics_apps as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- Analytics: the numbers of a client's pages (Instagram, Facebook, YouTube, their website and
-- how it shows in Google), read each day from Meta and Google once someone has connected them,
-- and shown in the Analytics app with what to do next. A row with no client is one of the
-- studio's own pages.

-- A sign-in at Meta or Google, made from the app for one client (or for the studio).
create table public.analytics_connections (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid references public.clients (id) on delete cascade,
  -- 'sample' is the example a studio manager can add to see the app filled in.
  provider text not null check (provider in ('meta', 'google', 'sample')),
  -- Who signed in there: their id at the provider and the name the app shows.
  external_id text not null,
  label text not null default '',
  -- The provider's keys, encrypted by the server (src/lib/analytics/secrets.ts). No policy lets
  -- a signed-in person read this table: only the server does.
  secrets text,
  scopes text[] not null default '{}',
  expires_at timestamptz,
  status text not null default 'active' check (status in ('active', 'expired')),
  error text,
  connected_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One sign-in per person, provider and client: connecting again replaces it.
create unique index analytics_connections_one_idx on public.analytics_connections
  (agency_id, coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid), provider, external_id);
create index analytics_connections_client_idx on public.analytics_connections (client_id);
create index analytics_connections_connected_by_idx on public.analytics_connections (connected_by);
create trigger analytics_connections_set_agency before insert or update on public.analytics_connections
  for each row execute function private.set_agency('clients:client_id', 'profiles:connected_by');
create trigger analytics_connections_touch_updated_at before update on public.analytics_connections
  for each row execute function private.touch_updated_at();

-- A page found behind a connection: an Instagram account, a Facebook Page, a YouTube channel,
-- a website (Google Analytics) or a site in Google Search. Only the ones turned on are read.
create table public.analytics_accounts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  connection_id uuid not null references public.analytics_connections (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  kind text not null check (kind in ('instagram', 'facebook', 'youtube', 'website', 'search')),
  external_id text not null,
  name text not null,
  handle text,
  url text,
  picture_url text,
  active boolean not null default false,
  -- The latest count of followers or subscribers.
  followers bigint,
  -- The time zone its days, best hours and posting plan are worked out in.
  timezone text not null default 'UTC',
  details jsonb not null default '{}',
  synced_at timestamptz,
  sync_error text,
  -- Set when a reading starts, so two never run on the same page at once.
  sync_started_at timestamptz,
  created_at timestamptz not null default now(),
  unique (connection_id, kind, external_id)
);
create index analytics_accounts_client_idx on public.analytics_accounts (agency_id, client_id);
create index analytics_accounts_client_id_idx on public.analytics_accounts (client_id);
create trigger analytics_accounts_set_agency before insert or update on public.analytics_accounts
  for each row execute function private.set_agency('analytics_connections:connection_id', 'clients:client_id');

-- One row per page and day: that day's numbers, by name (src/lib/analytics/types.ts).
create table public.analytics_days (
  account_id uuid not null references public.analytics_accounts (id) on delete cascade,
  day date not null,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  metrics jsonb not null default '{}',
  primary key (account_id, day)
);
create index analytics_days_agency_idx on public.analytics_days (agency_id);
create trigger analytics_days_set_agency before insert or update on public.analytics_days
  for each row execute function private.set_agency('analytics_accounts:account_id');

-- What a page published, with each post's numbers as last read.
create table public.analytics_posts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  account_id uuid not null references public.analytics_accounts (id) on delete cascade,
  external_id text not null,
  kind text not null check (kind in ('reel', 'video', 'short', 'image', 'carousel', 'text', 'link', 'live')),
  caption text,
  url text,
  thumbnail_url text,
  posted_at timestamptz not null,
  seconds numeric,
  metrics jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  unique (account_id, external_id)
);
create index analytics_posts_account_posted_idx on public.analytics_posts (account_id, posted_at desc);
create index analytics_posts_agency_idx on public.analytics_posts (agency_id);
create trigger analytics_posts_set_agency before insert or update on public.analytics_posts
  for each row execute function private.set_agency('analytics_accounts:account_id');

-- Lists that aren't a number per day: who the audience is, when they are online, the pages and
-- the searches that bring visits. One row per page and list, replaced at each reading.
create table public.analytics_breakdowns (
  account_id uuid not null references public.analytics_accounts (id) on delete cascade,
  key text not null,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  rows jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (account_id, key)
);
create index analytics_breakdowns_agency_idx on public.analytics_breakdowns (agency_id);
create trigger analytics_breakdowns_set_agency before insert or update on public.analytics_breakdowns
  for each row execute function private.set_agency('analytics_accounts:account_id');

-- Who may read a client's numbers: the studio's managers and editors who work with the client,
-- and the client. The studio's own pages (no client): its managers and editors.
create function private.can_see_analytics(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when cid is null then private.my_role() in ('admin', 'editor')
    else private.my_role() in ('admin', 'editor', 'client') and private.can_access_client(cid)
  end;
$$;
create function private.can_see_analytics_account(aid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.analytics_accounts a
    where a.id = aid and a.agency_id = private.my_agency_id() and private.can_see_analytics(a.client_id)
  );
$$;
revoke execute on function private.can_see_analytics(uuid), private.can_see_analytics_account(uuid) from public, anon;
grant execute on function private.can_see_analytics(uuid), private.can_see_analytics_account(uuid) to authenticated;

revoke all on public.analytics_connections, public.analytics_accounts, public.analytics_days,
  public.analytics_posts, public.analytics_breakdowns from anon;

alter table public.analytics_connections enable row level security;
alter table public.analytics_accounts enable row level security;
alter table public.analytics_days enable row level security;
alter table public.analytics_posts enable row level security;
alter table public.analytics_breakdowns enable row level security;

create policy "analytics_connections: own agency" on public.analytics_connections as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "analytics_accounts: own agency" on public.analytics_accounts as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "analytics_days: own agency" on public.analytics_days as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "analytics_posts: own agency" on public.analytics_posts as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "analytics_breakdowns: own agency" on public.analytics_breakdowns as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

-- Everything is written by the server (the provider's keys never leave it); people only read,
-- and never the connections themselves.
create policy "analytics_accounts: read" on public.analytics_accounts for select to authenticated
  using (private.can_see_analytics(client_id));
create policy "analytics_days: read" on public.analytics_days for select to authenticated
  using (private.can_see_analytics_account(account_id));
create policy "analytics_posts: read" on public.analytics_posts for select to authenticated
  using (private.can_see_analytics_account(account_id));
create policy "analytics_breakdowns: read" on public.analytics_breakdowns for select to authenticated
  using (private.can_see_analytics_account(account_id));

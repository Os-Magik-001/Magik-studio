-- Clients put their card on file, and the studio charges its invoices to it. Each studio links its
-- own Stripe account once; the money goes straight there. Card numbers are typed on Stripe's page
-- and never reach this database: it keeps the brand, the last four digits and the expiry date.

-- The studio's Stripe account. The keys are stored encrypted by the server, and no policy lets a
-- signed-in person read this table.
create table public.stripe_links (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  secret_key text not null,
  -- false: Stripe's test mode, where no real money moves.
  live boolean not null,
  account_name text check (account_name is null or length(account_name) <= 200),
  -- Made by the app at Stripe: where it tells the app how a payment went.
  webhook_id text,
  webhook_secret text,
  -- A new client is asked for their card before the rest of their setup.
  card_required boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index stripe_links_updated_by_idx on public.stripe_links (updated_by);
create trigger stripe_links_set_agency before insert or update on public.stripe_links
  for each row execute function private.set_agency('profiles:updated_by');
create trigger stripe_links_touch_updated_at before update on public.stripe_links
  for each row execute function private.touch_updated_at();

-- A client's card, with what they agreed to. Stripe knows them as customer_id. One per mode: a
-- card typed while trying Stripe out never takes the place of a real one.
create table public.client_cards (
  client_id uuid not null references public.clients (id) on delete cascade,
  live boolean not null,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  -- When a manager asked for it.
  asked_at timestamptz,
  customer_id text,
  payment_method_id text,
  brand text check (brand is null or length(brand) <= 40),
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  exp_month smallint check (exp_month is null or exp_month between 1 and 12),
  exp_year smallint check (exp_year is null or exp_year between 2000 and 2100),
  added_at timestamptz,
  -- The words they accepted before giving it, who, when and from where.
  agreed_text text check (agreed_text is null or length(agreed_text) <= 1000),
  agreed_name text check (agreed_name is null or length(agreed_name) <= 200),
  agreed_by uuid references public.profiles (id) on delete set null,
  agreed_at timestamptz,
  agreed_ip text check (agreed_ip is null or length(agreed_ip) <= 60),
  -- Their pack, charged each month at the price a manager saw when turning it on: a pack whose
  -- price changes later doesn't change what this client pays.
  monthly boolean not null default false,
  monthly_pack_id uuid references public.packs (id) on delete set null,
  monthly_cents integer check (monthly_cents is null or monthly_cents > 0),
  monthly_day smallint check (monthly_day is null or monthly_day between 1 and 31),
  next_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, live),
  constraint client_cards_whole check (payment_method_id is null or (customer_id is not null and last4 is not null and added_at is not null and agreed_at is not null)),
  constraint client_cards_monthly check (not monthly or (live and payment_method_id is not null and monthly_cents is not null and monthly_day is not null and next_on is not null))
);
create index client_cards_agency_idx on public.client_cards (agency_id);
create index client_cards_due_idx on public.client_cards (next_on) where monthly;
create index client_cards_agreed_by_idx on public.client_cards (agreed_by);
create index client_cards_monthly_pack_idx on public.client_cards (monthly_pack_id);
create trigger client_cards_set_agency before insert or update on public.client_cards
  for each row execute function private.set_agency('clients:client_id', 'profiles:agreed_by', 'packs:monthly_pack_id');
create trigger client_cards_touch_updated_at before update on public.client_cards
  for each row execute function private.touch_updated_at();

-- Each time an invoice is charged. The row is written before Stripe is asked, and its id goes with
-- the request: asked twice, Stripe charges once.
create table public.card_charges (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  -- card: the studio charged the card on file. page: the client pays on Stripe's page.
  way text not null check (way in ('card', 'page')),
  status text not null default 'open' check (status in ('open', 'paid', 'failed', 'cancelled', 'refunded')),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null,
  live boolean not null,
  customer_id text not null,
  payment_method_id text,
  intent_id text,
  session_id text,
  -- Why it failed, as Stripe names it.
  problem text check (problem is null or length(problem) <= 80),
  started_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  constraint card_charges_card check (way <> 'card' or payment_method_id is not null)
);
-- One invoice is charged once: a second charge can't start while one is open, or once one is paid.
create unique index card_charges_once_idx on public.card_charges (invoice_id) where status = 'open' or (status = 'paid' and live);
create index card_charges_invoice_idx on public.card_charges (invoice_id, created_at desc);
create index card_charges_client_idx on public.card_charges (client_id, created_at desc);
create index card_charges_open_idx on public.card_charges (agency_id, created_at) where status = 'open';
create index card_charges_intent_idx on public.card_charges (intent_id) where intent_id is not null;
create index card_charges_started_by_idx on public.card_charges (started_by);
create trigger card_charges_set_agency before insert or update on public.card_charges
  for each row execute function private.set_agency('clients:client_id', 'invoices:invoice_id', 'profiles:started_by');

-- The month an automatic invoice is for: made once, however often the timer runs.
alter table public.invoices add column period_on date;
create unique index invoices_period_idx on public.invoices (client_id, period_on) where period_on is not null and status <> 'void';

-- A client whose card isn't asked for in their setup (they said later, or the studio did).
alter table public.onboardings add column card_skipped_at timestamptz;

-- Read and written by the server only, after it has checked who asks.
revoke all on public.stripe_links, public.client_cards, public.card_charges from anon;
alter table public.stripe_links enable row level security;
alter table public.client_cards enable row level security;
alter table public.card_charges enable row level security;
create policy "stripe_links: own agency" on public.stripe_links as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "client_cards: own agency" on public.client_cards as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));
create policy "card_charges: own agency" on public.card_charges as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

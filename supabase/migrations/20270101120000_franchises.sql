-- Franchises: agencies that work under the first agency's name. Each keeps its own people, clients
-- and invoices behind the same walls as any other agency; the first agency hands it clients, sees
-- what it does and takes a share of what it is paid.

create table public.franchises (
  agency_id uuid primary key references public.agencies (id) on delete restrict,
  status text not null default 'setup' check (status in ('setup', 'active', 'ended')),
  city text check (city is null or length(city) <= 80),
  contact_name text check (contact_name is null or length(contact_name) <= 120),
  email text check (email is null or length(email) <= 200),
  phone text check (phone is null or length(phone) <= 40),
  language text not null default 'fr' check (language in ('fr', 'en')),
  -- The first agency's share, in percent of what clients pay, before taxes.
  share numeric(5, 2) not null default 30 check (share >= 0 and share <= 100),
  -- The share is taken on what is paid from this day on.
  starts_on date,
  launched_at timestamptz,
  -- Its last day, once it stops being a franchise: the share stops there.
  ended_on date,
  notes text check (notes is null or length(notes) <= 4000),
  -- The franchise contract: signed by the franchise when it opens its account, or on paper.
  contract_path text,
  contract_name text check (contract_name is null or length(contract_name) <= 200),
  signed_name text check (signed_name is null or length(signed_name) <= 120),
  signed_at timestamptz,
  signed_by uuid references public.profiles (id) on delete set null,
  signed_ip text check (signed_ip is null or length(signed_ip) <= 60),
  signed_outside boolean not null default false,
  -- When its address was last seen answering as this franchise.
  online_at timestamptz,
  -- The link that opens its first manager's account. Only its hash is kept.
  link_hash text unique,
  link_expires_at timestamptz,
  link_sent_at timestamptz,
  link_opened_at timestamptz,
  link_used_at timestamptz,
  -- Steps the franchise put off.
  payments_skipped_at timestamptz,
  team_skipped_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint franchises_launched check (status <> 'active' or (starts_on is not null and launched_at is not null))
);
create index franchises_signed_by_idx on public.franchises (signed_by);
create index franchises_created_by_idx on public.franchises (created_by);
create trigger franchises_touch_updated_at before update on public.franchises
  for each row execute function private.touch_updated_at();

-- What a franchise owes for a month that is over. The share and the taxes are the ones of the day
-- it was made: changing them later doesn't change it.
create table public.franchise_statements (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.franchises (agency_id) on delete restrict,
  month date not null check (extract(day from month) = 1),
  currency text not null,
  received_cents bigint not null,
  share numeric(5, 2) not null,
  share_cents bigint not null,
  taxes jsonb not null default '[]' check (jsonb_typeof(taxes) = 'array'),
  total_cents bigint not null,
  due_on date not null,
  -- The franchise says it paid, then the first agency says it was received.
  sent_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (agency_id, month, currency)
);
create index franchise_statements_unpaid_idx on public.franchise_statements (due_on) where paid_at is null;

-- The payments a statement counts, so none is counted twice. One given back later is taken off
-- the next statement: a line below zero.
create table public.franchise_lines (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.franchise_statements (id) on delete cascade,
  agency_id uuid not null references public.franchises (agency_id) on delete restrict,
  invoice_id uuid references public.invoices (id) on delete set null,
  number text not null,
  client text not null,
  paid_on date not null,
  amount_cents bigint not null
);
create index franchise_lines_statement_idx on public.franchise_lines (statement_id);
create index franchise_lines_agency_idx on public.franchise_lines (agency_id);
create index franchise_lines_invoice_idx on public.franchise_lines (invoice_id);

-- Read and written by the server only, after it has checked who asks.
revoke all on public.franchises, public.franchise_statements, public.franchise_lines from anon, authenticated;
alter table public.franchises enable row level security;
alter table public.franchise_statements enable row level security;
alter table public.franchise_lines enable row level security;

-- An agency's access on hold: none of its people get in until it is lifted.
alter table public.agencies add column paused_at timestamptz;

-- A client another agency handed over, and when.
alter table public.clients add column from_agency_id uuid references public.agencies (id) on delete set null;
alter table public.clients add column given_at timestamptz;
create index clients_from_agency_idx on public.clients (from_agency_id) where from_agency_id is not null;

-- A client can owe two agencies, and give each of them a card.
alter table public.client_cards drop constraint client_cards_pkey;
alter table public.client_cards add primary key (agency_id, client_id, live);
create index client_cards_client_idx on public.client_cards (client_id);
drop index public.client_cards_agency_idx;
drop index public.invoices_period_idx;
create unique index invoices_period_idx on public.invoices (agency_id, client_id, period_on) where period_on is not null and status <> 'void';

-- ---------------------------------------------------------------- the share

-- What each of an agency's invoices still adds to its share (or takes back from it): what was paid
-- from the first day of the franchise until `p_until`, less what earlier statements counted.
create function public.franchise_owed(p_agency uuid, p_until timestamptz)
returns table (invoice_id uuid, number text, client text, paid_on date, currency text, amount_cents bigint)
language sql stable security definer set search_path = '' as $$
  with f as (
    select (starts_on::timestamp at time zone 'America/Toronto') as starts,
      least(p_until, ((ended_on + 1)::timestamp at time zone 'America/Toronto')) as ends
    from public.franchises where agency_id = p_agency and starts_on is not null
  ), counted as (
    select l.invoice_id, sum(l.amount_cents) as cents
    from public.franchise_lines l where l.agency_id = p_agency and l.invoice_id is not null group by 1
  ), owed as (
    select i.id, i.number, coalesce(c.name, i.bill_to ->> 'name', '') as client, i.currency,
      coalesce(i.paid_at, i.created_at) as paid_at,
      case when i.status = 'paid' and i.paid_at >= f.starts and i.paid_at < f.ends
        -- Given back by card since it was paid.
        and not exists (select 1 from public.card_charges r where r.invoice_id = i.id and r.live and r.status = 'refunded' and r.done_at >= i.paid_at)
        then i.subtotal_cents else 0 end as cents,
      coalesce(k.cents, 0) as already
    from public.invoices i
    cross join f
    left join counted k on k.invoice_id = i.id
    left join public.clients c on c.id = i.client_id
    where i.agency_id = p_agency and (i.status = 'paid' or k.cents <> 0)
  )
  select id, number, client, (paid_at at time zone 'America/Toronto')::date, currency, cents - already
  from owed where cents <> already;
$$;

-- Closes a month: one statement per currency, with its lines. Done once, whoever asks and however
-- often; what comes in late goes to the next month. Gives back the statements made.
create function public.close_franchise_month(p_agency uuid, p_month date)
returns setof public.franchise_statements
language plpgsql security definer set search_path = '' as $$
declare
  f public.franchises;
  ends timestamptz := ((p_month + interval '1 month')::timestamp at time zone 'America/Toronto');
  rates jsonb;
  made public.franchise_statements;
  sums record;
  cut bigint;
  tax jsonb;
begin
  if p_month <> date_trunc('month', p_month)::date or ends > now() then
    raise exception 'This month is not over.';
  end if;
  -- One at a time for a franchise: a second caller waits, then finds the month closed.
  select * into f from public.franchises where agency_id = p_agency for update;
  if not found or f.starts_on is null or f.starts_on >= (p_month + interval '1 month')::date then return; end if;
  if exists (select 1 from public.franchise_statements where agency_id = p_agency and month >= p_month) then return; end if;
  -- The first agency's own taxes: the share is something it sells.
  select s.taxes into rates from public.studio_settings s join public.agencies a on a.id = s.agency_id where a.slug = 'magik';

  for sums in select o.currency, sum(o.amount_cents)::bigint as cents from public.franchise_owed(p_agency, ends) o group by o.currency loop
    -- Nothing came in, or less than was given back: it waits for the next month.
    continue when sums.cents <= 0;
    cut := round(sums.cents * f.share / 100);
    select coalesce(jsonb_agg(t || jsonb_build_object('amount_cents', round(cut * (t ->> 'rate')::numeric / 100)::bigint)), '[]') into tax
    from jsonb_array_elements(coalesce(rates, '[]')) t
    where coalesce(t ->> 'name', '') <> '' and (t ->> 'rate') ~ '^[0-9]+(\.[0-9]+)?$';
    insert into public.franchise_statements (agency_id, month, currency, received_cents, share, share_cents, taxes, total_cents, due_on)
    values (p_agency, p_month, sums.currency, sums.cents, f.share, cut, tax,
      cut + coalesce((select sum((t ->> 'amount_cents')::bigint) from jsonb_array_elements(tax) t), 0),
      -- The 15th of the next month, or two weeks from today when the month is closed late.
      greatest((p_month + interval '1 month' + interval '14 days')::date, (now() at time zone 'America/Toronto')::date + 14))
    returning * into made;
    insert into public.franchise_lines (statement_id, agency_id, invoice_id, number, client, paid_on, amount_cents)
    select made.id, p_agency, o.invoice_id, o.number, o.client, o.paid_on, o.amount_cents
    from public.franchise_owed(p_agency, ends) o where o.currency = sums.currency;
    return next made;
  end loop;
end;
$$;

-- What agencies were paid, month by month: before taxes, without what was given back.
create function public.franchise_months(p_agencies uuid[], p_from date)
returns table (agency_id uuid, month date, currency text, received_cents bigint, payments bigint)
language sql stable security definer set search_path = '' as $$
  select i.agency_id, date_trunc('month', i.paid_at at time zone 'America/Toronto')::date, i.currency, sum(i.subtotal_cents)::bigint, count(*)
  from public.invoices i
  where i.agency_id = any (p_agencies) and i.status = 'paid' and i.paid_at >= (p_from::timestamp at time zone 'America/Toronto')
    and not exists (select 1 from public.card_charges r where r.invoice_id = i.id and r.live and r.status = 'refunded' and r.done_at >= i.paid_at)
  group by 1, 2, 3;
$$;

-- Where agencies stand: their clients, videos and people, and what they have set up.
create function public.franchise_figures(p_agencies uuid[])
returns table (agency_id uuid, clients bigint, given bigint, videos_open bigint, videos_out bigint, people bigint, managers bigint, packs bigint, business boolean, payments boolean, seen_at timestamptz, moved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id,
    (select count(*) from public.clients c where c.agency_id = a.id),
    (select count(*) from public.clients c where c.agency_id = a.id and c.from_agency_id is not null),
    (select count(*) from public.videos v where v.agency_id = a.id and v.status <> 'delivered'),
    (select count(distinct n.video_id) from public.versions n where n.agency_id = a.id and n.status = 'approved'
      and n.decided_at >= (date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto')),
    (select count(*) from public.profiles p where p.agency_id = a.id and p.role <> 'client' and p.paused_at is null),
    (select count(*) from public.profiles p where p.agency_id = a.id and p.role = 'admin' and p.paused_at is null),
    (select count(*) from public.packs k where k.agency_id = a.id and k.active),
    exists (select 1 from public.studio_settings s where s.agency_id = a.id and trim(coalesce(s.address, '')) <> '' and trim(coalesce(s.email, '')) <> ''),
    exists (select 1 from public.stripe_links l where l.agency_id = a.id),
    (select max(greatest(u.last_sign_in_at, (select max(s.updated_at) from auth.sessions s where s.user_id = u.id)))
      from public.profiles p join auth.users u on u.id = p.id where p.agency_id = a.id and p.role <> 'client'),
    greatest((select max(v.updated_at) from public.videos v where v.agency_id = a.id),
      (select max(c.created_at) from public.clients c where c.agency_id = a.id),
      (select max(i.created_at) from public.invoices i where i.agency_id = a.id))
  from public.agencies a where a.id = any (p_agencies);
$$;

-- ---------------------------------------------------------------- when people were last in

create function public.last_seen(p_agencies uuid[])
returns table (user_id uuid, agency_id uuid, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.agency_id, greatest(u.last_sign_in_at, (select max(s.updated_at) from auth.sessions s where s.user_id = p.id))
  from public.profiles p join auth.users u on u.id = p.id
  where p.agency_id = any (p_agencies);
$$;

-- ---------------------------------------------------------------- handing over a client

-- A row never changes agency, with one exception: public.move_client(), below, which says so for
-- the length of its own transaction.
create or replace function private.set_agency() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fresh jsonb := to_jsonb(new);
  before jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  ref text;
  tbl text;
  col text;
  val text;
  found uuid;
  hit boolean;
  decided boolean := false;
begin
  if tg_op = 'UPDATE' then
    if current_setting('private.moving', true) = 'on' then
      return new;
    end if;
    new.agency_id := old.agency_id;
  end if;
  foreach ref in array coalesce(tg_argv, array[]::text[]) loop
    tbl := split_part(rtrim(ref, '!'), ':', 1);
    col := split_part(rtrim(ref, '!'), ':', 2);
    val := fresh ->> col;
    continue when val is null;
    continue when tg_op = 'UPDATE' and val is not distinct from (before ->> col);
    execute format('select agency_id, true from public.%I where id = $1', tbl) into found, hit using val::uuid;
    continue when hit is not true;
    if tg_op = 'INSERT' and not decided and new.agency_id is null and (found is not null or ref like '%!') then
      new.agency_id := found;
      decided := true;
    elsif found is not null and new.agency_id is distinct from found then
      raise exception 'This % row points to a % of another agency.', tg_table_name, tbl using errcode = '42501';
    elsif found is not null then
      decided := true;
    elsif ref like '%!' and tg_op = 'INSERT' and not decided then
      new.agency_id := null;
      decided := true;
    end if;
  end loop;
  if tg_op = 'INSERT' and not decided and new.agency_id is null then
    new.agency_id := private.my_agency_id();
  end if;
  return new;
end;
$$;

-- Moves a client and their whole folder between the first agency and one of its franchises: their
-- sign-ins, brand, videos, scripts, footage, edits, pages and calls. What was sold stays with the
-- agency that sold it: invoices, contracts, the card and its charges, the leads, the referrals.
--
-- scripts/agency-walls.mjs checks that every table reached from a client is dealt with here.
create function public.move_client(p_client uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p_from uuid;
  first_agency uuid := (select id from public.agencies where slug = 'magik');
  people uuid[];
  vids uuid[];
  vers uuid[];
  films uuid[];
  links uuid[];
  pages uuid[];
  events uuid[];
begin
  select agency_id into p_from from public.clients where id = p_client for update;
  if not found then raise exception 'gone' using errcode = 'P0002'; end if;
  if p_from = p_to then return; end if;
  if not ((p_from = first_agency and exists (select 1 from public.franchises where agency_id = p_to and status <> 'ended'))
    or (p_to = first_agency and exists (select 1 from public.franchises where agency_id = p_from))) then
    raise exception 'A client only moves between the first agency and its franchises.' using errcode = '42501';
  end if;

  people := array(select id from public.profiles where client_id = p_client);
  vids := array(select id from public.videos where client_id = p_client for update);
  vers := array(select id from public.versions where video_id = any (vids));
  films := array(select id from public.film_sessions where client_id = p_client);
  links := array(select id from public.analytics_connections where client_id = p_client);
  pages := array(select id from public.analytics_accounts where connection_id = any (links));
  events := array(select id from public.calendar_events where owner_id = any (people));

  -- Something is being made for them, or they are paying: later.
  if exists (select 1 from public.edit_jobs where video_id = any (vids) and status in ('queued', 'running'))
    or exists (select 1 from public.agent_runs where (client_id = p_client or video_id = any (vids)) and status in ('queued', 'running'))
    or exists (select 1 from public.thumbnail_jobs where video_id = any (vids) and status in ('queued', 'running'))
    or exists (select 1 from public.reference_videos where client_id = p_client and status in ('queued', 'running'))
    or exists (select 1 from public.trend_reports where client_id = p_client and status in ('queued', 'running'))
    or exists (select 1 from public.client_logos where client_id = p_client and status = 'working' and started_at > now() - interval '15 minutes')
    or exists (select 1 from public.card_charges where client_id = p_client and status = 'open' and way = 'card') then
    raise exception 'busy' using errcode = 'P0003';
  end if;

  perform set_config('private.moving', 'on', true);

  update public.clients set agency_id = p_to, seller_id = null,
    -- The same pack at the other agency, when it sells one of that name.
    pack_id = (select n.id from public.packs n join public.packs o on lower(o.name) = lower(n.name) where o.id = clients.pack_id and n.agency_id = p_to and n.active order by n.sort limit 1),
    from_agency_id = case when p_to = first_agency then null else p_from end,
    given_at = case when p_to = first_agency then null else now() end
  where id = p_client;
  update public.profiles set agency_id = p_to where id = any (people);

  -- The brand and the setup.
  update public.brand_kits set agency_id = p_to where client_id = p_client;
  update public.brand_questionnaires set agency_id = p_to where client_id = p_client;
  update public.brand_strategies set agency_id = p_to where client_id = p_client;
  update public.onboardings set agency_id = p_to, card_skipped_at = null where client_id = p_client;
  update public.client_inspirations set agency_id = p_to where client_id = p_client;
  update public.client_logos set agency_id = p_to where client_id = p_client;
  update public.logo_requests set agency_id = p_to where client_id = p_client;
  update public.reference_videos set agency_id = p_to, library_id = null where client_id = p_client;
  update public.trend_reports set agency_id = p_to where client_id = p_client;
  delete from public.client_team where client_id = p_client;
  -- A link that opens an account at the address they leave.
  update public.client_invites set revoked_at = now() where client_id = p_client and used_at is null and revoked_at is null;

  -- The videos. Whoever edits and films them works at the other agency now.
  update public.videos set agency_id = p_to, editor_id = null, videographer_id = null where id = any (vids);
  update public.scripts set agency_id = p_to where video_id = any (vids);
  update public.script_revisions set agency_id = p_to where video_id = any (vids);
  update public.shoots set agency_id = p_to where video_id = any (vids);
  update public.footage set agency_id = p_to where video_id = any (vids);
  update public.versions set agency_id = p_to where id = any (vers);
  update public.comments set agency_id = p_to where version_id = any (vers);
  update public.edit_jobs set agency_id = p_to where video_id = any (vids);
  update public.thumbnail_jobs set agency_id = p_to where video_id = any (vids);
  update public.thumbnails set agency_id = p_to where video_id = any (vids);
  update public.agent_runs set agency_id = p_to where client_id = p_client or video_id = any (vids);
  update public.film_sessions set agency_id = p_to where id = any (films);
  update public.film_takes set agency_id = p_to where session_id = any (films);

  -- The pages they connected themselves. The ones read through the agency's own sign-in can't
  -- follow: they stop being this client's.
  update public.analytics_connections set agency_id = p_to where id = any (links);
  update public.analytics_accounts set agency_id = p_to where id = any (pages);
  update public.analytics_days set agency_id = p_to where account_id = any (pages);
  -- Their kept pictures sit in the agency's own folder; the app copies the files first.
  update public.analytics_posts set agency_id = p_to,
    picture_path = regexp_replace(picture_path, '^' || p_from::text || '/', p_to::text || '/')
  where account_id = any (pages);
  update public.analytics_breakdowns set agency_id = p_to where account_id = any (pages);
  update public.analytics_accounts set client_id = null, active = false where client_id = p_client and not (id = any (pages));
  update public.lead_sources set client_id = null where client_id = p_client;

  -- Their calls with the client service; the recordings stay with the phone line that made them.
  update public.support_requests set agency_id = p_to where client_id = p_client;
  update public.support_calls set agency_id = p_to, phone_call_id = null where client_id = p_client;

  -- Their own calendar and notices.
  update public.calendar_feeds set agency_id = p_to where user_id = any (people);
  update public.calendar_google set agency_id = p_to where user_id = any (people);
  update public.calendar_google_items set agency_id = p_to where user_id = any (people);
  delete from public.calendar_attendees where (event_id = any (events)) <> (user_id = any (people));
  update public.calendar_attendees set agency_id = p_to where event_id = any (events);
  update public.calendar_events set agency_id = p_to where id = any (events);
  update public.notifications set agency_id = p_to where user_id = any (people);

  -- The agency they leave stops charging their card each month.
  update public.client_cards set monthly = false, next_on = null where client_id = p_client and monthly;

  perform set_config('private.moving', '', true);
end;
$$;

-- Who gave a client is written by the hand-over only: a franchise's manager can't erase it, or
-- write it, on a row they may otherwise edit. Runs as the person asking, to know who that is.
create function private.keep_given() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.from_agency_id := case when tg_op = 'UPDATE' then old.from_agency_id end;
    new.given_at := case when tg_op = 'UPDATE' then old.given_at end;
  end if;
  return new;
end;
$$;
create trigger clients_keep_given before insert or update on public.clients
  for each row execute function private.keep_given();

-- Deleting a client deletes what hangs from them: not what another agency sold them.
create function private.keep_sold() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.invoices where client_id = old.id and agency_id <> old.agency_id)
    or exists (select 1 from public.contracts where client_id = old.id and agency_id <> old.agency_id) then
    raise exception 'Another agency has invoices or contracts for this client.' using errcode = '23503';
  end if;
  return old;
end;
$$;
create trigger clients_keep_sold before delete on public.clients
  for each row execute function private.keep_sold();

-- For the server only.
revoke execute on function public.franchise_owed(uuid, timestamptz), public.close_franchise_month(uuid, date), public.franchise_months(uuid[], date), public.franchise_figures(uuid[]), public.last_seen(uuid[]), public.move_client(uuid, uuid) from public, anon, authenticated;
grant execute on function public.franchise_owed(uuid, timestamptz), public.close_franchise_month(uuid, date), public.franchise_months(uuid[], date), public.franchise_figures(uuid[]), public.last_seen(uuid[]), public.move_client(uuid, uuid) to service_role;

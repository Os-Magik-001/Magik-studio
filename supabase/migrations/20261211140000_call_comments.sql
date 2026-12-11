-- Comments on a seller's call: the studio manager's feedback, and the seller's answers. Read
-- and written by the server only, after it has checked who asks (the manager, or the seller
-- who made the call).
create table public.lead_call_comments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  call_id uuid not null references public.lead_calls (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index lead_call_comments_call_idx on public.lead_call_comments (call_id, created_at);
create index lead_call_comments_author_idx on public.lead_call_comments (author_id);
create index lead_call_comments_agency_idx on public.lead_call_comments (agency_id);
create trigger lead_call_comments_set_agency before insert or update on public.lead_call_comments
  for each row execute function private.set_agency('lead_calls:call_id', 'profiles:author_id');

revoke all on public.lead_call_comments from anon;
alter table public.lead_call_comments enable row level security;
create policy "lead_call_comments: own agency" on public.lead_call_comments as restrictive for all to authenticated
  using (agency_id = (select private.my_agency_id()))
  with check (agency_id = (select private.my_agency_id()));

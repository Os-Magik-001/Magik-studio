-- A table with nothing to go by (packs: no parent row) calls private.set_agency() with no
-- arguments. Postgres then hands the trigger no argument list at all, and looping over it
-- stopped every insert and update on packs ("FOREACH expression must not be null"): a pack
-- could no longer be created, edited or archived, in any agency. The loop now runs over an
-- empty list instead. Nothing else in the function changes.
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

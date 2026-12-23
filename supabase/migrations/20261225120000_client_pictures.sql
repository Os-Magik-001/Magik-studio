-- Clients: their Instagram profile picture, copied so it keeps showing (Instagram's own links
-- stop working after a few days).
-- picture_handle: the account it comes from. picture_at: when the copy was made (null: none).
-- picture_asked_at: still to be fetched by the edit engine, since when.
-- The file's place is worked out from the ids, in the private "posts" bucket
-- (<agency id>/clients/<client id>), never written here: a row can't point at another file.
alter table public.clients
  add column picture_handle text check (picture_handle ~ '^[a-z0-9._]{1,30}$'),
  add column picture_at timestamptz,
  add column picture_asked_at timestamptz;

create index clients_picture_asked_idx on public.clients (picture_asked_at) where picture_asked_at is not null;

-- The clients whose Instagram is already known: fetched as soon as the engine sees them.
update public.clients c
set picture_handle = h.handle, picture_asked_at = now()
from (select id, substring(lower(trim(instagram)) from '^(?:(?:https?://)?(?:www\.)?instagram\.com/|@)?([a-z0-9._]{1,30})/?(?:\?.*)?$') as handle from public.clients) h
where h.id = c.id and h.handle is not null;

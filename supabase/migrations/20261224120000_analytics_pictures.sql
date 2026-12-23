-- Analytics: a post's picture is kept, and so is how its numbers grew.
-- Meta's links to pictures stop working after a few days, so the picture is copied here when the
-- post is read. history: one entry a day, {"d": "2026-12-24", "v": views, "r": reach,
-- "i": interactions}, oldest first: Meta only gives a post's total so far.
alter table public.analytics_posts
  add column picture_path text,
  add column history jsonb not null default '[]';

-- The posts whose picture is still to copy.
create index analytics_posts_picture_todo_idx on public.analytics_posts (account_id, posted_at desc)
  where picture_path is null and thumbnail_url is not null;

-- Private: only the server writes, and it hands out signed links after its own access check.
-- Paths: <agency id>/<page id>/<post id>.<ext>, and <agency id>/<page id>/profile for the page's.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

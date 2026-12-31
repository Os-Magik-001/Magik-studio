-- What the team chose for a video before launching its edit (length, graphics, captions, rhythm,
-- joins, music, what to open on, show and avoid). Read by the edit engine; null = its own call.
alter table public.videos add column if not exists edit_wishes jsonb;
comment on column public.videos.edit_wishes is 'Launch choices for the edit engine (src/lib/edit-wishes.ts)';

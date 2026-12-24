-- The example of Analytics is no longer stored: it is worked out while someone looks at it. The
-- ones saved before go away, with everything kept for them (pages, days, posts and lists follow
-- their sign-in), and a sign-in is always a real one.

delete from public.analytics_connections where provider = 'sample';

alter table public.analytics_connections drop constraint analytics_connections_provider_check;
alter table public.analytics_connections add constraint analytics_connections_provider_check check (provider in ('meta', 'google'));

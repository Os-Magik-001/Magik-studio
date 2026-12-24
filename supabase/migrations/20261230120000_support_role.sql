-- Client service has its own access: someone who calls the clients, and sees nothing else of the
-- studio. On its own so the new value is committed before any policy compares against it.
alter type public.user_role add value if not exists 'support';

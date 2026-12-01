-- The engine's built-in sound libraries (FreePD, Incompetech, Mixkit, its own effects) are the
-- engine's, not one studio's: it keeps one row for each, and which of them a studio may use is
-- agencies.sound_sets. When every row was given an agency they all went to the first one, so
-- another studio's Sound page listed nothing. They become shared rows (no agency), which every
-- studio can read; the page shows each studio the ones in its sound sets. A studio's own Google
-- Drive libraries are untouched. The trigger keeps a row in its agency, so it steps aside for
-- this one change.
alter table public.sound_libraries disable trigger sound_libraries_set_agency;
update public.sound_libraries set agency_id = null where source = 'builtin';
alter table public.sound_libraries enable trigger sound_libraries_set_agency;

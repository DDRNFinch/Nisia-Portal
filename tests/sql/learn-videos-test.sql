-- Who can watch what. Run by learn-videos-run.sh, on a local stand-in database.
\set ON_ERROR_STOP 1
insert into public.organisations (id, name) values ('00000000-0000-0000-0000-00000000000a', 'College A'), ('00000000-0000-0000-0000-00000000000b', 'College B');
insert into public.organisation_members (id, organisation_id, user_id, active) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', true),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', true),
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000c', false),
  ('20000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000d', true);
insert into public.learners (organisation_id, organisation_member_id) values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c');
insert into public.learning_lessons (id, organisation_id, title, status, published_at) values
  ('30000000-0000-0000-0000-000000000001', null, 'Shared', 'published', now()),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Only A', 'published', now()),
  ('30000000-0000-0000-0000-000000000003', null, 'Shared draft', 'draft', null),
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 'A in review', 'review', null),
  ('30000000-0000-0000-0000-000000000005', null, 'Archived', 'archived', now()),
  ('30000000-0000-0000-0000-000000000006', null, 'No video yet', 'published', now());
insert into public.learning_media (lesson_id, kind, storage_path) select id, 'video', id || '/video.mp4' from public.learning_lessons where title <> 'No video yet';
insert into storage.objects (bucket_id, name) select 'lessons', storage_path from public.learning_media;
insert into storage.objects (bucket_id, name) values ('lessons', 'stray/file.mp4'), ('evidence', '30000000-0000-0000-0000-000000000001/video.mp4');
insert into public.learning_lesson_requirements select '30000000-0000-0000-0000-000000000001', r.id from public.requirements r
  join public.qualification_versions v on v.id = r.version_id join public.qualifications q on q.id = v.qualification_id where q.code = 'ST0095' and r.code in ('K1', 'S1');

create function pg_temp.eq(what text, got text, want text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FAILED %: got %, wanted %', what, got, want; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.titles() returns text language sql as $$ select string_agg(x->>'title', ',' order by x->>'title') from jsonb_array_elements(public.evia_watch_feed()) x $$;
create function pg_temp.files() returns bigint language sql as $$ select count(*) from storage.objects $$;
create function pg_temp.refused(q text) returns text language plpgsql as $$ begin execute q; return 'allowed'; exception when others then return 'refused'; end $$;

set role anon; select set_config('test.uid', '', false);
select pg_temp.eq('not connected: shared published lessons only', pg_temp.titles(), 'Shared');
select pg_temp.eq('not connected: only that lesson''s file', pg_temp.files()::text, '1');
select pg_temp.eq('not connected: can''t send watching', pg_temp.refused($$select public.evia_watch_sync('[]')$$), 'refused');
select pg_temp.eq('not connected: can''t read the lessons table', pg_temp.refused('select * from public.learning_lessons'), 'refused');
select pg_temp.eq('not connected: can''t upload', pg_temp.refused($$insert into storage.objects (bucket_id, name) values ('lessons', 'x')$$), 'refused');
select pg_temp.eq('KSBs come from the standards library', (select string_agg(k->>'standard' || ' ' || (k->>'version') || ' ' || (k->>'code'), ',' order by k->>'code') from jsonb_array_elements(public.evia_watch_feed()) x, jsonb_array_elements(x->'ksbs') k), 'ST0095 1.2 K1,ST0095 1.2 S1');

set role authenticated; select set_config('test.uid', '10000000-0000-0000-0000-00000000000a', false);
select pg_temp.eq('College A learner: shared and their own', pg_temp.titles(), 'Only A,Shared');
select pg_temp.eq('College A learner: two files', pg_temp.files()::text, '2');
select pg_temp.eq('sends two lessons; the draft is ignored', public.evia_watch_sync('[{"id":"30000000-0000-0000-0000-000000000001","starts":2,"secs":40,"far":80,"saved":true,"at":"2026-01-02T00:00:00Z"},{"id":"30000000-0000-0000-0000-000000000002","starts":1,"far":250,"at":"2026-01-02T00:00:00Z"},{"id":"30000000-0000-0000-0000-000000000003","starts":1}]')::text, '2');
select public.evia_watch_sync('[{"id":"30000000-0000-0000-0000-000000000001","starts":1,"secs":10,"far":20,"saved":false,"at":"2026-01-01T00:00:00Z"}]');
select pg_temp.eq('can''t read the watching table', pg_temp.refused('select * from public.learning_engagement'), 'refused');
select pg_temp.eq('can''t write the watching table', pg_temp.refused('delete from public.learning_engagement'), 'refused');
reset role;
select pg_temp.eq('an older phone never undoes newer work', (select starts || ',' || seconds || ',' || furthest || ',' || saved from public.learning_engagement where lesson_id = '30000000-0000-0000-0000-000000000001'), '2,40,80,true');
select pg_temp.eq('progress stops at 100', (select furthest::text from public.learning_engagement where lesson_id = '30000000-0000-0000-0000-000000000002'), '100');

set role authenticated; select set_config('test.uid', '10000000-0000-0000-0000-00000000000b', false);
select pg_temp.eq('College B learner: not College A''s', pg_temp.titles(), 'Shared');
select pg_temp.eq('College B learner: can''t send watching for College A''s lesson', public.evia_watch_sync('[{"id":"30000000-0000-0000-0000-000000000002","starts":1}]')::text, '0');
select set_config('test.uid', '10000000-0000-0000-0000-00000000000c', false);
select pg_temp.eq('left College A: shared only', pg_temp.titles(), 'Shared');
select set_config('test.uid', '10000000-0000-0000-0000-00000000000d', false);
select pg_temp.eq('College A staff can watch', pg_temp.titles(), 'Only A,Shared');
select pg_temp.eq('staff don''t send watching', pg_temp.refused($$select public.evia_watch_sync('[]')$$), 'refused');
reset role;
select pg_temp.eq('no KSB, evidence or enrolment is linked to watching', (select string_agg(distinct confrelid::regclass::text, ',' order by confrelid::regclass::text) from pg_constraint where conrelid = 'public.learning_engagement'::regclass and contype = 'f'), 'learning_lessons,organisation_members,organisations');

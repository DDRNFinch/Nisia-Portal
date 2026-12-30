-- Evia Learn: short video lessons in Evia's Learn tab. NOT YET RUN on the live project.
-- Only adds things: four tables, one private storage bucket with one read rule, and three functions.
--
--   learning_lessons               a lesson. organisation_id null: shared with everyone using Evia, connected to a college
--                                  or not. Otherwise it's that college's own.
--   learning_media                 its video, thumbnail and captions (files in the private "lessons" bucket)
--   learning_lesson_requirements   the KSBs it covers, from the standards library (requirements), so the standard and its
--                                  version come with them
--   learning_engagement            one row per learner and lesson: watched, liked, saved. Never a judgement on a KSB.
--
--   evia_watch_feed      the published lessons this phone may watch (no sign-in needed for shared ones)
--   evia_watch_sync      a connected learner's watching, likes and saves, sent up
--   evia_lesson_file_ok  whether this phone may open a file in the bucket (used by the storage rule). It's in public because
--                        phones that aren't signed in can't use the private schema; it only ever answers yes or no.
--
-- Adding and publishing lessons (Learn Studio) comes in stage 2. Until then only the database owner can.

create table if not exists public.learning_lessons (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  description text not null default '' check (length(description) <= 1000),
  subject text not null default 'course' check (subject in ('course', 'maths', 'english', 'edi')),
  course_codes text[] not null default '{}',       -- Evia's course codes (bricklayer, site...); empty: every course
  topic text check (length(topic) <= 200),         -- the course topic, as named in the course pack
  source text not null default 'uploaded' check (source in ('uploaded', 'animated')),
  source_note text check (length(source_note) <= 500),   -- where it came from, and that there's permission to use it
  transcript text,
  duration_seconds int check (duration_seconds between 1 and 600),
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (status <> 'published' or published_at is not null)
);
create index if not exists learning_lessons_feed on public.learning_lessons (published_at desc) where status = 'published';
create index if not exists learning_lessons_org on public.learning_lessons (organisation_id);

create table if not exists public.learning_media (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  kind text not null check (kind in ('video', 'thumbnail', 'captions')),
  storage_path text not null unique,               -- <lesson id>/<file>
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now(),
  unique (lesson_id, kind),
  check (starts_with(storage_path, lesson_id::text || '/'))
);

create table if not exists public.learning_lesson_requirements (
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  requirement_id uuid not null references public.requirements(id) on delete cascade,
  primary key (lesson_id, requirement_id)
);
create index if not exists learning_lesson_requirements_req on public.learning_lesson_requirements (requirement_id);

create table if not exists public.learning_engagement (
  lesson_id uuid not null references public.learning_lessons(id) on delete cascade,
  learner_member_id uuid not null references public.organisation_members(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  starts int not null default 0,
  seconds int not null default 0,
  furthest int not null default 0 check (furthest between 0 and 100),   -- how far through, in percent
  completed_at timestamptz,
  liked boolean not null default false,
  saved boolean not null default false,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (lesson_id, learner_member_id)
);
create index if not exists learning_engagement_member on public.learning_engagement (learner_member_id);
create index if not exists learning_engagement_org on public.learning_engagement (organisation_id, lesson_id);

-- Nobody reads or writes these tables directly: everything goes through the functions.
alter table public.learning_lessons enable row level security;
alter table public.learning_media enable row level security;
alter table public.learning_lesson_requirements enable row level security;
alter table public.learning_engagement enable row level security;
revoke all on public.learning_lessons, public.learning_media, public.learning_lesson_requirements, public.learning_engagement from anon, authenticated;

-- Published, and either shared or from a college this person is an active member of.
create or replace function private.lesson_watchable(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.learning_lessons l where l.id = p_lesson and l.status = 'published'
    and (l.organisation_id is null or private.current_member_id(l.organisation_id) is not null));
$$;
revoke all on function private.lesson_watchable(uuid) from public;

create or replace function public.evia_lesson_file_ok(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.learning_media m where m.storage_path = p_path and private.lesson_watchable(m.lesson_id));
$$;

create or replace function public.evia_watch_feed() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.published_at desc), '[]'::jsonb) from (
    select l.published_at, jsonb_build_object(
      'id', l.id, 'title', l.title, 'description', l.description, 'subject', l.subject, 'courses', to_jsonb(l.course_codes),
      'topic', l.topic, 'secs', l.duration_seconds, 'at', l.published_at, 'college', o.name, 'transcript', l.transcript,
      'video', v.storage_path, 'thumb', t.storage_path, 'captions', c.storage_path,
      'ksbs', coalesce((select jsonb_agg(jsonb_build_object('code', r.code, 'title', r.title,
          'standard', q.code, 'name', q.title, 'version', qv.version) order by q.code, r.position)
        from public.learning_lesson_requirements lr join public.requirements r on r.id = lr.requirement_id
        join public.qualification_versions qv on qv.id = r.version_id and qv.status = 'published'
        join public.qualifications q on q.id = qv.qualification_id where lr.lesson_id = l.id), '[]'::jsonb)) as j
    from public.learning_lessons l
    join public.learning_media v on v.lesson_id = l.id and v.kind = 'video'
    left join public.learning_media t on t.lesson_id = l.id and t.kind = 'thumbnail'
    left join public.learning_media c on c.lesson_id = l.id and c.kind = 'captions'
    left join public.organisations o on o.id = l.organisation_id
    where l.status = 'published' and private.lesson_watchable(l.id)
    order by l.published_at desc limit 300) x;
$$;

-- The phone sends its totals for each lesson (not additions), so sending the same thing twice changes nothing. Watching only
-- ever goes up; likes and saves follow whichever was changed last.
create or replace function public.evia_watch_sync(p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_member uuid; v_org uuid; n int;
begin
  select om.id, om.organisation_id into v_member, v_org from public.organisation_members om
    join public.learners l on l.organisation_member_id = om.id
    where om.user_id = auth.uid() and om.active limit 1;
  if v_member is null then raise exception 'Connect Evia to your college first.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 300 then raise exception 'That’s too much to send at once.'; end if;
  insert into public.learning_engagement as e (lesson_id, learner_member_id, organisation_id, starts, seconds, furthest, completed_at, liked, saved, first_at, last_at)
  select distinct on (i.id) i.id, v_member, v_org, least(greatest(coalesce(i.starts, 0), 0), 100000), least(greatest(coalesce(i.secs, 0), 0), 1000000),
    least(greatest(coalesce(i.far, 0), 0), 100), least(i.done, now()), coalesce(i.liked, false), coalesce(i.saved, false),
    least(coalesce(i.first, i.at, now()), now()), least(coalesce(i.at, now()), now())
  from jsonb_to_recordset(p_items) as i(id uuid, starts int, secs int, far int, done timestamptz, liked boolean, saved boolean, first timestamptz, at timestamptz)
  where private.lesson_watchable(i.id)
  order by i.id, i.at desc nulls last
  on conflict (lesson_id, learner_member_id) do update set
    starts = greatest(e.starts, excluded.starts), seconds = greatest(e.seconds, excluded.seconds), furthest = greatest(e.furthest, excluded.furthest),
    completed_at = least(e.completed_at, excluded.completed_at),
    liked = case when excluded.last_at >= e.last_at then excluded.liked else e.liked end,
    saved = case when excluded.last_at >= e.last_at then excluded.saved else e.saved end,
    first_at = least(e.first_at, excluded.first_at), last_at = greatest(e.last_at, excluded.last_at);
  get diagnostics n = row_count;
  return n;
end $$;

-- Supabase lets everyone run a new function unless told otherwise, so say who can.
revoke all on function public.evia_lesson_file_ok(text), public.evia_watch_feed(), public.evia_watch_sync(jsonb) from public, anon, authenticated;
grant execute on function public.evia_lesson_file_ok(text), public.evia_watch_feed() to anon, authenticated;
grant execute on function public.evia_watch_sync(jsonb) to authenticated;

-- The files: private, 50 MB at most (the free plan's limit), opened with links that run out.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lessons', 'lessons', false, 52428800, array['video/mp4', 'image/jpeg', 'image/png', 'image/webp', 'text/vtt'])
on conflict (id) do nothing;
drop policy if exists lessons_read_watchable on storage.objects;
create policy lessons_read_watchable on storage.objects for select to anon, authenticated
  using (bucket_id = 'lessons' and public.evia_lesson_file_ok(name));

-- To undo all of it (the bucket must be emptied and deleted from the Supabase dashboard):
--   drop policy lessons_read_watchable on storage.objects;
--   drop function public.evia_watch_feed(), public.evia_watch_sync(jsonb), public.evia_lesson_file_ok(text), private.lesson_watchable(uuid);
--   drop table public.learning_engagement, public.learning_lesson_requirements, public.learning_media, public.learning_lessons;

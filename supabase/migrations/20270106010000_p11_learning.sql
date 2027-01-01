-- P11: progress, notes, bookmarks, questions and reviews.

-- A new course version copies its lessons. Each copy remembers the first one, so that what learners did stays.
alter table public.lessons add column origin_id uuid references public.lessons (id) on delete restrict;
create index lessons_origin_id_idx on public.lessons (origin_id);
comment on column public.lessons.origin_id is 'The lesson this one was first copied from. Empty for an original';

create function app.lesson_origin(p_lesson uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select coalesce(origin_id, id) from public.lessons where id = p_lesson $$;

-- As in P10a. Only the use of origin_id is new.
create or replace function public.save_course_draft(p_user uuid, p_course uuid, p_data jsonb, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_course public.courses;
  v_version public.course_versions;
  v_source uuid; -- the version whose lesson files are copied into a new one
  v_category uuid := (p_data ->> 'categoryId')::uuid;
  v_section jsonb;
  v_lesson jsonb;
  v_section_id uuid;
  v_lesson_id uuid;
  v_old uuid;
  v_s integer := 0;
  v_l integer;
  v_kept_sections uuid[] := '{}';
  v_kept_lessons uuid[] := '{}';
  v_out jsonb := '[]';
  v_out_lessons jsonb;
begin
  if v_category is not null and not exists (select 1 from public.categories where id = v_category and deleted_at is null) then
    raise exception 'VALIDATION_FAILED: Choose a category from the list.';
  end if;

  if p_course is null then
    if not app.has_permission(p_user, 'course.create') then
      raise exception 'FORBIDDEN: You cannot create courses.';
    end if;
    insert into public.courses (creator_id, category_id, slug)
    values (p_user, v_category,
      coalesce(nullif(btrim(left(regexp_replace(lower(p_data ->> 'title'), '[^a-z0-9]+', '-', 'g'), 100), '-'), ''), 'course')
        || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    returning * into v_course;
    perform public.record_audit(p_user, 'course.created', 'courses', v_course.id, null, to_jsonb(v_course), p_ip, p_request_id);
  else
    select * into v_course from public.courses where id = p_course and deleted_at is null for update;
    if v_course.id is null or not (app.has_permission(p_user, 'course.edit')
        or (v_course.creator_id = p_user and app.has_permission(p_user, 'course.create'))) then
      raise exception 'NOT_FOUND: That course was not found.';
    end if;
    if v_course.status = 'archived' then
      raise exception 'INVALID_STATE: An archived course cannot be changed.';
    end if;
    if v_category is distinct from v_course.category_id then
      if v_course.published_version_id is not null then
        raise exception 'INVALID_STATE: The category of a published course cannot be changed.';
      end if;
      update public.courses set category_id = v_category where id = v_course.id;
    end if;
  end if;

  select * into v_version from public.course_versions where course_id = v_course.id order by version_no desc limit 1;
  if v_version.status in ('submitted', 'approved') then
    raise exception 'INVALID_STATE: This version is waiting for review or publishing and cannot be changed.';
  end if;
  if v_version.id is null or v_version.status not in ('draft', 'changes_requested') then
    v_source := v_version.id;
    insert into public.course_versions (course_id, version_no, title, thumbnail_key)
    values (v_course.id, coalesce(v_version.version_no, 0) + 1, p_data ->> 'title', null)
    returning * into v_version;
    if v_source is not null then
      perform public.record_audit(p_user, 'course.new_version', 'course_versions', v_version.id, null,
        jsonb_build_object('course_id', v_course.id, 'version_no', v_version.version_no), p_ip, p_request_id);
    end if;
  end if;

  update public.course_versions set
    title = p_data ->> 'title',
    subtitle = p_data ->> 'subtitle',
    description = p_data ->> 'description',
    level = (p_data ->> 'level')::public.course_level,
    language = p_data ->> 'language',
    outcomes = array(select jsonb_array_elements_text(p_data -> 'outcomes')),
    prerequisites = array(select jsonb_array_elements_text(p_data -> 'prerequisites')),
    price_paise = (p_data ->> 'pricePaise')::bigint,
    validity_days = (p_data ->> 'validityDays')::integer
  where id = v_version.id;

  set constraints all deferred;
  for v_section in select * from jsonb_array_elements(p_data -> 'sections') loop
    v_s := v_s + 1;
    v_section_id := null;
    if v_source is null and v_section ->> 'id' is not null then
      update public.sections set position = v_s, title = v_section ->> 'title'
      where id = (v_section ->> 'id')::uuid and version_id = v_version.id returning id into v_section_id;
      if v_section_id is null then
        raise exception 'VALIDATION_FAILED: A section is not part of this draft. Reload the page.';
      end if;
    else
      insert into public.sections (version_id, position, title) values (v_version.id, v_s, v_section ->> 'title')
      returning id into v_section_id;
    end if;
    v_kept_sections := v_kept_sections || v_section_id;

    v_l := 0;
    v_out_lessons := '[]';
    for v_lesson in select * from jsonb_array_elements(v_section -> 'lessons') loop
      v_l := v_l + 1;
      v_old := (v_lesson ->> 'id')::uuid;
      v_lesson_id := null;
      if v_old is not null and not exists (
          select 1 from public.lessons l join public.sections s on s.id = l.section_id
          where l.id = v_old and s.version_id = coalesce(v_source, v_version.id)) then
        raise exception 'VALIDATION_FAILED: A lesson is not part of this course. Reload the page.';
      end if;
      if v_source is null and v_old is not null then
        update public.lessons set section_id = v_section_id, position = v_l, title = v_lesson ->> 'title',
          type = (v_lesson ->> 'type')::public.lesson_type,
          is_preview = (v_lesson ->> 'isPreview')::boolean, required = (v_lesson ->> 'required')::boolean
        where id = v_old returning id into v_lesson_id;
      else
        insert into public.lessons (section_id, position, title, type, is_preview, required, origin_id)
        values (v_section_id, v_l, v_lesson ->> 'title', (v_lesson ->> 'type')::public.lesson_type,
          (v_lesson ->> 'isPreview')::boolean, (v_lesson ->> 'required')::boolean, app.lesson_origin(v_old))
        returning id into v_lesson_id;
        if v_old is not null then
          insert into public.video_assets (lesson_id, provider, provider_id, status, duration_s, size_bytes, created_by, created_at)
          select v_lesson_id, provider, provider_id, status, duration_s, size_bytes, created_by, created_at
          from public.video_assets where lesson_id = v_old;
          -- A file starts as pending and then takes the result it already had.
          insert into public.lesson_assets (lesson_id, kind, storage_key)
          select v_lesson_id, kind, storage_key from public.lesson_assets where lesson_id = v_old;
          update public.lesson_assets n set scan_status = o.scan_status
          from public.lesson_assets o
          where n.lesson_id = v_lesson_id and o.lesson_id = v_old and o.storage_key = n.storage_key and o.scan_status <> 'pending';
        end if;
      end if;
      perform app.save_lesson(v_lesson_id, v_lesson);
      v_kept_lessons := v_kept_lessons || v_lesson_id;
      v_out_lessons := v_out_lessons || jsonb_build_object('id', v_lesson_id, 'title', v_lesson ->> 'title');
    end loop;
    v_out := v_out || jsonb_build_object('id', v_section_id, 'title', v_section ->> 'title', 'lessons', v_out_lessons);
  end loop;

  delete from public.video_assets where lesson_id in (select l.id from public.lessons l join public.sections s on s.id = l.section_id
    where s.version_id = v_version.id and l.id <> all (v_kept_lessons));
  delete from public.lesson_assets where lesson_id in (select l.id from public.lessons l join public.sections s on s.id = l.section_id
    where s.version_id = v_version.id and l.id <> all (v_kept_lessons));
  delete from public.lessons l using public.sections s
    where s.id = l.section_id and s.version_id = v_version.id and l.id <> all (v_kept_lessons);
  delete from public.sections where version_id = v_version.id and id <> all (v_kept_sections);

  return jsonb_build_object('courseId', v_course.id, 'versionId', v_version.id, 'versionNo', v_version.version_no,
    'status', v_version.status, 'sections', v_out);
end $$;

create type public.post_status as enum ('published', 'hidden');

-- lesson_id is always the original lesson.
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  position_s integer not null default 0 check (position_s between 0 and 86400),
  watched int4multirange not null default '{}',
  watched_pct smallint not null default 0 check (watched_pct between 0 and 100),
  completed_at timestamptz,
  credit_from timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);
comment on column public.lesson_progress.credit_from is 'Real time up to here is used up by watched video. The latest one of a person counts';
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  at_s integer check (at_s between 0 and 86400),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_user_idx on public.notes (user_id, lesson_id);
create index notes_lesson_idx on public.notes (lesson_id);

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  at_s integer not null check (at_s between 0 and 86400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id, at_s)
);
create index bookmarks_lesson_idx on public.bookmarks (lesson_id);

create table public.qa_threads (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete restrict,
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  body text not null check (char_length(btrim(body)) between 5 and 2000),
  status public.post_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index qa_threads_lesson_idx on public.qa_threads (lesson_id, created_at desc);
create index qa_threads_course_idx on public.qa_threads (course_id);
create index qa_threads_user_idx on public.qa_threads (user_id);

create table public.qa_posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.qa_threads (id) on delete restrict,
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  from_teacher boolean not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  status public.post_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index qa_posts_thread_idx on public.qa_posts (thread_id, created_at);
create index qa_posts_user_idx on public.qa_posts (user_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete restrict,
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(btrim(body)) between 10 and 2000),
  status public.post_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, user_id)
);
create index reviews_user_idx on public.reviews (user_id);

do $$
declare
  v_table text;
begin
  foreach v_table in array array['lesson_progress', 'notes', 'bookmarks', 'qa_threads', 'qa_posts', 'reviews'] loop
    execute format('create trigger %1$s_updated_at before update on public.%1$s for each row execute function app.set_updated_at()', v_table);
    execute format('alter table public.%s enable row level security', v_table);
    execute format('revoke all on public.%s from anon, authenticated, service_role', v_table);
    execute format('grant select on public.%s to authenticated', v_table);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (user_id = (select auth.uid()))', v_table);
  end loop;
end $$;

-- The course, if this person is enrolled in it now and it has this lesson, in any of its versions.
create function app.learning_course(p_user uuid, p_lesson uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.lessons l join public.sections s on s.id = l.section_id
  join public.courses c on c.published_version_id = s.version_id
  join public.enrollments e on e.course_id = c.id and e.user_id = p_user and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
  join public.profiles p on p.user_id = p_user and p.state in ('pending', 'active', 'deletion_requested') and p.deleted_at is null
  where coalesce(l.origin_id, l.id) = app.lesson_origin(p_lesson) and c.status = 'published' and c.deleted_at is null
  limit 1
$$;

create function app.need_learner(p_user uuid, p_lesson uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_course uuid := app.learning_course(p_user, p_lesson);
begin
  if v_course is null then
    raise exception 'FORBIDDEN: This is for people who have the course.';
  end if;
  return v_course;
end $$;

create function app.teaches(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (app.has_permission(p_user, 'course.approve')
    or (app.has_permission(p_user, 'course.create') and exists (select 1 from public.courses c where c.id = p_course and c.creator_id = p_user and c.deleted_at is null)))
$$;

-- The same for functions that the browser calls: without their second step, staff have no staff rights.
create function app.i_teach(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.teaches((select auth.uid()), p_course) and (app.second_step_done() or not app.needs_two_step((select auth.uid())))
$$;

create function app.first_name(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'Learner') from public.profiles where user_id = p_user
$$;

-- done: completed lessons. watched: for the refund rule. p_version is used when the course has no public version now.
create function app.course_progress(p_user uuid, p_course uuid, p_version uuid default null, out done integer, out watched integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(floor(100.0 * count(g.completed_at) / nullif(count(*), 0)), 0)::integer,
    coalesce(floor(avg(case when l.type = 'video' then coalesce(g.watched_pct, 0) when g.completed_at is not null then 100 else 0 end)), 0)::integer
  from public.sections s join public.lessons l on l.section_id = s.id
  left join public.lesson_progress g on g.user_id = p_user and g.lesson_id = coalesce(l.origin_id, l.id)
  where s.version_id = coalesce((select published_version_id from public.courses where id = p_course), p_version)
$$;

create function public.save_progress(p_user uuid, p_lesson uuid, p_position integer, p_ranges jsonb, p_complete boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_speed constant numeric := 2.25; -- The player goes up to 2x. The rest is for uneven connections.
  v_course uuid := app.need_learner(p_user, p_lesson);
  v_origin uuid := app.lesson_origin(p_lesson);
  v_length integer;
  v_credit timestamptz;
  v_old int4multirange;
  v_new int4multirange;
  v_gained integer;
  v_pct integer;
  v_row public.lesson_progress;
  v_seconds constant text := 'select coalesce(sum(upper(r) - lower(r)), 0)::integer from unnest($1) r';
begin
  if p_position not between 0 and 86400 or jsonb_typeof(p_ranges) <> 'array' or jsonb_array_length(p_ranges) > 200 then
    raise exception 'VALIDATION_FAILED: This progress is not valid.';
  end if;
  -- One at a time for each person, so that two devices cannot use the same minute twice.
  perform pg_advisory_xact_lock(hashtextextended('progress:' || p_user, 0));

  select a.duration_s into v_length from public.video_assets a join public.lessons l on l.id = a.lesson_id join public.sections s on s.id = l.section_id
    join public.courses c on c.published_version_id = s.version_id
  where c.id = v_course and coalesce(l.origin_id, l.id) = v_origin and a.status = 'ready' order by a.created_at desc, a.id limit 1;
  select watched into v_old from public.lesson_progress where user_id = p_user and lesson_id = v_origin;
  v_old := coalesce(v_old, '{}');
  begin
    -- A missing end would mean "without end".
    if exists (select 1 from jsonb_array_elements(p_ranges) r where jsonb_array_length(r) <> 2 or (r ->> 0)::integer is null or (r ->> 1)::integer is null) then
      raise exception 'A part needs a start and an end';
    end if;
    select coalesce(range_agg(int4range((r ->> 0)::integer, (r ->> 1)::integer)), '{}') into v_new from jsonb_array_elements(p_ranges) r;
  exception when others then
    raise exception 'VALIDATION_FAILED: This progress is not valid.';
  end;
  v_new := v_old + (v_new * int4multirange(int4range(0, coalesce(v_length, 86400))));
  execute v_seconds into v_gained using v_new - v_old;

  select greatest(max(g.credit_from), now() - interval '15 minutes') into v_credit from public.lesson_progress g where g.user_id = p_user;
  v_credit := greatest(v_credit, (select e.created_at from public.enrollments e where e.user_id = p_user and e.course_id = v_course and e.status = 'active'));
  if v_gained > c_speed * extract(epoch from now() - v_credit) then
    raise exception 'INVALID_STATE: This is more video than can be watched in that time.';
  end if;

  execute v_seconds into v_pct using v_new * int4multirange(int4range(0, v_length));
  v_pct := case when v_length > 0 then floor(100.0 * v_pct / v_length) else 0 end;
  insert into public.lesson_progress as g (user_id, lesson_id, position_s, watched, watched_pct, completed_at, credit_from)
  values (p_user, v_origin, least(p_position, coalesce(v_length, p_position)), v_new, v_pct, case when p_complete or v_pct >= 90 then now() end,
    v_credit + make_interval(secs => v_gained / c_speed))
  on conflict (user_id, lesson_id) do update set position_s = excluded.position_s, watched = excluded.watched, watched_pct = excluded.watched_pct,
    completed_at = coalesce(g.completed_at, excluded.completed_at), credit_from = excluded.credit_from
  returning * into v_row;
  return jsonb_build_object('positionS', v_row.position_s, 'watchedPct', v_row.watched_pct, 'completed', v_row.completed_at is not null,
    'percent', (app.course_progress(p_user, v_course)).done);
end $$;

-- What the player shows around the lesson. Visitors get the files of free previews.
create function public.learning_state(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with course as (
    select c.id, c.published_version_id, app.i_teach(c.id) as teaches,
      exists (select 1 from public.sections s join public.lessons l on l.section_id = s.id where s.version_id = c.published_version_id
        and app.learning_course((select auth.uid()), l.id) = c.id) as enrolled
    from public.courses c where c.slug = p_slug and c.status = 'published' and c.deleted_at is null
  ), lesson as (
    select l.id, l.title, l.position, s.position as section, coalesce(l.origin_id, l.id) as origin from course join public.sections s on s.version_id = course.published_version_id join public.lessons l on l.section_id = s.id
  )
  select jsonb_build_object('courseId', course.id, 'teaches', course.teaches, 'enrolled', course.enrolled,
    'percent', case when course.enrolled then (app.course_progress((select auth.uid()), course.id)).done else 0 end,
    'lastLessonId', (select l.id from lesson l join public.lesson_progress g on g.lesson_id = l.origin and g.user_id = (select auth.uid()) order by g.updated_at desc limit 1),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'origin', l.origin, 'positionS', case
        -- Almost at the end: start again next time.
        when g.position_s > (select max(a.duration_s) from public.video_assets a where a.lesson_id = l.id and a.status = 'ready') - 10 then 0 else coalesce(g.position_s, 0) end, 'watchedPct', coalesce(g.watched_pct, 0), 'completed', g.completed_at is not null) order by l.section, l.position)
      from lesson l left join public.lesson_progress g on g.lesson_id = l.origin and g.user_id = (select auth.uid())), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'lessonId', l.id, 'title', l.title, 'kind', a.kind) order by l.section, l.position, a.created_at)
      from lesson l join public.lesson_assets a on a.lesson_id = l.id
      where a.scan_status = 'clean' and a.kind <> 'caption' and (course.teaches or public.can_access((select auth.uid()), l.id))), '[]'),
    'review', (select jsonb_build_object('rating', r.rating, 'body', r.body) from public.reviews r where r.course_id = course.id and r.user_id = (select auth.uid())))
  from course
$$;

create function public.lesson_article(p_lesson uuid) returns text
language sql stable security definer set search_path = '' as $$
  select b.body from public.lesson_contents b join public.lessons l on l.id = b.lesson_id join public.sections s on s.id = l.section_id join public.course_versions v on v.id = s.version_id
  where b.lesson_id = p_lesson and (public.can_access((select auth.uid()), p_lesson) or app.i_teach(v.course_id))
$$;

-- Empty text removes the note.
create function public.save_note(p_lesson uuid, p_note uuid, p_at integer, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if p_note is not null and p_body is null then
    delete from public.notes where id = p_note and user_id = v_user returning id into v_id;
  elsif char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 or p_at not between 0 and 86400 then
    raise exception 'VALIDATION_FAILED: Write 1 to 2,000 characters.';
  elsif p_note is not null then
    update public.notes set body = btrim(p_body) where id = p_note and user_id = v_user returning id into v_id;
  else
    perform app.need_learner(v_user, p_lesson);
    perform pg_advisory_xact_lock(hashtextextended('notes:' || v_user, 0));
    if (select count(*) from public.notes where user_id = v_user) >= 1000 then
      raise exception 'INVALID_STATE: You have 1,000 notes. Remove some first.';
    end if;
    insert into public.notes (user_id, lesson_id, at_s, body) values (v_user, app.lesson_origin(p_lesson), p_at, btrim(p_body)) returning id into v_id;
  end if;
  if v_id is null then
    raise exception 'NOT_FOUND: This note was not found.';
  end if;
  return v_id;
end $$;

create function public.set_bookmark(p_lesson uuid, p_at integer, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if not p_on then
    delete from public.bookmarks where user_id = v_user and lesson_id = app.lesson_origin(p_lesson) and at_s = p_at;
    return;
  end if;
  perform app.need_learner(v_user, p_lesson);
  if p_at is null or p_at not between 0 and 86400 then
    raise exception 'VALIDATION_FAILED: This time is not valid.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bookmarks:' || v_user, 0));
  if (select count(*) from public.bookmarks where user_id = v_user) >= 1000 then
    raise exception 'INVALID_STATE: You have 1,000 bookmarks. Remove some first.';
  end if;
  insert into public.bookmarks (user_id, lesson_id, at_s) values (v_user, app.lesson_origin(p_lesson), p_at) on conflict do nothing;
end $$;

create function public.post_question(p_user uuid, p_lesson uuid, p_thread uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_thread public.qa_threads;
  v_teacher boolean;
  v_id uuid;
  v_creator uuid;
begin
  if p_thread is null then
    if char_length(btrim(coalesce(p_body, ''))) not between 5 and 2000 then
      raise exception 'VALIDATION_FAILED: Write 5 to 2,000 characters.';
    end if;
    insert into public.qa_threads (course_id, lesson_id, user_id, body) values (app.need_learner(p_user, p_lesson), app.lesson_origin(p_lesson), p_user, btrim(p_body)) returning * into v_thread;
    select creator_id into v_creator from public.courses where id = v_thread.course_id;
    insert into public.jobs (kind, payload) values ('notify_question', jsonb_build_object('event', 'question_asked', 'threadId', v_thread.id, 'userId', v_creator));
    return jsonb_build_object('threadId', v_thread.id);
  end if;

  select * into v_thread from public.qa_threads where id = p_thread and lesson_id = app.lesson_origin(p_lesson) and status = 'published';
  v_teacher := app.teaches(p_user, v_thread.course_id);
  if v_thread.id is null or not (v_teacher or (v_thread.user_id = p_user and app.learning_course(p_user, p_lesson) is not null)) then
    raise exception 'NOT_FOUND: This question was not found.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then
    raise exception 'VALIDATION_FAILED: Write 1 to 2,000 characters.';
  end if;
  v_teacher := v_teacher and v_thread.user_id <> p_user;
  insert into public.qa_posts (thread_id, user_id, from_teacher, body) values (p_thread, p_user, v_teacher, btrim(p_body)) returning id into v_id;
  select creator_id into v_creator from public.courses where id = v_thread.course_id;
  insert into public.jobs (kind, payload) values ('notify_question', jsonb_build_object('event', case when v_teacher then 'question_answered' else 'question_asked' end,
    'threadId', p_thread, 'userId', case when v_teacher then v_thread.user_id else v_creator end));
  return jsonb_build_object('threadId', p_thread, 'postId', v_id);
end $$;

create function public.lesson_questions(p_lesson uuid, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_origin uuid := app.lesson_origin(p_lesson);
  v_teaches boolean := app.i_teach((select v.course_id from public.lessons l join public.sections s on s.id = l.section_id join public.course_versions v on v.id = s.version_id where l.id = p_lesson));
begin
  if not v_teaches then
    perform app.need_learner(v_user, p_lesson);
  end if;
  return jsonb_build_object('total', (select count(*) from public.qa_threads where lesson_id = v_origin and status = 'published'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', app.first_name(q.user_id), 'body', q.body, 'at', q.created_at, 'mayReply', v_teaches or q.user_id = v_user,
        'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', app.first_name(p.user_id), 'fromTeacher', p.from_teacher, 'body', p.body, 'at', p.created_at) order by p.created_at, p.id)
          from public.qa_posts p where p.thread_id = q.id and p.status = 'published'), '[]')) order by q.created_at desc, q.id)
      from (select * from public.qa_threads where lesson_id = v_origin and status = 'published' order by created_at desc, id limit least(greatest(p_limit, 1), 200)) q), '[]'));
end $$;

create function app.rate_course() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.courses set rating_avg = (select round(avg(rating), 2) from public.reviews where course_id = new.course_id and status = 'published') where id = new.course_id;
  return null;
end $$;
create trigger reviews_rate after insert or update on public.reviews for each row execute function app.rate_course();

create function public.submit_review(p_user uuid, p_course uuid, p_rating integer, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_lesson uuid;
  v_id uuid;
begin
  select l.id into v_lesson from public.courses c join public.sections s on s.version_id = c.published_version_id join public.lessons l on l.section_id = s.id where c.id = p_course limit 1;
  perform app.need_learner(p_user, v_lesson);
  if (app.course_progress(p_user, p_course)).done < 30 then
    raise exception 'FORBIDDEN: You can review a course after finishing 30 percent of it.';
  end if;
  if p_rating is null or p_rating not between 1 and 5 or char_length(btrim(p_body)) not between 10 and 2000 then
    raise exception 'VALIDATION_FAILED: Give 1 to 5 stars, and 10 to 2,000 characters or no text.';
  end if;
  -- One that staff have hidden stays hidden.
  insert into public.reviews as r (course_id, user_id, rating, body) values (p_course, p_user, p_rating, btrim(p_body))
  on conflict (course_id, user_id) do update set rating = excluded.rating, body = excluded.body returning r.id into v_id;
  return jsonb_build_object('reviewId', v_id);
end $$;

create function public.course_reviews(p_slug text, p_limit integer default 10) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('total', (select count(*) from public.reviews r where r.course_id = c.id and r.status = 'published'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', app.first_name(x.user_id), 'rating', x.rating, 'body', x.body, 'at', x.updated_at) order by x.updated_at desc, x.id)
      from (select * from public.reviews r where r.course_id = c.id and r.status = 'published' order by r.updated_at desc, r.id limit least(greatest(p_limit, 1), 50)) x), '[]'))
  from public.courses c where c.slug = p_slug and c.status = 'published' and c.deleted_at is null
$$;

-- As in P13a, with the watch limit, which could not be measured before.
create or replace function public.request_refund(p_user uuid, p_order uuid, p_item uuid, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_item public.order_items;
  v_days integer := (app.commerce('refund_days') #>> '{}')::integer;
  v_id uuid;
  v_watched integer;
begin
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Tell us why in 10 to 500 characters.';
  end if;
  select * into v_order from public.orders where id = p_order and user_id = p_user for update;
  select * into v_item from public.order_items where id = p_item and order_id = v_order.id;
  if v_item.id is null then
    raise exception 'NOT_FOUND: We could not find this order.';
  end if;
  if v_order.status not in ('paid', 'part_refunded') or v_item.price_paise = 0 then
    raise exception 'INVALID_STATE: There is nothing to refund on this order.';
  end if;
  if v_order.paid_at + make_interval(days => v_days) <= now() then
    raise exception 'INVALID_STATE: Refunds can be asked for within % days of paying.', v_days;
  end if;
  v_watched := (app.course_progress(p_user, v_item.course_id, v_item.version_id)).watched;
  if v_watched > (app.commerce('refund_max_watched_percent') #>> '{}')::integer then
    raise exception 'INVALID_STATE: Refunds are possible up to % percent watched. You have watched % percent.', app.commerce('refund_max_watched_percent') #>> '{}', v_watched;
  end if;
  if exists (select 1 from public.refunds where order_item_id = p_item) then
    raise exception 'INVALID_STATE: A refund was already asked for. Contact support if you need help.';
  end if;
  insert into public.refunds (order_id, order_item_id, amount_paise, reason, requested_by)
  values (p_order, p_item, v_item.price_paise, btrim(p_reason), p_user) returning id into v_id;
  perform public.record_audit(p_user, 'refund.requested', 'refunds', v_id, null, jsonb_build_object('order', v_order.number, 'amount', v_item.price_paise), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'refund_requested', 'orderId', p_order, 'permission', 'order.refund'));
  return jsonb_build_object('refundId', v_id, 'status', 'requested');
end $$;

-- For the refund desk: as it is now, because a learner can go on watching after asking.
create function public.refund_watched(p_refunds uuid[]) returns table (refund_id uuid, percent integer)
language sql stable security definer set search_path = '' as $$
  select r.id, (app.course_progress(o.user_id, i.course_id, i.version_id)).watched
  from public.refunds r join public.orders o on o.id = r.order_id join public.order_items i on i.id = r.order_item_id
  where r.id = any (p_refunds) and app.i_can('order.view')
$$;

insert into public.templates (event, channel, category, title, body, path, variables)
select e.event, c.channel, 'courses', e.title, e.body, '/learn/notifications', array['course', 'lesson']
from (values
  ('question_asked', 'A new question in {course}', 'A learner wrote about the lesson "{lesson}". Open it to answer.'),
  ('question_answered', 'Your question in {course} has an answer', 'Open the lesson "{lesson}" to read it.')
) as e (event, title, body)
cross join (values ('in_app'::public.notification_channel), ('email')) as c (channel);

-- As in P17a. New: a message may lead to its own page.
create or replace function app.notify(p_key text, p_event text, p_values jsonb, p_user uuid, p_address text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := coalesce((select locale from public.profiles where user_id = p_user), 'en');
  v_count integer;
begin
  if not exists (select 1 from public.templates where event = p_event) then
    raise exception 'There is no template for %', p_event;
  end if;
  insert into public.notifications (user_id, address, event, channel, category, is_urgent, title, body, path, dedupe_key, status, sent_at)
  select p_user, p_address, p_event, t.channel, t.category, t.is_urgent, app.fill_text(t.title, p_values), app.fill_text(t.body, p_values), coalesce(p_values ->> 'path', t.path),
    p_key || ':' || coalesce(p_user::text, lower(p_address)) || ':' || t.channel,
    case t.channel when 'in_app' then 'sent' else 'queued' end::public.notification_status, case t.channel when 'in_app' then now() end
  from (select distinct on (channel) * from public.templates where event = p_event and locale in (v_locale, 'en') order by channel, (locale = v_locale) desc) t
  where case when p_user is null then t.channel = 'email' and t.category = 'security' else app.may_notify(p_user, t.category, t.channel) end
  on conflict (dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- As in P13a, with the messages about questions.
create or replace function app.run_notice_job(p_job public.jobs) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := coalesce(p_job.payload ->> 'eventKey', p_job.id::text);
  v_user uuid := (p_job.payload ->> 'userId')::uuid;
  v_right text := p_job.payload ->> 'permission';
  v_event text;
  v_values jsonb;
  v_address text;
begin
  case p_job.kind
    when 'notify_role_changed' then
      v_event := case p_job.payload ->> 'change' when 'assigned' then 'role_assigned' when 'revoked' then 'role_revoked' when 'rights' then 'role_rights_changed' end;
      v_values := (select jsonb_build_object('role', name) from public.roles where id = (p_job.payload ->> 'roleId')::uuid);
      if v_event = 'role_rights_changed' then
        perform app.notify(v_key, v_event, v_values, ur.user_id) from public.user_roles ur
        where ur.role_id = (p_job.payload ->> 'roleId')::uuid and (ur.expires_at is null or ur.expires_at > now());
        return;
      end if;
    when 'notify_content_report' then
      v_event := 'content_report';
      v_values := (select jsonb_build_object('reference', reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid);
    when 'notify_data_request' then
      v_event := 'data_request';
      v_values := (select jsonb_build_object('due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_incident' then
      v_event := 'incident';
      v_values := (select jsonb_build_object('due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid);
    when 'notify_legal_overdue' then
      v_event := 'legal_overdue';
      v_values := case
        when p_job.payload ? 'reportId' then (select jsonb_build_object('item', 'Report ' || reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid)
        when p_job.payload ? 'requestId' then (select jsonb_build_object('item', 'A data request', 'due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid)
        else (select jsonb_build_object('item', 'The CERT-In report of an incident', 'due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid) end;
    when 'notify_data_request_decided' then
      v_event := 'data_request_decided';
      v_values := (select jsonb_build_object('status', case status when 'in_progress' then 'being worked on' when 'completed' then 'done' else 'refused' end)
        from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_report_decided' then
      v_event := 'report_decided';
      select contact_email, jsonb_build_object('reference', reference, 'decision', case p_job.payload ->> 'status'
        when 'removed' then 'The content was removed.' when 'rejected' then 'The content stays, because we found no reason to remove it.' when 'appealed' then 'It is being looked at again.' end)
      into v_address, v_values from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid;
    when 'notify_course_decided' then
      -- The decision saved together with this job, even if there has been another one since.
      select case r.decision when 'approved' then 'course_approved' else 'course_changes' end, jsonb_build_object('course', v.title) into v_event, v_values
      from public.course_reviews_admin r join public.course_versions v on v.id = r.version_id
      where r.version_id = (p_job.payload ->> 'versionId')::uuid and r.created_at = p_job.created_at;
    when 'notify_course_unpublished' then
      v_event := 'course_unpublished';
      v_values := (select jsonb_build_object('course', title) from public.course_versions where id = (p_job.payload ->> 'versionId')::uuid);
    when 'notify_ticket' then
      v_event := p_job.payload ->> 'event';
      -- With nobody named it goes to the person who wrote the ticket, by email only if they have no account.
      if v_right is null and v_user is null then
        select user_id, contact_email into v_user, v_address from public.tickets where id = (p_job.payload ->> 'ticketId')::uuid;
        v_event := v_event || case when v_user is null then '_visitor' else '' end;
      end if;
      v_values := (select jsonb_build_object('number', t.number,
          'due', app.india_time(case when p_job.payload ->> 'clock' = 'acknowledge' then t.ack_due_at else t.resolve_due_at end),
          'message', (select m.body from public.ticket_messages m where m.id = (p_job.payload ->> 'messageId')::uuid and not m.is_internal))
        from public.tickets t where t.id = (p_job.payload ->> 'ticketId')::uuid);
    when 'notify_order' then
      v_event := p_job.payload ->> 'event';
      v_values := (select jsonb_build_object('number', number, 'total', app.rupees(total_paise)) from public.orders where id = (p_job.payload ->> 'orderId')::uuid);
    when 'notify_question' then
      v_event := p_job.payload ->> 'event';
      -- Empty when the lesson or course is no longer public: then there is nothing to open, and nobody is told.
      select jsonb_build_object('course', v.title, 'lesson', l.title, 'path', '/learn/' || c.slug || '/' || l.id) into v_values
      from public.qa_threads q join public.courses c on c.id = q.course_id join public.course_versions v on v.id = c.published_version_id
      join public.sections s on s.version_id = v.id join public.lessons l on l.section_id = s.id and coalesce(l.origin_id, l.id) = q.lesson_id
      where q.id = (p_job.payload ->> 'threadId')::uuid and c.status = 'published';
      if v_values is null then
        return;
      end if;
    when 'notify_payment_alert' then
      v_event := 'payment_alert';
      v_values := jsonb_build_object('reference', p_job.payload ->> 'reference', 'what', p_job.payload ->> 'what');
    else
      raise exception 'Nothing handles the job %', p_job.kind;
  end case;

  if v_event is null or v_values is null then
    raise exception 'The record for % was not found', p_job.kind;
  elsif v_right is not null then
    perform app.notify(v_key, v_event, v_values, person) from app.people_with(v_right) person;
  elsif v_user is not null or v_address is not null then
    perform app.notify(v_key, v_event, v_values, v_user, v_address);
  else
    raise exception 'The job % names nobody', p_job.kind;
  end if;
end $$;

grant execute on function public.save_progress(uuid, uuid, integer, jsonb, boolean), public.post_question(uuid, uuid, uuid, text), public.submit_review(uuid, uuid, integer, text) to service_role;
grant execute on function public.learning_state(text), public.lesson_article(uuid), public.course_reviews(text, integer) to anon, authenticated;
grant execute on function public.save_note(uuid, uuid, integer, text), public.set_bookmark(uuid, integer, boolean), public.lesson_questions(uuid, integer), public.refund_watched(uuid[]) to authenticated;

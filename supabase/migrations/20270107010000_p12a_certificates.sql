-- P12a: completion certificates. CR-13: staff can hide reviews, questions and answers.

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique check (public_id ~ '^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$'),
  enrollment_id uuid not null unique references public.enrollments (id) on delete restrict,
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  course_id uuid not null references public.courses (id) on delete restrict,
  name_snapshot text not null,
  course_snapshot text not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text check (char_length(btrim(revoke_reason)) between 10 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id),
  check ((revoked_at is null) = (revoke_reason is null))
);
create index certificates_course_idx on public.certificates (course_id);
create trigger certificates_updated_at before update on public.certificates for each row execute function app.set_updated_at();
alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated, service_role;
grant select on public.certificates to authenticated;
create policy certificates_read on public.certificates for select to authenticated using (user_id = (select auth.uid()));

-- 20 characters of 5 random bits each. Without I, L, O and U.
create function app.certificate_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(b.bytes, i) & 31) + 1, 1) || case when i in (4, 9, 14) then '-' else '' end, '' order by i)
  from (select extensions.gen_random_bytes(20) as bytes) b, generate_series(0, 19) i
$$;

create function app.course_finished(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with lesson as (
    select coalesce(l.origin_id, l.id) as origin, l.required, bool_or(l.required) over () as any_required
    from public.courses c join public.sections s on s.version_id = c.published_version_id join public.lessons l on l.section_id = s.id where c.id = p_course
  )
  select count(*) > 0 and count(*) = count(g.completed_at) from lesson
  left join public.lesson_progress g on g.user_id = p_user and g.lesson_id = lesson.origin
  where lesson.required or not lesson.any_required
$$;

-- Makes the certificate if everything is complete and there has never been one.
create function app.issue_certificate(p_user uuid, p_course uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.certificates;
begin
  if exists (select 1 from public.certificates where user_id = p_user and course_id = p_course) or not app.course_finished(p_user, p_course) then
    return;
  end if;
  insert into public.certificates (public_id, enrollment_id, user_id, course_id, name_snapshot, course_snapshot)
  select app.certificate_code(), e.id, p_user, p_course, p.full_name, v.title
  from public.enrollments e join public.profiles p on p.user_id = e.user_id join public.courses c on c.id = e.course_id join public.course_versions v on v.id = c.published_version_id
  where e.user_id = p_user and e.course_id = p_course and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
    and p.full_name is not null and p.deleted_at is null and c.status = 'published' and c.deleted_at is null
  on conflict do nothing returning * into v_row;
  if v_row.id is not null then
    perform app.notify(v_row.id::text || ':issued', 'certificate_issued', jsonb_build_object('course', v_row.course_snapshot, 'path', '/learn/certificates/' || v_row.public_id), p_user);
  end if;
end $$;

create function app.lesson_completed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_course uuid := app.learning_course(new.user_id, new.lesson_id);
begin
  if v_course is not null then
    perform app.issue_certificate(new.user_id, v_course);
  end if;
  return null;
end $$;
create trigger lesson_progress_inserted after insert on public.lesson_progress for each row when (new.completed_at is not null) execute function app.lesson_completed();
create trigger lesson_progress_completed after update on public.lesson_progress for each row when (old.completed_at is null and new.completed_at is not null) execute function app.lesson_completed();

-- For learners who became complete because the course changed.
create function app.issue_due_certificates() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_one record;
  v_count integer := 0;
begin
  for v_one in
    select e.user_id, e.course_id from public.enrollments e join public.courses c on c.id = e.course_id and c.status = 'published'
    where e.status = 'active' and (e.expires_at is null or e.expires_at > now())
      and not exists (select 1 from public.certificates t where t.user_id = e.user_id and t.course_id = e.course_id)
      and app.course_finished(e.user_id, e.course_id)
    limit 1000
  loop
    perform app.issue_certificate(v_one.user_id, v_one.course_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
select cron.schedule('issue-due-certificates', '41 20 * * *', 'select app.issue_due_certificates()');

-- Only what the public page shows.
create function public.verify_certificate(p_public_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_row public.certificates;
begin
  select * into v_row from public.certificates where public_id = p_public_id;
  if v_row.id is null then
    raise exception 'NOT_FOUND: No certificate has this code. Check it and try again.';
  end if;
  return jsonb_build_object('name', v_row.name_snapshot, 'course', v_row.course_snapshot, 'date', v_row.issued_at, 'grade', null,
    'status', case when v_row.revoked_at is null then 'valid' else 'revoked' end);
end $$;

create function public.revoke_certificate(p_user uuid, p_public_id text, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.certificates;
begin
  perform app.need(p_user, 'certificate.edit');
  if char_length(btrim(p_reason)) between 10 and 500 is not true then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  select * into v_row from public.certificates where public_id = p_public_id for update;
  if v_row.id is null then
    raise exception 'NOT_FOUND: That certificate was not found.';
  elsif v_row.revoked_at is not null then
    raise exception 'INVALID_STATE: This certificate is already revoked.';
  end if;
  update public.certificates set revoked_at = now(), revoke_reason = btrim(p_reason) where id = v_row.id;
  perform public.record_audit(p_user, 'revoke-certificate', 'certificates', v_row.id, '{"status": "valid"}', jsonb_build_object('status', 'revoked', 'reason', btrim(p_reason)), p_ip, p_request_id);
  perform app.notify(v_row.id::text || ':revoked', 'certificate_revoked', jsonb_build_object('course', v_row.course_snapshot, 'reason', btrim(p_reason), 'path', '/learn/certificates/' || v_row.public_id), v_row.user_id);
  return jsonb_build_object('status', 'revoked');
end $$;

insert into public.templates (event, channel, category, title, body, path, variables)
select e.event, c.channel, 'courses', e.title, e.body, '/learn/certificates', e.variables
from (values
  ('certificate_issued', 'Your certificate for {course} is ready', 'You completed every required lesson. Open your certificate to print it or share its code.', array['course']),
  ('certificate_revoked', 'Your certificate for {course} was revoked', 'Reason: {reason} If you think this is wrong, write to us from the Support page.', array['course', 'reason'])
) as e (event, title, body, variables)
cross join (values ('in_app'::public.notification_channel), ('email')) as c (channel);

-- As in P11. New: the learner's certificate, and whether staff have hidden the review.
create or replace function public.learning_state(p_slug text) returns jsonb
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
    'certificate', (select t.public_id from public.certificates t where t.course_id = course.id and t.user_id = (select auth.uid()) and t.revoked_at is null),
    'lastLessonId', (select l.id from lesson l join public.lesson_progress g on g.lesson_id = l.origin and g.user_id = (select auth.uid()) order by g.updated_at desc limit 1),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'origin', l.origin, 'positionS', case
        -- Almost at the end: start again next time.
        when g.position_s > (select max(a.duration_s) from public.video_assets a where a.lesson_id = l.id and a.status = 'ready') - 10 then 0 else coalesce(g.position_s, 0) end, 'watchedPct', coalesce(g.watched_pct, 0), 'completed', g.completed_at is not null) order by l.section, l.position)
      from lesson l left join public.lesson_progress g on g.lesson_id = l.origin and g.user_id = (select auth.uid())), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'lessonId', l.id, 'title', l.title, 'kind', a.kind) order by l.section, l.position, a.created_at)
      from lesson l join public.lesson_assets a on a.lesson_id = l.id
      where a.scan_status = 'clean' and a.kind <> 'caption' and (course.teaches or public.can_access((select auth.uid()), l.id))), '[]'),
    'review', (select jsonb_build_object('rating', r.rating, 'body', r.body, 'hidden', r.status = 'hidden') from public.reviews r where r.course_id = course.id and r.user_id = (select auth.uid())))
  from course
$$;

-- As in P11. New: people who may hide posts also see the hidden ones.
create or replace function public.lesson_questions(p_lesson uuid, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_origin uuid := app.lesson_origin(p_lesson);
  v_teaches boolean := app.i_teach((select v.course_id from public.lessons l join public.sections s on s.id = l.section_id join public.course_versions v on v.id = s.version_id where l.id = p_lesson));
  v_moderates boolean := app.i_can('moderation.edit');
begin
  if not v_teaches and not v_moderates then
    perform app.need_learner(v_user, p_lesson);
  end if;
  return jsonb_build_object('mayHide', v_moderates, 'total', (select count(*) from public.qa_threads where lesson_id = v_origin and (v_moderates or status = 'published')),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', app.first_name(q.user_id), 'body', q.body, 'at', q.created_at, 'hidden', q.status = 'hidden',
        'mayReply', q.status = 'published' and (v_teaches or q.user_id = v_user),
        'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', app.first_name(p.user_id), 'fromTeacher', p.from_teacher, 'body', p.body, 'at', p.created_at, 'hidden', p.status = 'hidden') order by p.created_at, p.id)
          from public.qa_posts p where p.thread_id = q.id and (v_moderates or p.status = 'published')), '[]')) order by q.created_at desc, q.id)
      from (select * from public.qa_threads where lesson_id = v_origin and (v_moderates or status = 'published') order by created_at desc, id limit least(greatest(p_limit, 1), 200)) q), '[]'));
end $$;

create function public.moderate_post(p_user uuid, p_kind text, p_id uuid, p_hide boolean, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_table text := case p_kind when 'review' then 'reviews' when 'question' then 'qa_threads' when 'answer' then 'qa_posts' end;
  v_old public.post_status;
  v_new public.post_status := case when p_hide then 'hidden' else 'published' end;
begin
  perform app.need(p_user, 'moderation.edit');
  if v_table is null or p_hide is null or char_length(btrim(p_reason)) between 10 and 500 is not true then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  execute format('select status from public.%I where id = $1 for update', v_table) into v_old using p_id;
  if v_old is null then
    raise exception 'NOT_FOUND: That text was not found.';
  elsif v_old = v_new then
    raise exception 'INVALID_STATE: Someone has already done this. Reload the page.';
  end if;
  execute format('update public.%I set status = $1 where id = $2', v_table) using v_new, p_id;
  perform public.record_audit(p_user, 'moderate-post', v_table, p_id, jsonb_build_object('status', v_old), jsonb_build_object('status', v_new, 'reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('status', v_new);
end $$;

create function public.staff_reviews(p_hidden boolean, p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_status public.post_status := case when p_hidden then 'hidden' else 'published' end;
begin
  if not app.i_can('moderation.view') then
    raise exception 'FORBIDDEN: You do not have permission to do this.';
  end if;
  return jsonb_build_object('total', (select count(*) from public.reviews where status = v_status),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', app.first_name(r.user_id), 'rating', r.rating, 'body', r.body, 'at', r.updated_at, 'slug', c.slug, 'course', coalesce(v.title, c.slug),
        'reason', case when p_hidden then (select a.after ->> 'reason' from public.audit_logs a where a.entity = 'reviews' and a.entity_id = r.id and a.action = 'moderate-post' order by a.created_at desc limit 1) end) order by r.updated_at desc, r.id)
      from (select * from public.reviews where status = v_status order by updated_at desc, id limit least(greatest(p_limit, 1), 100)) r
      join public.courses c on c.id = r.course_id left join public.course_versions v on v.id = c.published_version_id), '[]'));
end $$;

grant execute on function public.verify_certificate(text), public.revoke_certificate(uuid, text, text, inet, uuid), public.moderate_post(uuid, text, uuid, boolean, text, inet, uuid) to service_role;
grant execute on function public.staff_reviews(boolean, integer) to authenticated;

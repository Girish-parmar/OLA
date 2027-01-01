-- P26a: creator dashboard. Nothing here takes a creator as input: each function uses the session.

create function app.need_creator() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.i_can('course.create') or (app.needs_two_step((select auth.uid())) and not app.second_step_done()) then
    raise exception 'FORBIDDEN: You do not have permission to do this.';
  end if;
  return (select auth.uid());
end $$;

-- Each learner of this creator's courses, once for each course.
create function app.creator_learners(p_creator uuid) returns table (course_id uuid, user_id uuid, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.course_id, e.user_id, min(e.created_at) from public.enrollments e join public.courses c on c.id = e.course_id
  where c.creator_id = p_creator and c.deleted_at is null and e.status <> 'refunded' group by e.course_id, e.user_id
$$;

create function public.creator_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app.need_creator();
begin
  return (
    with course as (
      select c.id, c.slug, c.status, v.status as version_status, v.title from public.courses c
      join lateral (select x.title, x.status from public.course_versions x where x.course_id = c.id order by x.version_no desc limit 1) v on true
      where c.creator_id = v_me and c.deleted_at is null
    ), learner as (
      select * from app.creator_learners(v_me)
    ), lesson as (
      select c.id as course_id, coalesce(l.origin_id, l.id) as origin, l.required, bool_or(l.required) over (partition by c.id) as any_required
      from public.courses c join public.sections s on s.version_id = c.published_version_id join public.lessons l on l.section_id = s.id where c.creator_id = v_me
    ), needed as (
      select course_id, origin, count(*) over (partition by course_id) as total from lesson where required or not any_required
    ), finished as (
      select p.course_id, p.user_id from learner p join needed n on n.course_id = p.course_id
      join public.lesson_progress g on g.user_id = p.user_id and g.lesson_id = n.origin and g.completed_at is not null
      group by p.course_id, p.user_id, n.total having count(*) = n.total
    ), review as (
      select r.course_id, r.rating from public.reviews r join course c on c.id = r.course_id where r.status = 'published'
    ), numbers as (
      select c.*, (select count(*) from learner p where p.course_id = c.id) as learners, (select count(*) from finished f where f.course_id = c.id) as done,
        (select round(avg(r.rating), 1) from review r where r.course_id = c.id) as rating
      from course c
    )
    select jsonb_build_object(
      'learners', (select count(distinct user_id) from learner),
      'completion', (select floor(100.0 * sum(done) / nullif(sum(learners), 0)) from numbers),
      'rating', (select round(avg(rating), 1) from review), 'reviews', (select count(*) from review),
      'sentBack', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title) order by title, id) from course where version_status = 'changes_requested'), '[]'),
      'courses', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'public', status = 'published', 'learners', learners,
        'completion', floor(100.0 * done / nullif(learners, 0)), 'rating', rating) order by learners desc, title, id) from numbers), '[]')));
end $$;

create function public.creator_questions(p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := app.need_creator();
begin
  return (
    with waiting as (
      select q.* from public.qa_threads q join public.courses c on c.id = q.course_id
      where c.creator_id = v_me and c.deleted_at is null and q.status = 'published' and q.user_id <> v_me
        and not coalesce((select p.from_teacher from public.qa_posts p where p.thread_id = q.id and p.status = 'published' order by p.created_at desc, p.id desc limit 1), false)
    )
    select jsonb_build_object('total', (select count(*) from waiting), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'lessonId', w.lesson_id, 'lesson', l.title, 'course', coalesce((select v.title from public.course_versions v where v.id = c.published_version_id), c.slug), 'name', app.first_name(w.user_id), 'body', w.body, 'at', w.created_at,
        'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', app.first_name(p.user_id), 'fromTeacher', p.from_teacher, 'body', p.body, 'at', p.created_at) order by p.created_at, p.id)
          from public.qa_posts p where p.thread_id = w.id and p.status = 'published'), '[]')) order by w.created_at, w.id)
      from (select * from waiting order by created_at, id limit least(greatest(coalesce(p_limit, 20), 1), 200)) w join public.lessons l on l.id = w.lesson_id join public.courses c on c.id = w.course_id), '[]')));
end $$;

-- First names only. The key of a row says nothing about the person.
create function public.creator_students(p_course uuid default null, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c_size constant integer := 50;
  v_me uuid := app.need_creator();
begin
  return (
    with learner as (
      select * from app.creator_learners(v_me) p where p_course is null or p.course_id = p_course
    ), page as (
      select * from learner order by joined_at desc, course_id, user_id limit c_size offset (least(greatest(coalesce(p_page, 1), 1), 10000) - 1) * c_size
    )
    select jsonb_build_object('total', (select count(*) from learner), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', app.first_name(p.user_id), 'course', v.title, 'joinedAt', p.joined_at,
        'ended', e.status <> 'active' or coalesce(e.expires_at <= now(), false),
        'percent', (app.course_progress(p.user_id, p.course_id, e.version_id)).done,
        'lastAt', (select max(g.updated_at) from public.lesson_progress g join public.lessons l on l.id = g.lesson_id join public.sections s on s.id = l.section_id join public.course_versions x on x.id = s.version_id
          where g.user_id = p.user_id and x.course_id = p.course_id)) order by p.joined_at desc, p.course_id, p.user_id)
      from page p join public.courses c on c.id = p.course_id
      join lateral (select * from public.enrollments n where n.user_id = p.user_id and n.course_id = p.course_id and n.status <> 'refunded' order by (n.status = 'active') desc, n.created_at desc limit 1) e on true
      join public.course_versions v on v.id = coalesce(c.published_version_id, e.version_id)), '[]')));
end $$;

create function public.set_creator_address(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app.need_creator();
begin
  if (p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(p_slug) between 2 and 120) is not true then
    raise exception 'VALIDATION_FAILED: Use 2 to 120 small letters, digits and single hyphens.';
  end if;
  update public.profiles set creator_slug = p_slug where user_id = v_me and creator_slug is null and state = 'active' and deleted_at is null;
  if not found then
    raise exception 'INVALID_STATE: The address can be chosen only once.';
  end if;
  perform public.record_audit(v_me, 'set-creator-address', 'profiles', v_me, null, jsonb_build_object('creator_slug', p_slug), null, null);
exception when unique_violation then
  raise exception 'INVALID_STATE: Someone already uses this address. Choose another one.';
end $$;

grant execute on function public.creator_home(), public.creator_questions(integer), public.creator_students(uuid, integer), public.set_creator_address(text) to authenticated;

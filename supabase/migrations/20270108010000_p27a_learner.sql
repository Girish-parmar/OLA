-- P27a: learner dashboard. Also the owner's rule that a refund revokes the certificate.

create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  course_id uuid not null references public.courses (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);
create index wishlists_course_idx on public.wishlists (course_id);
create trigger wishlists_updated_at before update on public.wishlists for each row execute function app.set_updated_at();
alter table public.wishlists enable row level security;
revoke all on public.wishlists from anon, authenticated, service_role;
grant select on public.wishlists to authenticated;
create policy wishlists_read on public.wishlists for select to authenticated using (user_id = (select auth.uid()));

create function public.set_wish(p_course uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if not p_on then
    delete from public.wishlists where user_id = v_user and course_id = p_course;
    return;
  end if;
  if not exists (select 1 from public.profiles where user_id = v_user and state in ('pending', 'active') and deleted_at is null) then
    raise exception 'FORBIDDEN: This account cannot save courses.';
  elsif not exists (select 1 from public.courses where id = p_course and status = 'published' and deleted_at is null) then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wishes:' || v_user, 0));
  if (select count(*) from public.wishlists where user_id = v_user and course_id <> p_course) >= 100 then
    raise exception 'INVALID_STATE: Your wishlist holds 100 courses. Remove one first.';
  end if;
  insert into public.wishlists (user_id, course_id) values (v_user, p_course) on conflict do nothing;
end $$;

create function app.forget_wish() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.wishlists where user_id = new.user_id and course_id = new.course_id;
  return null;
end $$;
create trigger enrollments_forget_wish after insert on public.enrollments for each row execute function app.forget_wish();

-- The caller's own courses, last used first. `lesson` is the one to go on with.
create function public.my_learning() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select distinct on (e.course_id) e.course_id, e.version_id, e.status, e.expires_at, e.created_at
    from public.enrollments e where e.user_id = (select auth.uid()) and e.status <> 'refunded'
    order by e.course_id, (e.status = 'active') desc, e.created_at desc
  ), course as (
    select m.*, c.slug, c.published_version_id, v.title,
      case when m.status <> 'active' or m.expires_at <= now() then 'ended' when c.status <> 'published' or c.deleted_at is not null then 'closed' else 'open' end as access
    from mine m join public.courses c on c.id = m.course_id join public.course_versions v on v.id = coalesce(c.published_version_id, m.version_id)
  ), lesson as (
    select c.course_id, l.id, l.title, g.completed_at is not null as done, g.updated_at as used,
      row_number() over (partition by c.course_id order by s.position, l.position, l.id) as place
    from course c join public.sections s on s.version_id = c.published_version_id join public.lessons l on l.section_id = s.id
    left join public.lesson_progress g on g.user_id = (select auth.uid()) and g.lesson_id = coalesce(l.origin_id, l.id)
    where c.access = 'open'
  ), last as (
    select distinct on (course_id) course_id, place, used from lesson where used is not null order by course_id, used desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.course_id, 'slug', c.slug, 'title', c.title, 'access', c.access, 'endsAt', c.expires_at, 'started', t.place is not null,
      'percent', (app.course_progress((select auth.uid()), c.course_id, c.version_id)).done,
      'lesson', (select jsonb_build_object('id', l.id, 'title', l.title) from lesson l where l.course_id = c.course_id
        order by l.done, (l.done and l.place = coalesce(t.place, 0)) desc, (not l.done and l.place >= coalesce(t.place, 1)) desc, l.place limit 1),
      'certificate', (select f.public_id from public.certificates f where f.user_id = (select auth.uid()) and f.course_id = c.course_id and f.revoked_at is null))
    order by (c.access = 'open') desc, coalesce(t.used, c.created_at) desc, c.course_id), '[]')
  from course c left join last t on t.course_id = c.course_id
$$;

-- Deleting an account needs a sign-in of the last 15 minutes. Refreshing a session does not count.
create function public.signed_in_lately(p_user uuid, p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions where id = p_session and user_id = p_user and created_at > now() - interval '15 minutes')
$$;

-- A refund revokes the certificate. Only then may there be another one, for a person who buys the course again.
alter table public.certificates add column refunded boolean not null default false;
alter table public.certificates drop constraint certificates_user_id_course_id_key;
create unique index certificates_one_valid on public.certificates (user_id, course_id) where revoked_at is null;
create index certificates_user_idx on public.certificates (user_id);

create function app.revoke_after_refund() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.certificates;
begin
  update public.certificates set revoked_at = now(), revoke_reason = 'The course was refunded.', refunded = true
  where enrollment_id = new.id and revoked_at is null returning * into v_row;
  if v_row.id is not null then
    perform public.record_audit(null, 'revoke-certificate', 'certificates', v_row.id, '{"status": "valid"}', jsonb_build_object('status', 'revoked', 'reason', v_row.revoke_reason), null, null);
    perform app.notify(v_row.id::text || ':revoked', 'certificate_revoked', jsonb_build_object('course', v_row.course_snapshot, 'reason', v_row.revoke_reason, 'path', '/learn/certificates/' || v_row.public_id), v_row.user_id);
  end if;
  return null;
end $$;
create trigger enrollments_refunded after update of status on public.enrollments for each row when (old.status <> 'refunded' and new.status = 'refunded') execute function app.revoke_after_refund();

-- As in P12a. New: one that was revoked only because of a refund does not stand in the way.
create or replace function app.issue_certificate(p_user uuid, p_course uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.certificates;
begin
  if exists (select 1 from public.certificates where user_id = p_user and course_id = p_course and not refunded) or not app.course_finished(p_user, p_course) then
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

create or replace function app.issue_due_certificates() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_one record;
  v_count integer := 0;
begin
  for v_one in
    select e.user_id, e.course_id from public.enrollments e join public.courses c on c.id = e.course_id and c.status = 'published'
    where e.status = 'active' and (e.expires_at is null or e.expires_at > now())
      and not exists (select 1 from public.certificates t where t.user_id = e.user_id and t.course_id = e.course_id and not t.refunded)
      and app.course_finished(e.user_id, e.course_id)
    limit 1000
  loop
    perform app.issue_certificate(v_one.user_id, v_one.course_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

grant execute on function public.signed_in_lately(uuid, uuid) to service_role;
grant execute on function public.set_wish(uuid, boolean), public.my_learning() to authenticated;

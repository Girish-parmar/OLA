-- P22a: course claims and regulated topics. See docs/design/P22a.md.

create type public.content_rule as enum ('topic', 'ai_label', 'claims', 'recognition', 'testimonials', 'regulated_topic', 'market_data');
create type public.content_result as enum ('pending', 'passed', 'failed');

alter table public.course_versions add column uses_ai boolean, add column price_data_until date;
comment on column public.course_versions.price_data_until is 'Newest share price shown in a finance course. Empty means it shows none';

create table public.content_checks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.course_versions (id) on delete restrict,
  rule public.content_rule not null,
  result public.content_result not null default 'pending',
  reviewer_id uuid references public.profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (version_id, rule),
  check ((result = 'pending') = (reviewer_id is null))
);
create index content_checks_reviewer_idx on public.content_checks (reviewer_id);
create trigger content_checks_updated_at before update on public.content_checks for each row execute function app.set_updated_at();
alter table public.content_checks enable row level security;
grant select on public.content_checks to authenticated;
create policy content_checks_read on public.content_checks for select to authenticated using (app.owns_or_views_version(version_id));

-- As before, with the creator's answers, which also decide what the reviewer must check.
drop function public.submit_course(uuid, uuid, inet, uuid);
create function public.submit_course(p_user uuid, p_version uuid, p_topic public.regulated_topic, p_uses_ai boolean, p_price_data_until date,
  p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.course_versions;
  v_course public.courses;
begin
  select * into v_version from public.course_versions where id = p_version for update;
  select * into v_course from public.courses where id = v_version.course_id and deleted_at is null;
  if v_course.id is null or v_course.creator_id <> p_user or not app.has_permission(p_user, 'course.create') then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  if v_version.status not in ('draft', 'changes_requested') then
    raise exception 'INVALID_STATE: Only a draft can be submitted.';
  end if;
  if char_length(v_version.title) < 10 then
    raise exception 'VALIDATION_FAILED: Give the course a title of at least 10 characters.';
  end if;
  if v_course.category_id is null then
    raise exception 'VALIDATION_FAILED: Choose a category.';
  end if;
  if not exists (select 1 from public.sections where version_id = p_version) then
    raise exception 'VALIDATION_FAILED: Add at least one section.';
  end if;
  if exists (select 1 from public.sections s where s.version_id = p_version
      and not exists (select 1 from public.lessons l where l.section_id = s.id)) then
    raise exception 'VALIDATION_FAILED: Every section needs at least one lesson.';
  end if;
  if v_version.thumbnail_key is null then
    raise exception 'VALIDATION_FAILED: Add a thumbnail image.';
  end if;
  if exists (select 1 from public.lessons l join public.sections s on s.id = l.section_id where s.version_id = p_version and (
      (l.type = 'video' and not exists (select 1 from public.video_assets a where a.lesson_id = l.id and a.status = 'ready'))
      or (l.type = 'article' and not exists (select 1 from public.lesson_contents c where c.lesson_id = l.id))
      or (l.type in ('pdf', 'slides') and not exists (select 1 from public.lesson_assets f where f.lesson_id = l.id and f.scan_status = 'clean')))) then
    raise exception 'VALIDATION_FAILED: Every lesson needs its content: a ready video, the article text or a checked file.';
  end if;
  if p_uses_ai is null then
    raise exception 'VALIDATION_FAILED: Say whether any material was made with AI.';
  end if;
  if p_price_data_until is not null and p_topic is distinct from 'finance' then
    raise exception 'VALIDATION_FAILED: A course that shows share prices needs the topic Finance.';
  end if;
  if p_price_data_until > (now() at time zone 'Asia/Kolkata')::date - 30 then
    raise exception 'VALIDATION_FAILED: Share prices must be at least 30 days old. Use older prices, then submit again.';
  end if;

  update public.courses set regulated_topic = p_topic where id = v_course.id;
  update public.course_versions set status = 'submitted', copyright_declared_at = now(), uses_ai = p_uses_ai, price_data_until = p_price_data_until
  where id = p_version;
  delete from public.content_checks where version_id = p_version;
  insert into public.content_checks (version_id, rule)
  select p_version, r from unnest(enum_range(null::public.content_rule)) r
  where case r when 'regulated_topic' then p_topic is not null when 'market_data' then p_topic is not distinct from 'finance' else true end;
  perform public.record_audit(p_user, 'submit-course', 'course_versions', p_version,
    jsonb_build_object('status', v_version.status),
    jsonb_build_object('status', 'submitted', 'topic', p_topic, 'usesAi', p_uses_ai, 'priceDataUntil', p_price_data_until), p_ip, p_request_id);
  return jsonb_build_object('versionId', p_version, 'status', 'submitted');
end $$;

-- As before, and the reviewer signs every content check. p_checks holds rule: true or false.
drop function public.decide_course(uuid, uuid, public.course_version_status, jsonb, jsonb, inet, uuid);
create function public.decide_course(p_user uuid, p_version uuid, p_decision public.course_version_status,
  p_checklist jsonb, p_checks jsonb, p_comments jsonb, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.course_version_status;
  v_owner uuid;
begin
  if not app.has_permission(p_user, 'course.approve') then
    raise exception 'FORBIDDEN: You cannot review courses.';
  end if;
  select v.status, c.creator_id into v_status, v_owner
  from public.course_versions v join public.courses c on c.id = v.course_id
  where v.id = p_version and c.deleted_at is null for update of v;
  if v_owner is null then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  if v_owner = p_user then
    raise exception 'FORBIDDEN: You cannot review your own course.';
  end if;
  if v_status <> 'submitted' then
    raise exception 'INVALID_STATE: Only a submitted course can be reviewed.';
  end if;
  if p_decision = 'approved' and not (coalesce((p_checklist ->> 'quality')::boolean, false)
      and coalesce((p_checklist ->> 'copyright')::boolean, false) and coalesce((p_checklist ->> 'pricing')::boolean, false)) then
    raise exception 'VALIDATION_FAILED: Approve only when quality, copyright and pricing are all checked.';
  end if;
  if p_decision = 'changes_requested' and jsonb_array_length(p_comments) = 0 then
    raise exception 'VALIDATION_FAILED: Say what needs to change.';
  end if;
  update public.content_checks set reviewer_id = p_user,
    result = case when coalesce((p_checks ->> rule::text)::boolean, false) then 'passed' else 'failed' end::public.content_result
  where version_id = p_version;
  if p_decision = 'approved' and not app.content_passed(p_version) then
    raise exception 'VALIDATION_FAILED: Approve only when every content check is ticked.';
  end if;

  update public.course_versions set status = p_decision where id = p_version;
  insert into public.course_reviews_admin (version_id, reviewer_id, decision, checklist, comments)
  values (p_version, p_user, p_decision, p_checklist, p_comments);
  perform public.record_audit(p_user, 'decide-course', 'course_versions', p_version, jsonb_build_object('status', v_status),
    jsonb_build_object('status', p_decision, 'checks', (select jsonb_object_agg(rule, result) from public.content_checks where version_id = p_version)),
    p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_course_decided', jsonb_build_object('versionId', p_version, 'userId', v_owner));
  return jsonb_build_object('versionId', p_version, 'status', p_decision);
end $$;

-- False when there are no checks at all. The table makes sure that every passed check names its reviewer.
create function app.content_passed(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(result = 'passed'), false) from public.content_checks where version_id = p_version
$$;

-- However a version becomes public, a named reviewer has signed every check.
create function app.require_content_checks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not app.content_passed(new.id) then
    raise exception 'INVALID_STATE: A reviewer must sign every content check before this course can be published.';
  end if;
  return new;
end $$;
-- Triggers run in name order, so the rule on allowed steps answers first.
create trigger course_versions_status_checks before update of status on public.course_versions
for each row when (new.status = 'published' and old.status is distinct from 'published') execute function app.require_content_checks();

grant execute on function public.submit_course(uuid, uuid, public.regulated_topic, boolean, date, inet, uuid),
  public.decide_course(uuid, uuid, public.course_version_status, jsonb, jsonb, jsonb, inet, uuid) to service_role;

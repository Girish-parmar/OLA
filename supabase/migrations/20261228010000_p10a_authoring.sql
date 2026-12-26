-- P10a part 1: drafts, review and publishing. See docs/design/P10a.md.

alter table public.course_versions
  add column prerequisites text[] not null default '{}',
  add column thumbnail_key text unique check (char_length(thumbnail_key) between 1 and 500),
  add column copyright_declared_at timestamptz;

-- A new version keeps the files of the lessons it copies.
alter table public.video_assets drop constraint video_assets_provider_id_key,
  add constraint video_assets_lesson_provider unique (lesson_id, provider_id);
alter table public.lesson_assets drop constraint lesson_assets_storage_key_key,
  add constraint lesson_assets_lesson_key unique (lesson_id, storage_key);

create table public.lesson_contents (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.course_reviews_admin (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.course_versions (id) on delete restrict,
  reviewer_id uuid not null references public.profiles (user_id) on delete restrict,
  decision public.course_version_status not null check (decision in ('approved', 'changes_requested')),
  checklist jsonb not null,
  comments jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index course_reviews_admin_version_idx on public.course_reviews_admin (version_id);
create index course_reviews_admin_reviewer_idx on public.course_reviews_admin (reviewer_id);
create trigger lesson_contents_updated_at before update on public.lesson_contents for each row execute function app.set_updated_at();
create trigger course_reviews_admin_updated_at before update on public.course_reviews_admin for each row execute function app.set_updated_at();

alter table public.lesson_contents enable row level security;
alter table public.course_reviews_admin enable row level security;
grant select on public.lesson_contents, public.course_reviews_admin to authenticated;
create policy lesson_contents_read on public.lesson_contents for select to authenticated
  using (app.owns_or_views_version(app.lesson_version(lesson_id)));
create policy course_reviews_admin_read on public.course_reviews_admin for select to authenticated
  using (app.owns_or_views_version(version_id));

-- Videos shared by two versions are stored, and counted, once.
create or replace function public.video_totals() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'videos', count(*),
    'seconds', coalesce(sum(a.duration_s), 0),
    'bytes', coalesce(sum(a.size_bytes), 0),
    'deliveryCentsPerGb', (select (value #>> '{}')::integer from public.settings where key = 'video.delivery_usd_cents_per_gb'),
    'storageCentsPerGb', (select (value #>> '{}')::integer from public.settings where key = 'video.storage_usd_cents_per_gb'),
    'warningCents', (select (value #>> '{}')::integer from public.settings where key = 'video.monthly_warning_usd_cents'))
  from (select distinct on (v.provider_id) v.duration_s, v.size_bytes from public.video_assets v where v.status = 'ready') a
$$;

create function app.save_lesson(p_lesson uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_data ->> 'type' = 'article' and coalesce(btrim(p_data ->> 'body'), '') <> '' then
    insert into public.lesson_contents (lesson_id, body) values (p_lesson, p_data ->> 'body')
    on conflict (lesson_id) do update set body = excluded.body;
  else
    delete from public.lesson_contents where lesson_id = p_lesson;
  end if;
end $$;

-- Saves the whole draft in one go. Ids that are sent back are kept; lessons left out are removed.
create function public.save_course_draft(p_user uuid, p_course uuid, p_data jsonb, p_ip inet, p_request_id uuid)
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
        insert into public.lessons (section_id, position, title, type, is_preview, required)
        values (v_section_id, v_l, v_lesson ->> 'title', (v_lesson ->> 'type')::public.lesson_type,
          (v_lesson ->> 'isPreview')::boolean, (v_lesson ->> 'required')::boolean)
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

create function public.submit_course(p_user uuid, p_version uuid, p_ip inet, p_request_id uuid) returns jsonb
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

  update public.course_versions set status = 'submitted', copyright_declared_at = now() where id = p_version;
  perform public.record_audit(p_user, 'submit-course', 'course_versions', p_version,
    jsonb_build_object('status', v_version.status), jsonb_build_object('status', 'submitted'), p_ip, p_request_id);
  return jsonb_build_object('versionId', p_version, 'status', 'submitted');
end $$;

create function public.decide_course(p_user uuid, p_version uuid, p_decision public.course_version_status,
  p_checklist jsonb, p_comments jsonb, p_ip inet, p_request_id uuid)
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

  update public.course_versions set status = p_decision where id = p_version;
  insert into public.course_reviews_admin (version_id, reviewer_id, decision, checklist, comments)
  values (p_version, p_user, p_decision, p_checklist, p_comments);
  perform public.record_audit(p_user, 'decide-course', 'course_versions', p_version,
    jsonb_build_object('status', v_status), jsonb_build_object('status', p_decision), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_course_decided', jsonb_build_object('versionId', p_version, 'userId', v_owner));
  return jsonb_build_object('versionId', p_version, 'status', p_decision);
end $$;

create function public.publish_course(p_user uuid, p_version uuid, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.course_versions;
  v_course public.courses;
begin
  if not app.has_permission(p_user, 'course.publish') then
    raise exception 'FORBIDDEN: You cannot publish courses.';
  end if;
  select * into v_version from public.course_versions where id = p_version;
  select * into v_course from public.courses where id = v_version.course_id and deleted_at is null for update;
  if v_course.id is null then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  select * into v_version from public.course_versions where id = p_version for update;
  if v_version.status <> 'approved' or v_course.status = 'archived' then
    raise exception 'INVALID_STATE: Only an approved course can be published.';
  end if;

  update public.course_versions set status = 'unpublished' where course_id = v_course.id and status = 'published';
  update public.course_versions set status = 'archived' where id = v_course.published_version_id and status = 'unpublished';
  update public.course_versions set status = 'published' where id = p_version;
  if v_course.status = 'published' then
    update public.courses set published_version_id = p_version where id = v_course.id;
  else
    update public.courses set published_version_id = p_version, status = 'published' where id = v_course.id;
  end if;
  perform public.record_audit(p_user, 'publish-course', 'course_versions', p_version,
    jsonb_build_object('published_version_id', v_course.published_version_id),
    jsonb_build_object('published_version_id', p_version), p_ip, p_request_id);
  return jsonb_build_object('versionId', p_version, 'status', 'published');
end $$;

grant execute on function public.save_course_draft(uuid, uuid, jsonb, inet, uuid), public.submit_course(uuid, uuid, inet, uuid),
  public.decide_course(uuid, uuid, public.course_version_status, jsonb, jsonb, inet, uuid),
  public.publish_course(uuid, uuid, inet, uuid) to service_role;

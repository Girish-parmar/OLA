-- P9: videos held by the video host. The database decides who may add or watch one.

create type public.video_status as enum ('uploading', 'processing', 'ready', 'failed');

create table public.video_assets (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  provider text not null default 'bunny' check (provider in ('bunny')),
  provider_id text not null unique check (char_length(provider_id) between 1 and 100),
  status public.video_status not null default 'uploading',
  duration_s integer check (duration_s >= 0),
  size_bytes bigint not null check (size_bytes > 0),
  created_by uuid not null references public.profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index video_assets_lesson_id_idx on public.video_assets (lesson_id);
create index video_assets_created_by_idx on public.video_assets (created_by);
create trigger video_assets_updated_at before update on public.video_assets for each row execute function app.set_updated_at();
alter table public.video_assets enable row level security;
-- No browser role reads this table: the host's IDs stay on the server.
grant select, insert, update, delete on public.video_assets to service_role;

-- Largest video accepted, as declared before the upload. A setting, so it changes without a release.
insert into public.settings (key, value) values ('video.max_bytes', '5368709120');

-- The course's own creator, or staff who may edit courses, and only while the version is being written.
create function app.check_video_edit(p_user uuid, p_lesson uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_status public.course_version_status;
  v_type public.lesson_type;
begin
  select c.creator_id, v.status, l.type into v_owner, v_status, v_type
  from public.lessons l
  join public.sections s on s.id = l.section_id
  join public.course_versions v on v.id = s.version_id
  join public.courses c on c.id = v.course_id
  where l.id = p_lesson and c.deleted_at is null;

  if v_owner is null or not (app.has_permission(p_user, 'course.edit')
      or (v_owner = p_user and app.has_permission(p_user, 'course.create'))) then
    raise exception 'NOT_FOUND: That lesson was not found.';
  end if;
  if v_type <> 'video' then
    raise exception 'INVALID_STATE: This lesson is not a video lesson.';
  end if;
  if v_status not in ('draft', 'changes_requested') then
    raise exception 'INVALID_STATE: Only a draft can be changed.';
  end if;
end $$;

create function public.prepare_video(p_user uuid, p_lesson uuid, p_size bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.check_video_edit(p_user, p_lesson);
  if p_size > (select (value #>> '{}')::bigint from public.settings where key = 'video.max_bytes') then
    raise exception 'VALIDATION_FAILED: This video is too large.';
  end if;
  return (select title from public.lessons where id = p_lesson);
end $$;

create function public.add_video(p_user uuid, p_lesson uuid, p_provider_id text, p_size bigint, p_ip inet, p_request_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform public.prepare_video(p_user, p_lesson, p_size);
  insert into public.video_assets (lesson_id, provider_id, size_bytes, created_by)
  values (p_lesson, p_provider_id, p_size, p_user) returning id into v_id;
  perform public.record_audit(p_user, 'video.added', 'video_assets', v_id, null,
    jsonb_build_object('lesson_id', p_lesson, 'size_bytes', p_size), p_ip, p_request_id);
  return v_id;
end $$;

create function public.video_of_upload(p_user uuid, p_asset uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_asset public.video_assets;
begin
  select * into v_asset from public.video_assets where id = p_asset;
  if v_asset.id is null then
    raise exception 'NOT_FOUND: That upload was not found.';
  end if;
  perform app.check_video_edit(p_user, v_asset.lesson_id);
  return v_asset.provider_id;
end $$;

-- Watching: can_access for learners and visitors; also the course's creator and reviewers.
create function public.video_to_play(p_user uuid, p_lesson uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_video text;
begin
  if not public.can_access(p_user, p_lesson) and not (p_user is not null and (
      app.has_permission(p_user, 'course.approve')
      or (app.has_permission(p_user, 'course.create') and exists (
        select 1 from public.lessons l join public.sections s on s.id = l.section_id
        join public.course_versions v on v.id = s.version_id join public.courses c on c.id = v.course_id
        where l.id = p_lesson and c.creator_id = p_user and c.deleted_at is null)))) then
    raise exception 'FORBIDDEN: You can''t watch this lesson.';
  end if;
  select a.provider_id into v_video from public.video_assets a
  where a.lesson_id = p_lesson and a.status = 'ready' order by a.created_at desc, a.id limit 1;
  if v_video is null then
    raise exception 'NOT_FOUND: This video is not ready yet.';
  end if;
  return v_video;
end $$;

grant execute on function public.prepare_video(uuid, uuid, bigint), public.add_video(uuid, uuid, text, bigint, inet, uuid),
  public.video_of_upload(uuid, uuid), public.video_to_play(uuid, uuid) to service_role;

-- The course page needs lesson IDs to link to free previews.
create or replace function public.course_detail(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'slug', c.slug, 'title', v.title, 'subtitle', v.subtitle, 'description', v.description,
    'outcomes', to_jsonb(v.outcomes), 'level', v.level, 'language', v.language,
    'price_paise', v.price_paise, 'validity_days', v.validity_days, 'rating_avg', c.rating_avg,
    'category_slug', cat.slug, 'category_name', cat.name, 'creator_name', app.public_creator_name(c.id),
    'creator_slug', (select pc.slug from app.public_creators() pc where pc.user_id = c.creator_id),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('title', s.title, 'lessons', coalesce((
        select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'type', l.type, 'is_preview', l.is_preview) order by l.position)
        from public.lessons l where l.section_id = s.id), '[]')) order by s.position)
      from public.sections s where s.version_id = v.id), '[]')
  )
  from public.courses c
  join public.course_versions v on v.id = c.published_version_id
  left join public.categories cat on cat.id = c.category_id
  where c.slug = p_slug and c.status = 'published' and c.deleted_at is null
$$;

-- P9 part 3: the creator's list of video lessons, and resuming an interrupted upload.

-- An unfinished upload of the same size is carried on, not started again.
create function public.resume_video(p_user uuid, p_lesson uuid, p_size bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('assetId', a.id, 'videoId', a.provider_id)
  from public.video_assets a
  where a.lesson_id = p_lesson and a.created_by = p_user and a.size_bytes = p_size
    and a.status = 'uploading' and a.created_at > now() - interval '24 hours'
  order by a.created_at desc, a.id limit 1
$$;
grant execute on function public.resume_video(uuid, uuid, bigint) to service_role;

-- The caller's own video lessons that can still be changed, with the newest upload of each.
create function public.my_video_lessons()
returns table (lesson_id uuid, course_title text, lesson_title text, asset_id uuid, status public.video_status, duration_s integer, max_bytes bigint)
language sql stable security definer set search_path = '' as $$
  select l.id, v.title, l.title, a.id, a.status, a.duration_s,
    (select (s2.value #>> '{}')::bigint from public.settings s2 where s2.key = 'video.max_bytes')
  from public.courses c
  join public.course_versions v on v.course_id = c.id and v.status in ('draft', 'changes_requested')
  join public.sections s on s.version_id = v.id
  join public.lessons l on l.section_id = s.id and l.type = 'video'
  left join lateral (select x.id, x.status, x.duration_s from public.video_assets x
    where x.lesson_id = l.id order by x.created_at desc, x.id limit 1) a on true
  where c.creator_id = (select auth.uid()) and c.deleted_at is null and (select app.i_can('course.create'))
  order by v.title, c.id, s.position, l.position
  limit 500
$$;
grant execute on function public.my_video_lessons() to authenticated;

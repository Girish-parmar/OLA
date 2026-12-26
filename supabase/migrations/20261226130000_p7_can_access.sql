-- P7 part 4: the one check in front of lesson content. P9 playback and file links call it.

-- Reads live data every time, so suspension and unpublishing apply at once.
-- p_user null means a visitor. Purchases and their expiry are added here in P13a.
create function public.can_access(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    join public.sections s on s.id = l.section_id
    join public.courses c on c.published_version_id = s.version_id
    where l.id = p_lesson and l.is_preview and c.status = 'published' and c.deleted_at is null
  ) and (p_user is null or exists (
    select 1 from public.profiles p
    where p.user_id = p_user and p.state in ('pending', 'active', 'deletion_requested') and p.deleted_at is null))
$$;
grant execute on function public.can_access(uuid, uuid) to service_role;

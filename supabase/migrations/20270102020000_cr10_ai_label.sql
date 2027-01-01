-- CR-10: the course page says when some material was made with AI. Only the line with uses_ai is new.
create or replace function public.course_detail(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'slug', c.slug, 'title', v.title, 'subtitle', v.subtitle, 'description', v.description,
    'outcomes', to_jsonb(v.outcomes), 'level', v.level, 'language', v.language,
    'uses_ai', coalesce(v.uses_ai, false), 'price_paise', v.price_paise, 'validity_days', v.validity_days, 'rating_avg', c.rating_avg,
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

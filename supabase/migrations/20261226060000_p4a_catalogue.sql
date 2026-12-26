-- P4a: course details shown on public pages, and the two catalogue reads.

create type public.course_level as enum ('beginner', 'intermediate', 'advanced', 'all_levels');

alter table public.course_versions
  add column subtitle text check (subtitle = btrim(subtitle) and char_length(subtitle) between 2 and 200),
  add column description text check (char_length(description) <= 5000),
  add column level public.course_level not null default 'all_levels',
  add column language text not null default 'en' check (language ~ '^[a-z]{2}$');

alter table public.courses add column is_featured boolean not null default false;

-- The only profile field the public may see, and only for a published course.
create function app.public_creator_name(p_course uuid) returns text
language sql stable security definer set search_path = '' as $$
  select pr.full_name
  from public.courses c join public.profiles pr on pr.user_id = c.creator_id
  where c.id = p_course and c.status = 'published' and c.deleted_at is null and pr.deleted_at is null
$$;
grant execute on function app.public_creator_name(uuid) to anon, authenticated;

create function public.catalogue_search(
  p_query text default null,
  p_category text default null,
  p_level public.course_level default null,
  p_language text default null,
  p_price text default null,
  p_min_rating numeric default null,
  p_featured boolean default null,
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 20
) returns table (
  slug text, title text, subtitle text, category_slug text, category_name text,
  level public.course_level, language text, price_paise bigint, validity_days integer,
  rating_avg numeric, creator_name text, total bigint
)
language sql stable security invoker set search_path = '' as $$
  select c.slug, v.title, v.subtitle, cat.slug, cat.name, v.level, v.language, v.price_paise, v.validity_days,
         c.rating_avg, app.public_creator_name(c.id), count(*) over ()
  from public.courses c
  join public.course_versions v on v.id = c.published_version_id
  left join public.categories cat on cat.id = c.category_id
  cross join lateral (
    select '%' || replace(replace(replace(left(btrim(p_query), 100), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  ) q
  where c.status = 'published' and c.deleted_at is null
    and (q.pattern is null or v.title ilike q.pattern or v.subtitle ilike q.pattern)
    and (p_category is null or cat.slug = p_category)
    and (p_level is null or v.level = p_level)
    and (p_language is null or v.language = p_language)
    and (p_price is null or (p_price = 'free' and v.price_paise = 0) or (p_price = 'paid' and v.price_paise > 0))
    and (p_min_rating is null or c.rating_avg >= p_min_rating)
    and (p_featured is null or c.is_featured = p_featured)
  order by
    case when p_sort = 'price_low' then v.price_paise end asc,
    case when p_sort = 'price_high' then v.price_paise end desc,
    case when p_sort = 'rating' then c.rating_avg end desc nulls last,
    c.created_at desc, c.id
  limit least(greatest(p_page_size, 1), 100)
  offset (least(greatest(p_page, 1), 1000) - 1) * least(greatest(p_page_size, 1), 100)
$$;

create function public.course_detail(p_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'slug', c.slug, 'title', v.title, 'subtitle', v.subtitle, 'description', v.description,
    'outcomes', to_jsonb(v.outcomes), 'level', v.level, 'language', v.language,
    'price_paise', v.price_paise, 'validity_days', v.validity_days, 'rating_avg', c.rating_avg,
    'category_slug', cat.slug, 'category_name', cat.name, 'creator_name', app.public_creator_name(c.id),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('title', s.title, 'lessons', coalesce((
        select jsonb_agg(jsonb_build_object('title', l.title, 'type', l.type, 'is_preview', l.is_preview) order by l.position)
        from public.lessons l where l.section_id = s.id), '[]')) order by s.position)
      from public.sections s where s.version_id = v.id), '[]')
  )
  from public.courses c
  join public.course_versions v on v.id = c.published_version_id
  left join public.categories cat on cat.id = c.category_id
  where c.slug = p_slug and c.status = 'published' and c.deleted_at is null
$$;

grant execute on function
  public.catalogue_search(text, text, public.course_level, text, text, numeric, boolean, text, integer, integer),
  public.course_detail(text)
to anon, authenticated;

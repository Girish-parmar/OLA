-- P5: public creator pages.

alter table public.profiles add column creator_slug text unique
  check (creator_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(creator_slug) between 2 and 120);
comment on column public.profiles.creator_slug is 'Address of the public creator page. Set by the server only.';

-- Creators anyone may see. The only profile fields that leave this function are name and slug.
create function app.public_creators() returns table (user_id uuid, slug text, name text, course_count bigint)
language sql stable security definer set search_path = '' as $$
  select pr.user_id, pr.creator_slug, pr.full_name, count(*)
  from public.profiles pr
  join public.courses c on c.creator_id = pr.user_id and c.status = 'published' and c.deleted_at is null
  where pr.creator_slug is not null and pr.full_name is not null and pr.deleted_at is null
  group by pr.user_id, pr.creator_slug, pr.full_name
$$;
grant execute on function app.public_creators() to anon, authenticated;

create function public.creator_list(p_slug text default null, p_limit integer default 100, p_offset integer default 0)
returns table (slug text, name text, course_count bigint)
language sql stable security invoker set search_path = '' as $$
  select pc.slug, pc.name, pc.course_count from app.public_creators() pc
  where p_slug is null or pc.slug = p_slug
  order by pc.course_count desc, pc.slug
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
$$;

-- Same function as P4a, with a creator filter and the creator's page address.
drop function public.catalogue_search(text, text, public.course_level, text, text, numeric, boolean, text, integer, integer);
create function public.catalogue_search(
  p_query text default null,
  p_category text default null,
  p_level public.course_level default null,
  p_language text default null,
  p_price text default null,
  p_min_rating numeric default null,
  p_featured boolean default null,
  p_creator text default null,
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
    and (p_creator is null or c.creator_id = (select pc.user_id from app.public_creators() pc where pc.slug = p_creator))
  order by
    case when p_sort = 'price_low' then v.price_paise end asc,
    case when p_sort = 'price_high' then v.price_paise end desc,
    case when p_sort = 'rating' then c.rating_avg end desc nulls last,
    c.created_at desc, c.id
  limit least(greatest(p_page_size, 1), 100)
  offset (least(greatest(p_page, 1), 1000) - 1) * least(greatest(p_page_size, 1), 100)
$$;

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
  public.creator_list(text, integer, integer),
  public.catalogue_search(text, text, public.course_level, text, text, numeric, boolean, text, text, integer, integer)
to anon, authenticated;

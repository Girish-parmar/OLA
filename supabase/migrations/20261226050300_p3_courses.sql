-- P3: categories, courses, versions, sections, lessons, files.

create type public.course_status as enum ('draft', 'published', 'unpublished', 'archived');
create type public.course_version_status as enum ('draft', 'submitted', 'changes_requested', 'approved', 'published', 'unpublished', 'archived');
create type public.regulated_topic as enum ('finance', 'health', 'law');
create type public.lesson_type as enum ('video', 'pdf', 'article', 'slides');
create type public.asset_kind as enum ('document', 'slides', 'caption', 'resource');
create type public.scan_status as enum ('pending', 'clean', 'infected', 'failed');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 120),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (user_id) on delete restrict,
  category_id uuid references public.categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 120),
  status public.course_status not null default 'draft',
  published_version_id uuid,
  regulated_topic public.regulated_topic,
  rating_avg numeric(3, 2) check (rating_avg between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint courses_published_has_version check (status <> 'published' or published_version_id is not null)
);
create index courses_creator_id_idx on public.courses (creator_id);
create index courses_category_id_idx on public.courses (category_id);
create index courses_public_idx on public.courses (created_at desc) where status = 'published' and deleted_at is null;

create table public.course_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete restrict,
  version_no integer not null check (version_no > 0),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 120),
  outcomes text[] not null default '{}',
  price_paise bigint not null default 0 check (price_paise = 0 or price_paise >= 100),
  validity_days integer check (validity_days between 1 and 3650),
  status public.course_version_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, version_no),
  unique (id, course_id)
);
comment on column public.course_versions.validity_days is 'Empty means lifetime access';
create unique index course_versions_one_published on public.course_versions (course_id) where status = 'published';

alter table public.courses add constraint courses_published_version_fk
  foreign key (published_version_id, id) references public.course_versions (id, course_id) on delete restrict;
create index courses_published_version_id_idx on public.courses (published_version_id);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.course_versions (id) on delete restrict,
  position integer not null check (position > 0),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (version_id, position) deferrable
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete restrict,
  position integer not null check (position > 0),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 120),
  type public.lesson_type not null,
  is_preview boolean not null default false,
  required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (section_id, position) deferrable
);
comment on table public.lessons is 'Public syllabus data only. Never add lesson content here.';

create table public.lesson_assets (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  kind public.asset_kind not null,
  storage_key text not null unique check (char_length(storage_key) between 1 and 500),
  scan_status public.scan_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lesson_assets_lesson_id_idx on public.lesson_assets (lesson_id);

create trigger categories_updated_at before update on public.categories for each row execute function app.set_updated_at();
create trigger courses_updated_at before update on public.courses for each row execute function app.set_updated_at();
create trigger course_versions_updated_at before update on public.course_versions for each row execute function app.set_updated_at();
create trigger sections_updated_at before update on public.sections for each row execute function app.set_updated_at();
create trigger lessons_updated_at before update on public.lessons for each row execute function app.set_updated_at();
create trigger lesson_assets_updated_at before update on public.lesson_assets for each row execute function app.set_updated_at();

create trigger courses_status before insert or update of status on public.courses
for each row execute function app.enforce_transition('status', 'draft', '{
  "draft": ["published"],
  "published": ["unpublished"],
  "unpublished": ["published", "archived"]
}');
create trigger course_versions_status before insert or update of status on public.course_versions
for each row execute function app.enforce_transition('status', 'draft', '{
  "draft": ["submitted"],
  "submitted": ["changes_requested", "approved"],
  "changes_requested": ["submitted"],
  "approved": ["published"],
  "published": ["unpublished"],
  "unpublished": ["published", "archived"]
}');
create trigger lesson_assets_scan before insert or update of scan_status on public.lesson_assets
for each row execute function app.enforce_transition('scan_status', 'pending', '{
  "pending": ["clean", "infected", "failed"],
  "failed": ["pending"]
}');

-- Security definer avoids policies calling each other in a loop.
create function app.owns_or_views_version(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.i_can('course.view') or exists (
    select 1 from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = p_version and c.creator_id = (select auth.uid()) and c.deleted_at is null
  )
$$;
create function app.can_read_version(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses c
    where c.published_version_id = p_version and c.status = 'published' and c.deleted_at is null
  ) or app.owns_or_views_version(p_version)
$$;
create function app.section_version(p_section uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.version_id from public.sections s where s.id = p_section
$$;
create function app.lesson_version(p_lesson uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.version_id from public.lessons l join public.sections s on s.id = l.section_id where l.id = p_lesson
$$;
grant execute on function app.owns_or_views_version(uuid), app.can_read_version(uuid),
  app.section_version(uuid), app.lesson_version(uuid) to anon, authenticated;

alter table public.categories enable row level security;
alter table public.courses enable row level security;
alter table public.course_versions enable row level security;
alter table public.sections enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_assets enable row level security;

grant select on public.categories, public.courses, public.course_versions, public.sections, public.lessons to anon, authenticated;
grant select on public.lesson_assets to authenticated;
grant select, insert, update on public.categories, public.courses, public.course_versions to service_role;
grant select, insert, update, delete on public.sections, public.lessons, public.lesson_assets to service_role;

create policy categories_read on public.categories for select to anon, authenticated using (deleted_at is null);
create policy courses_read on public.courses for select to anon, authenticated
  using (
    (status = 'published' and deleted_at is null)
    or (creator_id = (select auth.uid()) and deleted_at is null)
    or (select app.i_can('course.view'))
  );
create policy course_versions_read on public.course_versions for select to anon, authenticated using (app.can_read_version(id));
create policy sections_read on public.sections for select to anon, authenticated using (app.can_read_version(version_id));
create policy lessons_read on public.lessons for select to anon, authenticated using (app.can_read_version(app.section_version(section_id)));
create policy lesson_assets_read on public.lesson_assets for select to authenticated using (app.owns_or_views_version(app.lesson_version(lesson_id)));

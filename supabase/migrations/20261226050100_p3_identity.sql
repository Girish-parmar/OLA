-- P3: profiles, roles, permissions.

create type public.user_state as enum ('pending', 'active', 'suspended', 'banned', 'deletion_requested', 'deleted');

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete restrict,
  full_name text check (full_name = btrim(full_name) and char_length(full_name) between 2 and 120 and full_name !~ '[[:cntrl:]]'),
  dob date check (dob >= date '1900-01-01'),
  state public.user_state not null default 'pending',
  locale text not null default 'en' check (locale in ('en', 'hi')),
  is_minor boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 120),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z_]*\.(view|create|edit|delete|approve|export|assign|refund|suspend|publish)$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, permission_id)
);
create index role_permissions_permission_id_idx on public.role_permissions (permission_id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  role_id uuid not null references public.roles (id) on delete restrict,
  expires_at timestamptz,
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  granted_by uuid references public.profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, role_id)
);
create index user_roles_role_id_idx on public.user_roles (role_id);
create index user_roles_granted_by_idx on public.user_roles (granted_by);

create trigger profiles_updated_at before update on public.profiles for each row execute function app.set_updated_at();
create trigger roles_updated_at before update on public.roles for each row execute function app.set_updated_at();
create trigger permissions_updated_at before update on public.permissions for each row execute function app.set_updated_at();
create trigger role_permissions_updated_at before update on public.role_permissions for each row execute function app.set_updated_at();
create trigger user_roles_updated_at before update on public.user_roles for each row execute function app.set_updated_at();

create trigger profiles_state before insert or update of state on public.profiles
for each row execute function app.enforce_transition('state', 'pending', '{
  "pending": ["active"],
  "active": ["suspended", "banned", "deletion_requested"],
  "suspended": ["active", "banned"],
  "deletion_requested": ["active", "deleted"]
}');

create function app.set_is_minor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.dob > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'VALIDATION_FAILED: dob is in the future' using errcode = 'check_violation';
  end if;
  new.is_minor := new.dob > ((now() at time zone 'Asia/Kolkata')::date - interval '18 years');
  return new;
end $$;
create trigger profiles_is_minor before insert or update of dob, is_minor on public.profiles
for each row execute function app.set_is_minor();

-- The four system roles. P6 adds the full permission list.
insert into public.roles (key, name, is_system) values
  ('super_admin', 'SupAdmin', true),
  ('admin', 'Admin', true),
  ('creator', 'Creator', true),
  ('user', 'User', true);

insert into public.permissions (key) values
  ('user.view'), ('role.view'), ('audit.view'), ('setting.view'), ('course.view');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.key = 'super_admin'
   or (r.key = 'admin' and p.key in ('user.view', 'role.view', 'setting.view', 'course.view'));

create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id);
  insert into public.user_roles (user_id, role_id, reason)
  select new.id, r.id, 'Default role given at sign-up' from public.roles r where r.key = 'user';
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function app.handle_new_user();

-- The only permission check. Reads live data, so expiry and suspension apply at once.
create function app.has_permission(p_user uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles pr on pr.user_id = ur.user_id
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = p_user
      and p.key = p_permission
      and (ur.expires_at is null or ur.expires_at > now())
      and pr.state = 'active'
      and pr.deleted_at is null
  )
$$;

-- For policies: asks only about the caller, so nobody can probe someone else.
create function app.i_can(p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_permission((select auth.uid()), p_permission)
$$;
grant execute on function app.i_can(text) to anon, authenticated;

create function public.my_permissions() returns setof text
language sql stable security definer set search_path = '' as $$
  select p.key from public.permissions p where app.i_can(p.key) order by p.key
$$;
grant execute on function public.my_permissions() to authenticated;

create function public.check_permission(p_user uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_permission(p_user, p_permission)
$$;
grant execute on function public.check_permission(uuid, text) to service_role;

alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;

grant select on public.profiles, public.roles, public.permissions, public.role_permissions, public.user_roles to authenticated;
grant update (full_name, locale) on public.profiles to authenticated;
grant select, insert, update on public.profiles, public.roles, public.permissions to service_role;
grant select, insert, update, delete on public.role_permissions, public.user_roles to service_role;

create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('user.view')));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid()) and state in ('pending', 'active') and deleted_at is null)
  with check (user_id = (select auth.uid()));
create policy roles_read on public.roles for select to authenticated using ((select app.i_can('role.view')));
create policy permissions_read on public.permissions for select to authenticated using ((select app.i_can('role.view')));
create policy role_permissions_read on public.role_permissions for select to authenticated using ((select app.i_can('role.view')));
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('role.view')));

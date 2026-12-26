-- P6: Release 1 rights, role assignment, and the rules that protect them.

insert into public.permissions (key) values
  ('user.edit'), ('user.suspend'), ('user.export'),
  ('role.assign'), ('admin.assign'),
  ('creator.view'), ('creator.approve'),
  ('course.create'), ('course.edit'), ('course.approve'), ('course.publish'),
  ('order.view'), ('order.refund'), ('order.export'),
  ('certificate.view'), ('certificate.edit'),
  ('ticket.view'), ('ticket.edit'), ('ticket.assign'), ('ticket.export'),
  ('moderation.view'), ('moderation.edit'),
  ('policy.view'), ('policy.edit'), ('policy.publish'),
  ('consent.view'), ('consent.export'),
  ('notification.view'), ('notification.edit'),
  ('report.view'), ('report.export'),
  ('traffic.view'), ('traffic.edit'),
  ('setting.edit'), ('flag.view'), ('flag.edit'),
  ('audit.export');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.key = 'super_admin' and (p.key like '%.view' or p.key like '%.export' or p.key in ('role.assign', 'admin.assign', 'flag.edit')))
   or (r.key = 'admin' and (
        (p.key like '%.view' and p.key <> 'audit.view')
        or p.key in ('user.edit', 'user.suspend', 'role.assign', 'creator.approve', 'course.edit', 'course.approve', 'course.publish',
          'order.refund', 'certificate.edit', 'ticket.edit', 'ticket.assign', 'moderation.edit', 'policy.edit', 'policy.publish',
          'notification.edit', 'traffic.edit', 'setting.edit')))
   or (r.key = 'creator' and p.key = 'course.create')
on conflict (role_id, permission_id) do nothing;

-- Roles change only through the functions below.
revoke insert, update, delete on public.user_roles, public.role_permissions from service_role;

create function app.role_has(p_role uuid, p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.role_permissions rp join public.permissions p on p.id = rp.permission_id
    where rp.role_id = p_role and p.key = p_permission)
$$;

-- A protected role can give roles to others.
create function app.role_is_protected(p_role uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.role_has(p_role, 'role.assign') or app.role_has(p_role, 'admin.assign')
$$;

create function app.lock_role_changes() returns void
language sql set search_path = '' as $$ select pg_advisory_xact_lock(hashtext('app.role_changes')) $$;

-- Nobody changes their own role, whatever code is running.
create function app.block_own_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(new.user_id, old.user_id)::text = current_setting('app.actor_id', true)
     or (tg_op <> 'DELETE' and new.granted_by = new.user_id) then
    raise exception 'FORBIDDEN: You cannot change your own role.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger user_roles_not_own before insert or update or delete on public.user_roles
for each row execute function app.block_own_role();

-- One active person must always keep the right to appoint admins, with no end date.
create function app.keep_last_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_affected boolean;
begin
  if tg_table_name = 'user_roles' then
    v_affected := old.expires_at is null and app.role_has(old.role_id, 'admin.assign');
  elsif tg_table_name = 'profiles' then
    v_affected := old.state = 'active' and old.deleted_at is null and (new.state <> 'active' or new.deleted_at is not null)
      and exists (select 1 from public.user_roles ur where ur.user_id = old.user_id and ur.expires_at is null and app.role_has(ur.role_id, 'admin.assign'));
  else
    v_affected := exists (select 1 from public.permissions p where p.id = old.permission_id and p.key = 'admin.assign');
  end if;
  if not v_affected then return null; end if;

  perform app.lock_role_changes();
  if not exists (
    select 1 from public.user_roles ur join public.profiles pr on pr.user_id = ur.user_id
    where ur.expires_at is null and pr.state = 'active' and pr.deleted_at is null and app.role_has(ur.role_id, 'admin.assign')
  ) then
    raise exception 'FORBIDDEN: The last super admin cannot be removed.' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger user_roles_last_owner after update or delete on public.user_roles
for each row execute function app.keep_last_owner();
create trigger profiles_last_owner after update of state, deleted_at on public.profiles
for each row execute function app.keep_last_owner();
create trigger role_permissions_last_owner after update or delete on public.role_permissions
for each row execute function app.keep_last_owner();

create function app.check_role_change(p_actor uuid, p_user uuid, p_role uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.lock_role_changes();
  perform set_config('app.actor_id', p_actor::text, true);

  if not app.has_permission(p_actor, 'role.assign') then
    raise exception 'FORBIDDEN: You do not have permission to do this.' using errcode = 'P0001';
  end if;
  if p_actor = p_user then
    raise exception 'FORBIDDEN: You cannot change your own role.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.roles r where r.id = p_role) then
    raise exception 'NOT_FOUND: This role does not exist.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles pr where pr.user_id = p_user and pr.deleted_at is null) then
    raise exception 'NOT_FOUND: This person does not exist.' using errcode = 'P0001';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.' using errcode = 'P0001';
  end if;

  if not app.has_permission(p_actor, 'admin.assign') then
    if app.role_is_protected(p_role)
       or exists (select 1 from public.user_roles ur where ur.user_id = p_user
         and (ur.expires_at is null or ur.expires_at > now()) and app.role_is_protected(ur.role_id)) then
      raise exception 'FORBIDDEN: Only a super admin can change this person or role.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.role_permissions rp join public.permissions p on p.id = rp.permission_id
       where rp.role_id = p_role and not app.has_permission(p_actor, p.key)) then
      raise exception 'FORBIDDEN: This role has rights that you do not have.' using errcode = 'P0001';
    end if;
  end if;
end $$;

create function public.assign_role(
  p_actor uuid, p_user uuid, p_role uuid, p_expires_at timestamptz, p_reason text, p_ip inet, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_before jsonb;
  v_after public.user_roles;
begin
  perform app.check_role_change(p_actor, p_user, p_role, p_reason);
  if p_expires_at <= now() then
    raise exception 'VALIDATION_FAILED: The end date must be in the future.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles pr where pr.user_id = p_user and pr.state = 'active') then
    raise exception 'INVALID_STATE: This account is not active.' using errcode = 'P0001';
  end if;

  select to_jsonb(ur) into v_before from public.user_roles ur where ur.user_id = p_user and ur.role_id = p_role;
  insert into public.user_roles (user_id, role_id, expires_at, reason, granted_by)
  values (p_user, p_role, p_expires_at, btrim(p_reason), p_actor)
  on conflict (user_id, role_id) do update
    set expires_at = excluded.expires_at, reason = excluded.reason, granted_by = excluded.granted_by
  returning * into v_after;

  perform public.record_audit(p_actor, 'assign-role', 'user_roles', v_after.id, v_before, to_jsonb(v_after), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_role_changed', jsonb_build_object('userId', p_user, 'roleId', p_role, 'change', 'assigned'));
  return jsonb_build_object('userId', v_after.user_id, 'roleId', v_after.role_id, 'expiresAt', v_after.expires_at);
end $$;

create function public.revoke_role(
  p_actor uuid, p_user uuid, p_role uuid, p_reason text, p_ip inet, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_before public.user_roles;
begin
  perform app.check_role_change(p_actor, p_user, p_role, p_reason);
  delete from public.user_roles ur where ur.user_id = p_user and ur.role_id = p_role returning * into v_before;
  if v_before.id is null then
    raise exception 'NOT_FOUND: This person does not have this role.' using errcode = 'P0001';
  end if;

  perform public.record_audit(p_actor, 'revoke-role', 'user_roles', v_before.id, to_jsonb(v_before),
    jsonb_build_object('reason', btrim(p_reason)), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_role_changed', jsonb_build_object('userId', p_user, 'roleId', p_role, 'change', 'revoked'));
  return jsonb_build_object('userId', p_user, 'roleId', p_role);
end $$;

grant execute on function
  public.assign_role(uuid, uuid, uuid, timestamptz, text, inet, uuid),
  public.revoke_role(uuid, uuid, uuid, text, inet, uuid)
to service_role;

-- Without a query: people who hold a role with staff rights. With one: anyone whose name matches, or whose email is exactly that.
create function app.people_with_roles(p_query text, p_limit integer)
returns table (user_id uuid, full_name text, masked_email text, state public.user_state, is_self boolean, roles jsonb, total bigint)
language sql stable security definer set search_path = '' as $$
  select pr.user_id, pr.full_name, left(u.email, 1) || '***@' || split_part(u.email, '@', 2), pr.state, pr.user_id = (select auth.uid()),
    coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'expires_at', ur.expires_at, 'reason', ur.reason) order by r.name)
      from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = pr.user_id), '[]'),
    count(*) over ()
  from public.profiles pr join auth.users u on u.id = pr.user_id
  cross join lateral (select nullif(left(btrim(p_query), 254), '') as text) q
  where (select app.i_can('user.view')) and (select app.i_can('role.view')) and pr.deleted_at is null
    and case when q.text is null
      then exists (select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id where ur.user_id = pr.user_id)
      else lower(u.email) = lower(q.text)
        or pr.full_name ilike '%' || replace(replace(replace(q.text, '\', '\\'), '%', '\%'), '_', '\_') || '%' end
  order by pr.full_name nulls last, pr.user_id
  limit least(greatest(p_limit, 1), 100)
$$;
grant execute on function app.people_with_roles(text, integer) to authenticated;

create function public.people_with_roles(p_query text default null, p_limit integer default 50)
returns table (user_id uuid, full_name text, masked_email text, state public.user_state, is_self boolean, roles jsonb, total bigint)
language sql stable security invoker set search_path = '' as $$
  select * from app.people_with_roles(p_query, p_limit)
$$;
grant execute on function public.people_with_roles(text, integer) to authenticated;

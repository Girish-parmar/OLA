-- P6 (CR-4): custom roles.

revoke insert, update on public.roles from service_role;
create unique index roles_name_lower_idx on public.roles (lower(name));

create function app.check_role_admin(p_actor uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.lock_role_changes();
  perform set_config('app.actor_id', p_actor::text, true);
  if not app.has_permission(p_actor, 'admin.assign') then
    raise exception 'FORBIDDEN: You do not have permission to do this.' using errcode = 'P0001';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.' using errcode = 'P0001';
  end if;
end $$;

create function app.role_rights(p_role uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.key order by p.key), '{}') from public.role_permissions rp
  join public.permissions p on p.id = rp.permission_id where rp.role_id = p_role
$$;

create function public.create_role(
  p_actor uuid, p_name text, p_clone uuid, p_reason text, p_ip inet, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_name);
  v_key text;
  v_role public.roles;
begin
  perform app.check_role_admin(p_actor, p_reason);
  if v_name is null or char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then
    raise exception 'VALIDATION_FAILED: Give a name of 2 to 120 characters.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.roles r where lower(r.name) = lower(v_name)) then
    raise exception 'VALIDATION_FAILED: A role with this name already exists.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.roles r where r.id = p_clone) then
    raise exception 'NOT_FOUND: The role to copy does not exist.' using errcode = 'P0001';
  end if;
  if app.role_has(p_clone, 'admin.assign') then
    raise exception 'FORBIDDEN: A role that can appoint admins cannot be copied.' using errcode = 'P0001';
  end if;

  v_key := left(btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '_', 'g'), '_'), 40);
  if v_key !~ '^[a-z][a-z0-9_]+$' then v_key := 'role'; end if;
  if v_key = 'role' or exists (select 1 from public.roles r where r.key = v_key) then
    v_key := v_key || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  end if;

  insert into public.roles (key, name) values (v_key, v_name) returning * into v_role;
  insert into public.role_permissions (role_id, permission_id)
  select v_role.id, rp.permission_id from public.role_permissions rp where rp.role_id = p_clone;

  perform public.record_audit(p_actor, 'create-role', 'roles', v_role.id, null,
    jsonb_build_object('name', v_name, 'copiedFrom', p_clone, 'rights', app.role_rights(v_role.id), 'reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('roleId', v_role.id, 'name', v_role.name);
end $$;

create function public.update_role(
  p_actor uuid, p_role uuid, p_add text[], p_remove text[], p_reason text, p_ip inet, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_add text[] := coalesce(p_add, '{}');
  v_remove text[] := coalesce(p_remove, '{}');
  v_key text;
  v_before text[];
begin
  perform app.check_role_admin(p_actor, p_reason);
  select r.key into v_key from public.roles r where r.id = p_role;
  if v_key is null then
    raise exception 'NOT_FOUND: This role does not exist.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.user_roles ur where ur.user_id = p_actor and ur.role_id = p_role) then
    raise exception 'FORBIDDEN: You cannot change a role that you hold.' using errcode = 'P0001';
  end if;
  if app.role_has(p_role, 'admin.assign') then
    raise exception 'FORBIDDEN: This role cannot be changed.' using errcode = 'P0001';
  end if;
  if 'admin.assign' = any (v_add || v_remove) then
    raise exception 'FORBIDDEN: The right to appoint admins cannot be changed here.' using errcode = 'P0001';
  end if;
  -- Every new account gets this role (app.handle_new_user), so a right here would reach everyone.
  if v_key = 'user' and cardinality(v_add) > 0 then
    raise exception 'FORBIDDEN: Everyone has this role, so it cannot be given staff rights.' using errcode = 'P0001';
  end if;
  if cardinality(v_add) + cardinality(v_remove) = 0 or v_add && v_remove then
    raise exception 'VALIDATION_FAILED: Choose rights to add or remove.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_add || v_remove) k where not exists (select 1 from public.permissions p where p.key = k)) then
    raise exception 'NOT_FOUND: This right does not exist.' using errcode = 'P0001';
  end if;

  v_before := app.role_rights(p_role);
  delete from public.role_permissions rp using public.permissions p
  where rp.role_id = p_role and rp.permission_id = p.id and p.key = any (v_remove);
  insert into public.role_permissions (role_id, permission_id)
  select p_role, p.id from public.permissions p where p.key = any (v_add)
  on conflict (role_id, permission_id) do nothing;
  update public.roles set updated_at = now() where id = p_role;

  perform public.record_audit(p_actor, 'update-role', 'roles', p_role, jsonb_build_object('rights', v_before),
    jsonb_build_object('rights', app.role_rights(p_role), 'reason', btrim(p_reason)), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_role_changed', jsonb_build_object('roleId', p_role, 'change', 'rights'));
  return jsonb_build_object('roleId', p_role, 'rights', app.role_rights(p_role));
end $$;

grant execute on function
  public.create_role(uuid, text, uuid, text, inet, uuid),
  public.update_role(uuid, uuid, text[], text[], text, inet, uuid)
to service_role;

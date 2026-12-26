-- P7 part 2: two-step sign-in, checked in the database.

-- Required for anyone who can give roles, and for anyone who has set it up.
create function app.needs_two_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status = 'verified' and f.factor_type = 'totp')
    or exists (select 1 from public.user_roles ur where ur.user_id = p_user
      and (ur.expires_at is null or ur.expires_at > now()) and app.role_is_protected(ur.role_id))
$$;

create function app.second_step_done() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;

-- Every policy asks through this, so rights disappear without the second step.
create or replace function app.i_can(p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_permission((select auth.uid()), p_permission)
    and (app.second_step_done() or not app.needs_two_step((select auth.uid())))
$$;

create function public.check_two_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.needs_two_step(p_user)
$$;
grant execute on function public.check_two_step(uuid) to service_role;

-- What the signed-in person still has to do. Asks only about the caller.
create function public.my_two_step() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'required', exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid())
      and (ur.expires_at is null or ur.expires_at > now()) and app.role_is_protected(ur.role_id)),
    'step', case
      when app.second_step_done() or not app.needs_two_step((select auth.uid())) then 'done'
      when exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified' and f.factor_type = 'totp') then 'verify'
      else 'setup' end)
$$;
grant execute on function public.my_two_step() to authenticated;

create function app.audit_two_step() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row auth.mfa_factors := coalesce(new, old);
  v_action text := case when tg_op = 'DELETE' then 'two-step.removed' else 'two-step.added' end;
begin
  if v_row.status = 'verified' and (tg_op <> 'UPDATE' or old.status <> 'verified')
     and exists (select 1 from public.profiles p where p.user_id = v_row.user_id) then
    perform public.record_audit(v_row.user_id, v_action, 'mfa_factors', v_row.id, null,
      jsonb_build_object('type', v_row.factor_type::text), null, null);
  end if;
  return coalesce(new, old);
end $$;
create trigger mfa_factors_audit after insert or update of status or delete on auth.mfa_factors
for each row execute function app.audit_two_step();

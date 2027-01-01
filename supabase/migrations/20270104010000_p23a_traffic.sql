-- P23a: switches, maintenance, redirects.

insert into public.feature_flags (key, enabled) values ('maintenance', false), ('sign_ups', true);
-- From here on only set_flag changes a switch, so each change has a person, a code and a reason.
revoke insert, update on public.feature_flags from service_role;

create function app.flag_on(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from public.feature_flags f where f.key = p_key), false)
$$;

-- True when maintenance is on and this person is not one of the staff who work on the site.
create function public.site_paused(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.flag_on('maintenance')
    and not coalesce(app.has_permission(p_user, 'flag.view') or app.has_permission(p_user, 'flag.edit'), false)
$$;
grant execute on function public.site_paused(uuid) to service_role;

create function public.set_flag(p_user uuid, p_session uuid, p_key text, p_enabled boolean, p_reason text, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_flag public.feature_flags;
begin
  perform app.need(p_user, 'flag.edit');
  -- A code from the authenticator app, entered in this same session a moment ago.
  if not exists (
    select 1 from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id
    where s.id = p_session and s.user_id = p_user and c.authentication_method = 'totp' and c.updated_at > now() - interval '5 minutes'
  ) then
    raise exception 'MFA_REQUIRED: Enter a new code from your authenticator app.';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  select * into v_flag from public.feature_flags f where f.key = p_key for update;
  if v_flag.id is null then
    raise exception 'NOT_FOUND: There is no such switch.';
  end if;
  if p_enabled is null or v_flag.enabled = p_enabled then
    raise exception 'INVALID_STATE: The switch is already set that way. Reload the page.';
  end if;
  update public.feature_flags set enabled = p_enabled where id = v_flag.id;
  perform public.record_audit(p_user, 'flag.changed', 'feature_flags', v_flag.id,
    jsonb_build_object('key', p_key, 'enabled', v_flag.enabled),
    jsonb_build_object('key', p_key, 'enabled', p_enabled, 'reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('key', p_key, 'value', p_enabled);
end $$;
grant execute on function public.set_flag(uuid, uuid, text, boolean, text, inet, uuid) to service_role;

-- As in P7, and now also refused while sign-ups are switched off.
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_text text := new.raw_user_meta_data ->> 'dob';
  v_dob date;
begin
  if not app.flag_on('sign_ups') then
    raise exception 'FEATURE_DISABLED: New accounts are closed for now.';
  end if;
  if v_text is not null then
    v_dob := v_text::date;
    -- Adults only in Release 1. Refusing here means nothing about a child is stored.
    if v_dob > (now() at time zone 'Asia/Kolkata')::date - interval '18 years' then
      raise exception 'CONSENT_REQUIRED: You must be 18 or older.';
    end if;
  end if;

  insert into public.profiles (user_id, dob) values (new.id, v_dob);
  insert into public.user_roles (user_id, role_id, reason)
  select new.id, r.id, 'Default role given at sign-up' from public.roles r where r.key = 'user';
  if new.email_confirmed_at is not null and v_dob is not null then
    update public.profiles set state = 'active' where user_id = new.id;
  end if;
  return new;
end $$;

create table public.redirects (
  id uuid primary key default gen_random_uuid(),
  from_path text not null unique check (
    char_length(from_path) <= 300 and from_path ~ '^/[A-Za-z0-9._~%-][A-Za-z0-9._~%/-]*$'
    and from_path !~ '^/(admin|super|api|sign-in|two-step|reset|confirm|maintenance)(/|$)'),
  to_path text not null check (char_length(to_path) <= 300 and to_path ~ '^/([A-Za-z0-9._~%-][A-Za-z0-9._~%/-]*)?$'),
  code integer not null check (code in (301, 302)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger redirects_updated_at before update on public.redirects for each row execute function app.set_updated_at();

create function app.refuse_redirect_loop() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_path text := new.to_path;
  v_seen text[] := array[new.from_path];
begin
  -- One at a time, so that two new redirects cannot close a loop together.
  perform pg_advisory_xact_lock(hashtext('redirects'));
  while v_path is not null loop
    if v_path = any (v_seen) then
      raise exception 'VALIDATION_FAILED: This redirect leads back to itself.' using errcode = 'check_violation';
    end if;
    v_seen := v_seen || v_path;
    v_path := (select r.to_path from public.redirects r where r.from_path = v_path and r.id <> new.id);
  end loop;
  return new;
end $$;
create trigger redirects_no_loop before insert or update on public.redirects for each row execute function app.refuse_redirect_loop();

alter table public.redirects enable row level security;
grant select on public.redirects to authenticated;
create policy redirects_read on public.redirects for select to authenticated using ((select app.i_can('traffic.view')));

-- What the website needs before it shows a page. Nothing here is private.
create function public.site_rules() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'flags', (select coalesce(jsonb_object_agg(f.key, f.enabled), '{}') from public.feature_flags f),
    'redirects', (select coalesce(jsonb_object_agg(r.from_path, jsonb_build_object('to', r.to_path, 'code', r.code)), '{}') from public.redirects r))
$$;
grant execute on function public.site_rules() to anon, authenticated;

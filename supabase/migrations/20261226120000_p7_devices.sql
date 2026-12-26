-- P7 part 3: device list, at most 2 sessions, 30-minute idle limit for staff.

create type public.session_event as enum ('signed_in', 'signed_out', 'replaced', 'revoked');

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null unique,
  label text not null check (char_length(label) between 1 and 100),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index devices_user_id_idx on public.devices (user_id);

create table public.sessions_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  event public.session_event not null,
  ip inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sessions_log_user_id_idx on public.sessions_log (user_id);

create trigger devices_updated_at before update on public.devices for each row execute function app.set_updated_at();
alter table public.devices enable row level security;
alter table public.sessions_log enable row level security;
-- No browser role reads these tables. A person sees their own devices through my_devices().

create function app.device_label(p_agent text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(concat_ws(' on ',
    case when p_agent ~ 'Edg[A-Za-z]*/' then 'Edge' when p_agent ~ 'Firefox|FxiOS' then 'Firefox'
      when p_agent ~ 'Chrome|CriOS' then 'Chrome' when p_agent ~ 'Safari' then 'Safari' end,
    case when p_agent ~ 'Android' then 'Android' when p_agent ~ 'iPhone' then 'iPhone' when p_agent ~ 'iPad' then 'iPad'
      when p_agent ~ 'Windows' then 'Windows' when p_agent ~ 'Mac OS' then 'Mac' when p_agent ~ 'Linux' then 'Linux' end), ''),
    'Unknown device')
$$;

create function app.session_started() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One sign-in at a time per person, so two at once cannot both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('session:' || new.user_id::text));
  insert into public.devices (user_id, session_id, label) values (new.user_id, new.id, app.device_label(new.user_agent));
  insert into public.sessions_log (user_id, session_id, event, ip) values (new.user_id, new.id, 'signed_in', new.ip);
  perform set_config('app.session_end', 'replaced', true);
  delete from auth.sessions s where s.id in (
    select o.id from auth.sessions o left join public.devices d on d.session_id = o.id
    where o.user_id = new.user_id and o.id <> new.id
    order by coalesce(d.last_seen_at, o.created_at) desc offset 1);
  perform set_config('app.session_end', '', true);
  return new;
end $$;

create function app.session_ended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Nothing to record when the whole account is being removed.
  if exists (select 1 from auth.users u where u.id = old.user_id) then
    update public.devices set revoked_at = now() where session_id = old.id and revoked_at is null;
    insert into public.sessions_log (user_id, session_id, event)
    values (old.user_id, old.id, coalesce(nullif(current_setting('app.session_end', true), ''), 'signed_out')::public.session_event);
  end if;
  return old;
end $$;

create trigger sessions_started after insert on auth.sessions for each row execute function app.session_started();
create trigger sessions_ended after delete on auth.sessions for each row execute function app.session_ended();

-- A session is over when it is gone, or when a staff member has been away for 30 minutes.
create function app.session_alive(p_user uuid, p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = p_session and s.user_id = p_user)
    and not (
      exists (select 1 from public.user_roles ur where ur.user_id = p_user
        and (ur.expires_at is null or ur.expires_at > now()) and app.role_is_protected(ur.role_id))
      and exists (select 1 from public.devices d where d.session_id = p_session and d.last_seen_at < now() - interval '30 minutes'))
$$;

-- Runs before every request to the data API, so an ended session stops at once, not when its token expires.
create function public.check_session() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if v_claims ->> 'role' = 'authenticated'
     and not app.session_alive((v_claims ->> 'sub')::uuid, (v_claims ->> 'session_id')::uuid) then
    raise sqlstate 'PT401' using message = 'Your session has ended. Sign in again.';
  end if;
end $$;
grant execute on function public.check_session() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.check_session';
notify pgrst, 'reload config';

-- The website calls this on each page, so being away is measured from the last page or action.
create function public.touch_session() returns void
language sql security definer set search_path = '' as $$
  update public.devices set last_seen_at = now()
  where session_id = ((select auth.jwt()) ->> 'session_id')::uuid and user_id = (select auth.uid())
    and last_seen_at < now() - interval '1 minute'
$$;
grant execute on function public.touch_session() to authenticated;

-- The same check for server actions, which do not pass through the data API.
create function public.use_session(p_user uuid, p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not app.session_alive(p_user, p_session) then
    return false;
  end if;
  update public.devices set last_seen_at = now()
  where session_id = p_session and last_seen_at < now() - interval '1 minute';
  return true;
end $$;

-- Sign-in runs on the server, so the browser's name and address are passed on here.
create function public.note_sign_in(p_session uuid, p_agent text, p_ip inet) returns void
language sql security definer set search_path = '' as $$
  update public.devices set label = app.device_label(p_agent) where session_id = p_session;
  update public.sessions_log set ip = p_ip where session_id = p_session and event = 'signed_in';
$$;

create function public.my_devices()
returns table (id uuid, label text, last_seen_at timestamptz, current boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.label, d.last_seen_at, d.session_id = ((select auth.jwt()) ->> 'session_id')::uuid
  from public.devices d
  where d.user_id = (select auth.uid()) and d.revoked_at is null
  order by d.last_seen_at desc
$$;
grant execute on function public.my_devices() to authenticated;

-- p_device null means every session of this person, including the one asking.
create function public.revoke_sessions(p_user uuid, p_device uuid, p_ip inet) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  perform set_config('app.session_end', 'revoked', true);
  delete from auth.sessions s where s.user_id = p_user and (p_device is null or s.id =
    (select d.session_id from public.devices d where d.id = p_device and d.user_id = p_user));
  get diagnostics v_count = row_count;
  perform set_config('app.session_end', '', true);
  if p_device is not null and v_count = 0 then
    raise exception 'NOT_FOUND: That device is not signed in.';
  end if;
  update public.sessions_log l set ip = p_ip where l.user_id = p_user and l.event = 'revoked' and l.created_at = now();
  return jsonb_build_object('count', v_count);
end $$;

grant execute on function public.use_session(uuid, uuid), public.note_sign_in(uuid, text, inet),
  public.revoke_sessions(uuid, uuid, inet) to service_role;

-- P3: audit log, settings, flags, jobs, idempotency, rate limits.

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (user_id) on delete restrict,
  action text not null check (char_length(action) between 3 and 100),
  entity text not null check (char_length(entity) between 2 and 100),
  entity_id uuid,
  before jsonb,
  after jsonb,
  ip inet,
  request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_logs_actor_id_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create trigger audit_logs_insert_only before update or delete on public.audit_logs for each row execute function app.reject_change();
create trigger audit_logs_no_truncate before truncate on public.audit_logs for each statement execute function app.reject_change();

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_.]{1,99}$'),
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_.]{1,99}$'),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create type public.job_status as enum ('queued', 'running', 'done', 'failed');
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{1,99}$'),
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  status public.job_status not null default 'queued',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_due_idx on public.jobs (run_at) where status = 'queued';

create table public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null check (key ~ '^[A-Za-z0-9_-]{8,100}$'),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  action text not null,
  request_hash text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, action, key)
);
create index idempotency_keys_created_at_idx on public.idempotency_keys (created_at);

create table public.rate_limits (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (char_length(bucket) between 1 and 200),
  window_start timestamptz not null,
  count integer not null default 1 check (count > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, window_start)
);
create index rate_limits_window_start_idx on public.rate_limits (window_start);

create trigger settings_updated_at before update on public.settings for each row execute function app.set_updated_at();
create trigger feature_flags_updated_at before update on public.feature_flags for each row execute function app.set_updated_at();
create trigger jobs_updated_at before update on public.jobs for each row execute function app.set_updated_at();
create trigger idempotency_keys_updated_at before update on public.idempotency_keys for each row execute function app.set_updated_at();
create trigger rate_limits_updated_at before update on public.rate_limits for each row execute function app.set_updated_at();

create trigger jobs_status before insert or update of status on public.jobs
for each row execute function app.enforce_transition('status', 'queued', '{
  "queued": ["running"],
  "running": ["done", "failed", "queued"],
  "failed": ["queued"]
}');

create function public.record_audit(
  p_actor uuid, p_action text, p_entity text, p_entity_id uuid,
  p_before jsonb, p_after jsonb, p_ip inet, p_request_id uuid
) returns uuid
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, before, after, ip, request_id)
  values (p_actor, p_action, p_entity, p_entity_id, p_before, p_after, p_ip, p_request_id)
  returning id
$$;

create function public.hit_rate_limit(p_bucket text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as r (bucket, window_start) values (p_bucket, v_start)
  on conflict (bucket, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  return query select v_count <= p_limit,
    greatest(1, ceil(extract(epoch from v_start + make_interval(secs => p_window_seconds) - now())))::integer;
end $$;

-- outcome: 'new' (go ahead), 'replay' (use the saved response) or 'conflict'
create function public.idempotency_begin(p_user uuid, p_action text, p_key text, p_hash text)
returns table (outcome text, response jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.idempotency_keys;
begin
  insert into public.idempotency_keys (user_id, action, key, request_hash)
  values (p_user, p_action, p_key, p_hash)
  on conflict (user_id, action, key) do nothing;
  if found then
    return query select 'new'::text, null::jsonb;
    return;
  end if;

  select * into v_row from public.idempotency_keys k
  where k.user_id = p_user and k.action = p_action and k.key = p_key for update;

  if v_row.id is null or v_row.request_hash <> p_hash then
    return query select 'conflict'::text, null::jsonb;
  elsif v_row.response is not null then
    return query select 'replay'::text, v_row.response;
  elsif v_row.updated_at < now() - interval '10 minutes' then
    update public.idempotency_keys k set request_hash = p_hash where k.id = v_row.id;
    return query select 'new'::text, null::jsonb;
  else
    return query select 'conflict'::text, null::jsonb;
  end if;
end $$;

-- p_response null means the call failed, so the key is freed for another try.
create function public.idempotency_finish(p_user uuid, p_action text, p_key text, p_response jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_response is null then
    delete from public.idempotency_keys k
    where k.user_id = p_user and k.action = p_action and k.key = p_key and k.response is null;
  else
    update public.idempotency_keys k set response = p_response
    where k.user_id = p_user and k.action = p_action and k.key = p_key;
  end if;
end $$;

grant execute on function
  public.record_audit(uuid, text, text, uuid, jsonb, jsonb, inet, uuid),
  public.hit_rate_limit(text, integer, integer),
  public.idempotency_begin(uuid, text, text, text),
  public.idempotency_finish(uuid, text, text, jsonb)
to service_role;

alter table public.audit_logs enable row level security;
alter table public.settings enable row level security;
alter table public.feature_flags enable row level security;
alter table public.jobs enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.rate_limits enable row level security;

grant select on public.audit_logs, public.settings to authenticated;
grant select on public.feature_flags to anon, authenticated;
grant select, insert on public.audit_logs to service_role;
grant select, insert, update on public.settings, public.feature_flags, public.jobs to service_role;

create policy audit_logs_read on public.audit_logs for select to authenticated using ((select app.i_can('audit.view')));
create policy settings_read on public.settings for select to authenticated using ((select app.i_can('setting.view')));
create policy feature_flags_read on public.feature_flags for select to anon, authenticated using (true);

create extension if not exists pg_cron;
select cron.schedule('purge-rate-limits', '17 * * * *',
  $$delete from public.rate_limits where window_start < now() - interval '1 day'$$);
select cron.schedule('purge-idempotency-keys', '37 2 * * *',
  $$delete from public.idempotency_keys where created_at < now() - interval '30 days'$$);

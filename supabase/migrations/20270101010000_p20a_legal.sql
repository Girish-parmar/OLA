-- P20a part 1: policies, consents, data requests, content reports and their clocks. See docs/design/P20a.md.

create type public.policy_kind as enum ('terms', 'privacy', 'cookies', 'refund', 'creator_agreement', 'copyright', 'community');
create type public.consent_purpose as enum ('marketing_email');
create type public.data_request_kind as enum ('access', 'correct', 'erase', 'nominate');
create type public.data_request_status as enum ('received', 'in_progress', 'completed', 'rejected');
create type public.report_category as enum ('court_order', 'intimate_imagery', 'copyright', 'impersonation', 'unlawful_content');
create type public.report_status as enum ('received', 'under_review', 'removed', 'rejected', 'appealed');

insert into public.settings (key, value) values
  ('legal.report_hours.court_order', '3'),
  ('legal.report_hours.intimate_imagery', '2'),
  ('legal.report_hours.copyright', '36'),
  ('legal.report_hours.impersonation', '36'),
  ('legal.report_hours.unlawful_content', '36'),
  ('legal.data_request_days', '30');

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  kind public.policy_kind not null,
  version integer not null check (version > 0),
  body text not null check (char_length(body) between 20 and 100000),
  is_material boolean not null default true,
  effective_at timestamptz,
  published_at timestamptz,
  published_by uuid references public.profiles (user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, version),
  check (published_at is null or effective_at is not null)
);
create index policies_published_by_idx on public.policies (published_by);

create table public.policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  policy_id uuid not null references public.policies (id) on delete restrict,
  ip inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, policy_id)
);
create index policy_acceptances_policy_idx on public.policy_acceptances (policy_id);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  purpose public.consent_purpose not null,
  granted_at timestamptz not null default now(),
  granted_ip inet,
  withdrawn_at timestamptz check (withdrawn_at >= granted_at),
  withdrawn_ip inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consents_user_idx on public.consents (user_id);
create unique index consents_one_open on public.consents (user_id, purpose) where withdrawn_at is null;

create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  kind public.data_request_kind not null,
  details text check (char_length(details) between 10 and 2000),
  status public.data_request_status not null default 'received',
  due_at timestamptz not null,
  overdue_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (details is not null or kind in ('access', 'erase'))
);
create index data_requests_user_idx on public.data_requests (user_id);
create unique index data_requests_one_open on public.data_requests (user_id, kind) where status in ('received', 'in_progress');
create index data_requests_due_idx on public.data_requests (due_at) where status in ('received', 'in_progress') and overdue_alerted_at is null;

create sequence public.report_numbers;
create table public.takedown_reports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'OLA-R-' || lpad(nextval('public.report_numbers')::text, 6, '0'),
  category public.report_category not null,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2000),
  details text not null check (char_length(details) between 20 and 5000),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_email text not null check (char_length(contact_email) between 3 and 254),
  ip inet,
  status public.report_status not null default 'received',
  clock_due_at timestamptz not null,
  overdue_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index takedown_reports_due_idx on public.takedown_reports (clock_due_at)
  where status in ('received', 'under_review', 'appealed') and overdue_alerted_at is null;

create function app.protect_policy() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null then
    raise exception 'INVALID_STATE: A published policy cannot be changed. Make a new version.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger policies_published before update or delete on public.policies for each row execute function app.protect_policy();
create trigger policies_no_truncate before truncate on public.policies for each statement execute function app.reject_change();
create trigger policy_acceptances_insert_only before update or delete on public.policy_acceptances for each row execute function app.reject_change();
create trigger policy_acceptances_no_truncate before truncate on public.policy_acceptances for each statement execute function app.reject_change();

create function app.protect_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.withdrawn_at is not null
     or (new.id, new.user_id, new.purpose, new.granted_at, new.granted_ip) is distinct from (old.id, old.user_id, old.purpose, old.granted_at, old.granted_ip) then
    raise exception 'A consent can only be withdrawn' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger consents_history before update or delete on public.consents for each row execute function app.protect_consent();
create trigger consents_no_truncate before truncate on public.consents for each statement execute function app.reject_change();

create trigger policies_updated_at before update on public.policies for each row execute function app.set_updated_at();
create trigger consents_updated_at before update on public.consents for each row execute function app.set_updated_at();
create trigger data_requests_updated_at before update on public.data_requests for each row execute function app.set_updated_at();
create trigger takedown_reports_updated_at before update on public.takedown_reports for each row execute function app.set_updated_at();
create trigger data_requests_status before insert or update of status on public.data_requests
for each row execute function app.enforce_transition('status', 'received', '{
  "received": ["in_progress", "completed", "rejected"],
  "in_progress": ["completed", "rejected"]
}');
create trigger takedown_reports_status before insert or update of status on public.takedown_reports
for each row execute function app.enforce_transition('status', 'received', '{
  "received": ["under_review", "removed", "rejected"],
  "under_review": ["removed", "rejected"],
  "removed": ["appealed"],
  "rejected": ["appealed"],
  "appealed": ["removed", "rejected"]
}');

alter table public.policies enable row level security;
alter table public.policy_acceptances enable row level security;
alter table public.consents enable row level security;
alter table public.data_requests enable row level security;
alter table public.takedown_reports enable row level security;
grant select on public.policies to anon, authenticated;
grant select on public.policy_acceptances, public.consents, public.data_requests, public.takedown_reports to authenticated;
create policy policies_read on public.policies for select to anon, authenticated
  using (published_at is not null or (select app.i_can('policy.view')));
create policy policy_acceptances_read on public.policy_acceptances for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('consent.view')));
create policy consents_read on public.consents for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('consent.view')));
create policy data_requests_read on public.data_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('consent.view')));
create policy takedown_reports_read on public.takedown_reports for select to authenticated
  using ((select app.i_can('moderation.view')));

-- The version of each policy in force now. `must_accept` is about the person asking, and false for visitors.
create function public.current_policies()
returns table (id uuid, kind public.policy_kind, version integer, effective_at timestamptz, body text, must_accept boolean)
language sql stable security definer set search_path = '' as $$
  with live as (
    select * from public.policies p where p.published_at is not null and p.effective_at <= now()
  ), latest as (
    select distinct on (l.kind) l.* from live l order by l.kind, l.version desc
  )
  select c.id, c.kind, c.version, c.effective_at, c.body,
    (select auth.uid()) is not null
    and (c.kind in ('terms', 'privacy') or (c.kind = 'creator_agreement' and app.i_can('course.create')))
    and not exists (
      select 1 from public.policy_acceptances a join public.policies p on p.id = a.policy_id
      where a.user_id = (select auth.uid()) and p.kind = c.kind
        -- The last version that changed something important. The first version always counts.
        and p.version >= (select coalesce(max(l.version) filter (where l.is_material), min(l.version)) from live l where l.kind = c.kind))
  from latest c order by c.kind
$$;
grant execute on function public.current_policies() to anon, authenticated, service_role;

create function public.accept_policy(p_user uuid, p_policy uuid, p_ip inet) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.current_policies() c where c.id = p_policy) then
    raise exception 'NOT_FOUND: This version is no longer in force. Reload the page.';
  end if;
  insert into public.policy_acceptances (user_id, policy_id, ip) values (p_user, p_policy, p_ip)
  on conflict (user_id, policy_id) do nothing;
  return (select jsonb_build_object('policyId', a.policy_id, 'acceptedAt', a.created_at)
    from public.policy_acceptances a where a.user_id = p_user and a.policy_id = p_policy);
end $$;

create function public.set_consent(p_user uuid, p_purpose public.consent_purpose, p_granted boolean, p_ip inet) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_granted then
    insert into public.consents (user_id, purpose, granted_ip) values (p_user, p_purpose, p_ip)
    on conflict (user_id, purpose) where withdrawn_at is null do nothing;
  else
    update public.consents set withdrawn_at = now(), withdrawn_ip = p_ip
    where user_id = p_user and purpose = p_purpose and withdrawn_at is null;
  end if;
  return jsonb_build_object('purpose', p_purpose, 'granted', p_granted);
end $$;

create function public.create_data_request(p_user uuid, p_kind public.data_request_kind, p_details text, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.data_requests;
begin
  insert into public.data_requests (user_id, kind, details, due_at)
  values (p_user, p_kind, p_details, now() + make_interval(days => (select (value #>> '{}')::integer from public.settings where key = 'legal.data_request_days')))
  on conflict (user_id, kind) where status in ('received', 'in_progress') do nothing
  returning * into v_request;
  if v_request.id is null then
    raise exception 'INVALID_STATE: You already have an open request of this kind.';
  end if;
  perform public.record_audit(p_user, 'create-data-request', 'data_requests', v_request.id, null, jsonb_build_object('kind', p_kind), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_data_request', jsonb_build_object('requestId', v_request.id, 'permission', 'consent.view'));
  return jsonb_build_object('id', v_request.id, 'kind', v_request.kind, 'status', v_request.status, 'dueAt', v_request.due_at);
end $$;

create function public.export_consents(p_actor uuid, p_user uuid, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_actor <> p_user then
    if not app.has_permission(p_actor, 'consent.export') then
      raise exception 'FORBIDDEN: You can only export your own consent history.';
    end if;
    if not exists (select 1 from public.profiles where user_id = p_user) then
      raise exception 'NOT_FOUND: This person does not exist.';
    end if;
    perform public.record_audit(p_actor, 'export-consents', 'profiles', p_user, null, null, p_ip, p_request_id);
  end if;
  return jsonb_build_object(
    'userId', p_user, 'exportedAt', now(),
    'policies', coalesce((
      select jsonb_agg(jsonb_build_object('kind', p.kind, 'version', p.version, 'acceptedAt', a.created_at, 'ip', host(a.ip)) order by a.created_at, p.kind)
      from public.policy_acceptances a join public.policies p on p.id = a.policy_id where a.user_id = p_user), '[]'),
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object('purpose', c.purpose, 'grantedAt', c.granted_at, 'grantedIp', host(c.granted_ip),
        'withdrawnAt', c.withdrawn_at, 'withdrawnIp', host(c.withdrawn_ip)) order by c.granted_at)
      from public.consents c where c.user_id = p_user), '[]'));
end $$;

create function public.report_content(p_category public.report_category, p_url text, p_details text, p_name text, p_email text, p_ip inet)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_report public.takedown_reports;
begin
  insert into public.takedown_reports (category, url, details, contact_name, contact_email, ip, clock_due_at)
  values (p_category, p_url, p_details, p_name, p_email, p_ip,
    now() + make_interval(hours => (select (value #>> '{}')::integer from public.settings where key = 'legal.report_hours.' || p_category)))
  returning * into v_report;
  insert into public.jobs (kind, payload) values ('notify_content_report', jsonb_build_object('reportId', v_report.id, 'permission', 'moderation.view'));
  return jsonb_build_object('reference', v_report.reference, 'dueAt', v_report.clock_due_at);
end $$;

-- Flags each missed clock once. The alert goes to everyone who holds the named right.
create function app.flag_overdue_legal() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  with reports as (
    update public.takedown_reports set overdue_alerted_at = now()
    where status in ('received', 'under_review', 'appealed') and overdue_alerted_at is null and clock_due_at < now() returning id
  ), requests as (
    update public.data_requests set overdue_alerted_at = now()
    where status in ('received', 'in_progress') and overdue_alerted_at is null and due_at < now() returning id
  ), queued as (
    insert into public.jobs (kind, payload)
    select 'notify_legal_overdue', jsonb_build_object('reportId', id, 'permission', 'moderation.view') from reports
    union all
    select 'notify_legal_overdue', jsonb_build_object('requestId', id, 'permission', 'consent.view') from requests
    returning id
  ) select count(*) into v_count from queued;
  return v_count;
end $$;
select cron.schedule('flag-overdue-legal', '*/5 * * * *', 'select app.flag_overdue_legal()');

grant execute on function public.accept_policy(uuid, uuid, inet), public.set_consent(uuid, public.consent_purpose, boolean, inet),
  public.create_data_request(uuid, public.data_request_kind, text, inet, uuid), public.export_consents(uuid, uuid, inet, uuid),
  public.report_content(public.report_category, text, text, text, text, inet) to service_role;

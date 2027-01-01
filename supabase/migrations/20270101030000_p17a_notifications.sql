-- P17a part 1: templates, notifications and preferences. See docs/design/P17a.md.

create type public.notification_channel as enum ('in_app', 'email');
create type public.notification_category as enum ('security', 'courses', 'marketing');
create type public.notification_status as enum ('queued', 'sending', 'sent', 'failed', 'skipped');

insert into public.settings (key, value) values ('notifications.quiet_from_hour', '21'), ('notifications.quiet_to_hour', '8');

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  event text not null check (event ~ '^[a-z][a-z0-9_]{1,99}$'),
  channel public.notification_channel not null,
  locale text not null default 'en' check (locale in ('en', 'hi')),
  category public.notification_category not null,
  is_urgent boolean not null default false,
  title text not null check (char_length(title) between 2 and 150 and title !~ '[\r\n]'),
  body text not null check (char_length(body) between 2 and 5000),
  path text check (path ~ '^/[a-z0-9/-]*$'),
  variables text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event, channel, locale)
);
create trigger templates_updated_at before update on public.templates for each row execute function app.set_updated_at();

create function app.check_template() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_name text;
begin
  select m[1] into v_name from regexp_matches(new.title || ' ' || new.body, '\{([^{}]*)\}', 'g') m where m[1] <> all (new.variables) limit 1;
  if v_name is not null then
    raise exception 'VALIDATION_FAILED: {%} is not available in this message.', v_name using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger templates_variables before insert or update on public.templates for each row execute function app.check_template();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (user_id) on delete restrict,
  address text check (char_length(address) between 3 and 254),
  event text not null,
  channel public.notification_channel not null,
  category public.notification_category not null,
  is_urgent boolean not null,
  title text not null,
  body text not null,
  path text,
  dedupe_key text not null unique check (char_length(dedupe_key) between 8 and 300),
  status public.notification_status not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  send_at timestamptz not null default now(),
  first_tried_at timestamptz,
  sent_at timestamptz,
  read_at timestamptz,
  provider_id text,
  last_error text check (char_length(last_error) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_one_receiver check ((user_id is null) <> (address is null)),
  constraint notifications_address_by_email check (address is null or channel = 'email')
);
comment on column public.notifications.address is 'Only for people without an account. Everyone else is written to at their current address.';
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_due_idx on public.notifications (send_at) where status in ('queued', 'sending');
create trigger notifications_updated_at before update on public.notifications for each row execute function app.set_updated_at();
create trigger notifications_status before update of status on public.notifications
for each row execute function app.enforce_transition('status', 'queued', '{
  "queued": ["sending", "failed", "skipped"],
  "sending": ["sent", "failed", "queued"]
}');

-- No row means yes. Security messages and marketing have no switch here: one always sends, the other needs consent.
create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete restrict,
  category public.notification_category not null check (category not in ('security', 'marketing')),
  channel public.notification_channel not null,
  enabled boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category, channel)
);
create trigger notification_preferences_updated_at before update on public.notification_preferences for each row execute function app.set_updated_at();

alter table public.templates enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
grant select on public.templates, public.notifications, public.notification_preferences to authenticated;
-- PostgreSQL needs update on each column that "insert, or else update" sets.
grant insert (user_id, category, channel, enabled), update (user_id, category, channel, enabled) on public.notification_preferences to authenticated;
create policy templates_read on public.templates for select to authenticated using ((select app.i_can('notification.view')));
create policy notifications_read on public.notifications for select to authenticated using (user_id = (select auth.uid()) and channel = 'in_app');
create policy preferences_read on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy preferences_insert on public.notification_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy preferences_update on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The one place that decides whether a person may get a message.
create function app.may_notify(p_user uuid, p_category public.notification_category, p_channel public.notification_channel) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = p_user and p.deleted_at is null and case p_category
      when 'security' then p.state not in ('banned', 'deleted')
      when 'marketing' then p.state = 'active' and p.is_minor is false and p_channel = 'email' and exists (
        select 1 from public.consents c where c.user_id = p_user and c.purpose = 'marketing_email' and c.withdrawn_at is null)
      else p.state not in ('suspended', 'banned', 'deleted') and not exists (
        select 1 from public.notification_preferences n
        where n.user_id = p_user and n.category = p_category and n.channel = p_channel and not n.enabled) end)
$$;

create function app.is_quiet_time(p_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when q.starts > q.ends then h.hour >= q.starts or h.hour < q.ends else h.hour >= q.starts and h.hour < q.ends end
  from (select extract(hour from p_at at time zone 'Asia/Kolkata')::integer as hour) h,
    (select (select (value #>> '{}')::integer from public.settings where key = 'notifications.quiet_from_hour') as starts,
      (select (value #>> '{}')::integer from public.settings where key = 'notifications.quiet_to_hour') as ends) q
$$;

-- All at once, so a value that looks like {another} is never filled in again.
create function app.fill_text(p_text text, p_values jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_result text := '';
  v_part text;
  v_name text;
begin
  for v_part in select m[1] from regexp_matches(p_text, '(\{[^{}]*\}|[^{}]+|[{}])', 'g') m loop
    v_name := substring(v_part from '^\{(.*)\}$');
    if v_name is null then
      v_result := v_result || v_part;
    elsif coalesce(btrim(p_values ->> v_name), '') = '' then
      raise exception 'Message value {%} is missing', v_name;
    else
      v_result := v_result || left(btrim(regexp_replace(p_values ->> v_name, '[[:cntrl:][:space:]]+', ' ', 'g')), 200);
    end if;
  end loop;
  return v_result;
end $$;

-- Writes one message for each channel that has a template. Safe to call again with the same key.
create function app.notify(p_key text, p_event text, p_values jsonb, p_user uuid, p_address text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := coalesce((select locale from public.profiles where user_id = p_user), 'en');
  v_count integer;
begin
  if not exists (select 1 from public.templates where event = p_event) then
    raise exception 'There is no template for %', p_event;
  end if;
  insert into public.notifications (user_id, address, event, channel, category, is_urgent, title, body, path, dedupe_key, status, sent_at)
  select p_user, p_address, p_event, t.channel, t.category, t.is_urgent, app.fill_text(t.title, p_values), app.fill_text(t.body, p_values), t.path,
    p_key || ':' || coalesce(p_user::text, lower(p_address)) || ':' || t.channel,
    case t.channel when 'in_app' then 'sent' else 'queued' end::public.notification_status, case t.channel when 'in_app' then now() end
  from (select distinct on (channel) * from public.templates where event = p_event and locale in (v_locale, 'en') order by channel, (locale = v_locale) desc) t
  where case when p_user is null then t.channel = 'email' and t.category = 'security' else app.may_notify(p_user, t.category, t.channel) end
  on conflict (dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create function app.india_time(p_at timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY, FMHH12:MI am')
$$;

create function app.people_with(p_permission text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct ur.user_id from public.user_roles ur where app.has_permission(ur.user_id, p_permission)
$$;

create function app.run_notice_job(p_job public.jobs) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := coalesce(p_job.payload ->> 'eventKey', p_job.id::text);
  v_user uuid := (p_job.payload ->> 'userId')::uuid;
  v_right text := p_job.payload ->> 'permission';
  v_event text;
  v_values jsonb;
  v_address text;
begin
  case p_job.kind
    when 'notify_role_changed' then
      v_event := case p_job.payload ->> 'change' when 'assigned' then 'role_assigned' when 'revoked' then 'role_revoked' when 'rights' then 'role_rights_changed' end;
      v_values := (select jsonb_build_object('role', name) from public.roles where id = (p_job.payload ->> 'roleId')::uuid);
      if v_event = 'role_rights_changed' then
        perform app.notify(v_key, v_event, v_values, ur.user_id) from public.user_roles ur
        where ur.role_id = (p_job.payload ->> 'roleId')::uuid and (ur.expires_at is null or ur.expires_at > now());
        return;
      end if;
    when 'notify_content_report' then
      v_event := 'content_report';
      v_values := (select jsonb_build_object('reference', reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid);
    when 'notify_data_request' then
      v_event := 'data_request';
      v_values := (select jsonb_build_object('due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_incident' then
      v_event := 'incident';
      v_values := (select jsonb_build_object('due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid);
    when 'notify_legal_overdue' then
      v_event := 'legal_overdue';
      v_values := case
        when p_job.payload ? 'reportId' then (select jsonb_build_object('item', 'Report ' || reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid)
        when p_job.payload ? 'requestId' then (select jsonb_build_object('item', 'A data request', 'due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid)
        else (select jsonb_build_object('item', 'The CERT-In report of an incident', 'due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid) end;
    when 'notify_data_request_decided' then
      v_event := 'data_request_decided';
      v_values := (select jsonb_build_object('status', case status when 'in_progress' then 'being worked on' when 'completed' then 'done' else 'refused' end)
        from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_report_decided' then
      v_event := 'report_decided';
      select contact_email, jsonb_build_object('reference', reference, 'decision', case p_job.payload ->> 'status'
        when 'removed' then 'The content was removed.' when 'rejected' then 'The content stays, because we found no reason to remove it.' when 'appealed' then 'It is being looked at again.' end)
      into v_address, v_values from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid;
    when 'notify_course_decided' then
      -- The decision saved together with this job, even if there has been another one since.
      select case r.decision when 'approved' then 'course_approved' else 'course_changes' end, jsonb_build_object('course', v.title) into v_event, v_values
      from public.course_reviews_admin r join public.course_versions v on v.id = r.version_id
      where r.version_id = (p_job.payload ->> 'versionId')::uuid and r.created_at = p_job.created_at;
    when 'notify_course_unpublished' then
      v_event := 'course_unpublished';
      v_values := (select jsonb_build_object('course', title) from public.course_versions where id = (p_job.payload ->> 'versionId')::uuid);
    else
      raise exception 'Nothing handles the job %', p_job.kind;
  end case;

  if v_event is null or v_values is null then
    raise exception 'The record for % was not found', p_job.kind;
  elsif v_right is not null then
    perform app.notify(v_key, v_event, v_values, person) from app.people_with(v_right) person;
  elsif v_user is not null or v_address is not null then
    perform app.notify(v_key, v_event, v_values, v_user, v_address);
  else
    raise exception 'The job % names nobody', p_job.kind;
  end if;
end $$;

-- A job that fails changes nothing, waits and is tried again. It never stops the others.
create function app.run_notice_jobs(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_job public.jobs;
  v_done integer := 0;
begin
  for v_job in select * from public.jobs where status = 'queued' and run_at <= now() and kind like 'notify\_%' order by run_at limit p_limit for update skip locked loop
    update public.jobs set status = 'running', attempts = attempts + 1 where id = v_job.id;
    begin
      perform app.run_notice_job(v_job);
      update public.jobs set status = 'done' where id = v_job.id;
      v_done := v_done + 1;
    exception when others then
      raise warning 'Job % (%) failed: %', v_job.id, v_job.kind, sqlerrm;
      if v_job.attempts + 1 >= 5 then
        update public.jobs set status = 'failed' where id = v_job.id;
      else
        update public.jobs set status = 'queued', run_at = now() + make_interval(mins => 5 * (v_job.attempts + 1)) where id = v_job.id;
      end if;
    end;
  end loop;
  return v_done;
end $$;
select cron.schedule('run-notice-jobs', '* * * * *', 'select app.run_notice_jobs()');

create function app.claim_emails(p_limit integer, p_now timestamptz) returns table (id uuid, address text, title text, body text, path text, category public.notification_category)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- A sender that stopped halfway.
  update public.notifications set status = 'queued' where status = 'sending' and updated_at < p_now - interval '10 minutes';
  -- After a day the provider forgets what it sent, so another try could arrive twice.
  update public.notifications set status = 'failed', last_error = coalesce(last_error, 'too_late')
  where status = 'queued' and first_tried_at < p_now - interval '23 hours';
  update public.notifications n set status = 'skipped'
  where n.status = 'queued' and n.channel = 'email' and n.send_at <= p_now and n.user_id is not null and not app.may_notify(n.user_id, n.category, n.channel);

  return query
  with due as (
    select n.id from public.notifications n
    where n.status = 'queued' and n.channel = 'email' and n.send_at <= p_now and (n.is_urgent or not app.is_quiet_time(p_now))
    order by n.is_urgent desc, n.send_at limit p_limit for update skip locked
  ), taken as (
    update public.notifications n set status = 'sending', attempts = n.attempts + 1, first_tried_at = coalesce(n.first_tried_at, p_now)
    from due where n.id = due.id returning n.*
  )
  select t.id, coalesce(t.address, u.email::text), t.title, t.body, t.path, t.category from taken t left join auth.users u on u.id = t.user_id;
end $$;

create function public.claim_emails(p_limit integer) returns table (id uuid, address text, title text, body text, path text, category public.notification_category)
language sql security definer set search_path = '' as $$
  select * from app.claim_emails(least(greatest(p_limit, 1), 100), now())
$$;

create function public.finish_email(p_id uuid, p_outcome text, p_provider_id text, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_attempts integer;
  v_waits interval[] := array['5 minutes', '30 minutes', '2 hours', '6 hours', '12 hours']::interval[];
begin
  select attempts into v_attempts from public.notifications where id = p_id and status = 'sending' for update;
  if v_attempts is null then
    return; -- It was given to another sender meanwhile, which will record the result.
  end if;
  if p_outcome = 'sent' then
    update public.notifications set status = 'sent', sent_at = now(), provider_id = p_provider_id, last_error = null where id = p_id;
  elsif p_outcome = 'retry' and v_attempts <= cardinality(v_waits) then
    update public.notifications set status = 'queued', send_at = now() + v_waits[v_attempts], last_error = left(p_error, 200) where id = p_id;
  else
    update public.notifications set status = 'failed', last_error = left(p_error, 200) where id = p_id;
  end if;
end $$;
grant execute on function public.claim_emails(integer), public.finish_email(uuid, text, text, text) to service_role;

-- The same words in the app and by email.
insert into public.templates (event, channel, category, is_urgent, title, body, path, variables)
select e.event, c.channel, e.category::public.notification_category, e.urgent, e.title, e.body, e.path, e.variables
from (values
  ('role_assigned', 'security', true, 'You were given the role {role}', E'You now have the role {role}.\n\nIf you did not expect this, tell an administrator.', '/learn/settings', array['role']),
  ('role_revoked', 'security', true, 'Your role {role} was removed', E'You no longer have the role {role}.\n\nIf you did not expect this, ask an administrator.', '/learn/settings', array['role']),
  ('role_rights_changed', 'security', true, 'The rights of the role {role} changed', 'What you may do with the role {role} has changed. If something you need is missing, ask an administrator.', '/learn/settings', array['role']),
  ('content_report', 'security', true, 'New content report {reference}', 'Someone reported content. Deal with it by {due} (India time).', '/admin/legal', array['reference', 'due']),
  ('data_request', 'security', false, 'New data request', 'Someone asked about their personal data. Answer by {due} (India time).', '/admin/legal', array['due']),
  ('legal_overdue', 'security', true, 'A legal deadline has passed', '{item} was due by {due} (India time) and is still open. Deal with it now.', '/admin/legal', array['item', 'due']),
  ('incident', 'security', true, 'A security incident was logged', 'If it must be reported to CERT-In, do so by {due} (India time).', '/admin/legal', array['due']),
  ('data_request_decided', 'security', false, 'An update on your data request', 'Your data request is now {status}.', '/learn/settings', array['status']),
  ('report_decided', 'security', false, 'An update on your report {reference}', E'We looked at your report {reference}.\n\n{decision}', null, array['reference', 'decision']),
  ('course_approved', 'courses', false, 'Your course was approved', '{course} passed the review. It becomes public when it is published.', '/creator/courses', array['course']),
  ('course_changes', 'courses', false, 'Your course needs changes', 'The reviewer asked for changes to {course}. Open it to read the comments.', '/creator/courses', array['course']),
  ('course_unpublished', 'courses', false, 'Your course was taken down', '{course} is no longer public.', '/creator/courses', array['course'])
) as e (event, category, urgent, title, body, path, variables)
cross join (values ('in_app'::public.notification_channel), ('email')) as c (channel)
where not (e.event = 'report_decided' and c.channel = 'in_app');

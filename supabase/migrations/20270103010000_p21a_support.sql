-- P21a: support tickets, their files and clocks. See docs/design/P21a.md.

create type public.ticket_category as enum ('payment', 'access', 'content', 'exam', 'certificate', 'privacy', 'abuse', 'other');
create type public.ticket_priority as enum ('normal', 'high');
create type public.ticket_status as enum ('new', 'acknowledged', 'assigned', 'in_progress', 'waiting_user', 'resolved', 'closed');

insert into public.settings (key, value) values
  ('support.acknowledge_hours', '24'),
  ('support.resolve_days', '7'),
  ('support.reopen_days', '7'),
  ('support.grievance_officer', '{"name": "", "email": "", "phone": "", "address": ""}'), -- not named yet (Q9)
  ('upload.ticket_max_bytes', '10485760');

create sequence public.ticket_numbers;
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'OLA-T-' || lpad(nextval('public.ticket_numbers')::text, 6, '0'),
  user_id uuid references public.profiles (user_id) on delete restrict,
  contact_name text check (char_length(contact_name) between 2 and 120),
  contact_email text check (char_length(contact_email) between 3 and 254),
  category public.ticket_category not null,
  priority public.ticket_priority not null default 'normal',
  status public.ticket_status not null default 'new',
  assignee_id uuid references public.profiles (user_id) on delete restrict,
  ack_due_at timestamptz not null,
  resolve_due_at timestamptz not null,
  ack_alerted_at timestamptz,
  resolve_alerted_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tickets_one_writer check (case when user_id is null then contact_name is not null and contact_email is not null else contact_name is null and contact_email is null end)
);
create index tickets_user_idx on public.tickets (user_id, created_at desc);
create index tickets_assignee_idx on public.tickets (assignee_id);
create index tickets_open_idx on public.tickets (priority desc, resolve_due_at) where status not in ('resolved', 'closed');

create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete restrict,
  author_id uuid references public.profiles (user_id) on delete restrict, -- empty for a visitor
  from_staff boolean not null default false,
  is_internal boolean not null default false,
  body text not null check (char_length(body) between 2 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_staff or not is_internal)
);
create index ticket_messages_ticket_idx on public.ticket_messages (ticket_id, created_at);
create index ticket_messages_author_idx on public.ticket_messages (author_id);

create table public.ticket_files (
  id uuid primary key,
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  message_id uuid references public.ticket_messages (id) on delete restrict, -- empty until the message is sent
  name text not null check (char_length(name) between 1 and 200),
  size_bytes bigint not null check (size_bytes > 0),
  storage_key text not null unique,
  scan_status public.scan_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ticket_files_user_idx on public.ticket_files (user_id);
create index ticket_files_message_idx on public.ticket_files (message_id);

create trigger tickets_updated_at before update on public.tickets for each row execute function app.set_updated_at();
create trigger ticket_files_updated_at before update on public.ticket_files for each row execute function app.set_updated_at();
create trigger ticket_messages_insert_only before update or delete on public.ticket_messages for each row execute function app.reject_change();
create trigger ticket_messages_no_truncate before truncate on public.ticket_messages for each statement execute function app.reject_change();
create trigger tickets_status before insert or update of status on public.tickets
for each row execute function app.enforce_transition('status', 'new', '{
  "new": ["acknowledged"],
  "acknowledged": ["assigned"],
  "assigned": ["in_progress"],
  "in_progress": ["waiting_user", "resolved"],
  "waiting_user": ["in_progress"],
  "resolved": ["closed", "in_progress"],
  "closed": ["in_progress"]
}');

alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.ticket_files enable row level security;
grant select on public.tickets, public.ticket_messages to authenticated;
grant select (id, message_id, name, size_bytes, scan_status, created_at) on public.ticket_files to authenticated;
create policy tickets_read on public.tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select app.i_can('ticket.view')));
create policy ticket_messages_read on public.ticket_messages for select to authenticated
  using ((select app.i_can('ticket.view')) or (not is_internal
    and exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = (select auth.uid()))));
-- The rule on messages applies inside this one, so the files of an internal note stay hidden too.
create policy ticket_files_read on public.ticket_files for select to authenticated
  using (exists (select 1 from public.ticket_messages m where m.id = message_id));

-- Files: the same upload steps as lesson files. A file waits here until the message is sent.
alter table public.upload_tickets add column name text check (char_length(name) between 1 and 200);
alter table public.upload_tickets drop constraint upload_tickets_kind_check;
alter table public.upload_tickets add constraint upload_tickets_kind_check check (kind in ('document', 'slides', 'thumbnail') or (kind = 'ticket' and target_id = user_id and name is not null));

create function public.prepare_ticket_file(p_user uuid, p_name text, p_size bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_key text := 'ticket/' || p_user || '/' || v_id;
begin
  if p_size > (select (value #>> '{}')::bigint from public.settings where key = 'upload.ticket_max_bytes') then
    raise exception 'VALIDATION_FAILED: This file is too large.';
  end if;
  insert into public.upload_tickets (id, user_id, kind, target_id, storage_key, size_bytes, name) values (v_id, p_user, 'ticket', p_user, v_key, p_size, p_name);
  return jsonb_build_object('assetId', v_id, 'key', v_key);
end $$;

create or replace function public.finish_upload(p_user uuid, p_id uuid, p_scan public.scan_status, p_ip inet, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.upload_tickets;
begin
  select * into v_ticket from public.upload_tickets where id = p_id and user_id = p_user for update;
  if v_ticket.id is null then
    raise exception 'NOT_FOUND: That upload was not found.';
  end if;
  if v_ticket.kind <> 'ticket' then
    perform app.check_file_edit(p_user, v_ticket.kind, v_ticket.target_id); -- it may have been submitted meanwhile
  end if;

  if v_ticket.kind = 'ticket' then
    insert into public.ticket_files (id, user_id, name, size_bytes, storage_key, scan_status)
    values (v_ticket.id, p_user, v_ticket.name, v_ticket.size_bytes, v_ticket.storage_key, p_scan);
  elsif v_ticket.kind = 'thumbnail' then
    update public.course_versions set thumbnail_key = v_ticket.storage_key where id = v_ticket.target_id;
  else
    delete from public.lesson_assets where lesson_id = v_ticket.target_id;
    insert into public.lesson_assets (lesson_id, kind, storage_key)
    values (v_ticket.target_id, v_ticket.kind::public.asset_kind, v_ticket.storage_key);
    if p_scan <> 'pending' then
      update public.lesson_assets set scan_status = p_scan where lesson_id = v_ticket.target_id;
    end if;
  end if;
  perform public.record_audit(p_user, 'file.added', 'upload_tickets', v_ticket.id, null,
    jsonb_build_object('kind', v_ticket.kind, 'target', v_ticket.target_id, 'size_bytes', v_ticket.size_bytes, 'scan', p_scan), p_ip, p_request_id);
  delete from public.upload_tickets where id = v_ticket.id;
end $$;

create or replace function public.file_to_open(p_user uuid, p_asset uuid, p_version uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_lesson uuid;
  v_version uuid := p_version;
  v_key text;
  v_scan public.scan_status;
  v_allowed boolean;
begin
  select f.storage_key, f.scan_status,
    app.has_permission(p_user, 'ticket.view') or f.user_id = p_user or coalesce(t.user_id = p_user and not m.is_internal, false)
  into v_key, v_scan, v_allowed
  from public.ticket_files f left join public.ticket_messages m on m.id = f.message_id left join public.tickets t on t.id = m.ticket_id where f.id = p_asset;
  if found then
    if p_user is null or not v_allowed then
      raise exception 'FORBIDDEN: You can''t open this file.';
    elsif v_scan <> 'clean' then
      raise exception 'INVALID_STATE: This file has not passed the safety check.';
    end if;
    return v_key;
  end if;

  if p_asset is not null then
    select a.lesson_id, s.version_id, a.storage_key, a.scan_status into v_lesson, v_version, v_key, v_scan
    from public.lesson_assets a join public.lessons l on l.id = a.lesson_id join public.sections s on s.id = l.section_id where a.id = p_asset;
  else
    select v.thumbnail_key into v_key from public.course_versions v where v.id = p_version;
  end if;
  v_allowed := (p_user is not null and (
      app.has_permission(p_user, 'course.approve')
      or (app.has_permission(p_user, 'course.create') and exists (
        select 1 from public.course_versions v join public.courses c on c.id = v.course_id
        where v.id = v_version and c.creator_id = p_user and c.deleted_at is null))))
    or (v_lesson is not null and public.can_access(p_user, v_lesson));
  if not v_allowed then
    raise exception 'FORBIDDEN: You can''t open this file.';
  end if;
  if v_key is null then
    raise exception 'NOT_FOUND: That file was not found.';
  end if;
  if v_lesson is not null and v_scan <> 'clean' then
    raise exception 'INVALID_STATE: This file has not passed the safety check.';
  end if;
  return v_key;
end $$;

create function app.support_setting(p_key text) returns integer
language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::integer from public.settings where key = 'support.' || p_key
$$;

create function app.add_ticket_message(p_ticket uuid, p_author uuid, p_staff boolean, p_internal boolean, p_body text, p_files uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count integer;
begin
  insert into public.ticket_messages (ticket_id, author_id, from_staff, is_internal, body)
  values (p_ticket, p_author, p_staff, p_internal, p_body) returning id into v_id;
  if cardinality(p_files) > 5 then
    raise exception 'VALIDATION_FAILED: Add 5 files at most.';
  end if;
  update public.ticket_files set message_id = v_id
  where id = any (p_files) and user_id = p_author and message_id is null and scan_status <> 'infected';
  get diagnostics v_count = row_count;
  if v_count <> cardinality(p_files) then
    raise exception 'VALIDATION_FAILED: One of the files could not be added. Upload it again.';
  end if;
  return v_id;
end $$;

-- p_user is empty for a visitor, who gives a name and an email address instead.
create function public.create_ticket(p_user uuid, p_category public.ticket_category, p_body text, p_files uuid[], p_name text, p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.tickets;
begin
  if p_user is null and (p_name is null or p_email is null) then
    raise exception 'VALIDATION_FAILED: Give your name and email address, or sign in.';
  elsif char_length(p_body) < 20 then
    raise exception 'VALIDATION_FAILED: Write 20 to 5,000 characters.';
  end if;
  insert into public.tickets (user_id, contact_name, contact_email, category, priority, ack_due_at, resolve_due_at)
  values (p_user, case when p_user is null then p_name end, case when p_user is null then p_email end, p_category,
    case when p_category in ('privacy', 'abuse') then 'high' else 'normal' end::public.ticket_priority,
    now() + make_interval(hours => app.support_setting('acknowledge_hours')), now() + make_interval(days => app.support_setting('resolve_days')))
  returning * into v_ticket;
  perform app.add_ticket_message(v_ticket.id, p_user, false, false, p_body, p_files);
  insert into public.jobs (kind, payload) values ('notify_ticket',
    jsonb_build_object('event', 'ticket_new', 'ticketId', v_ticket.id, 'clock', 'acknowledge', 'permission', 'ticket.edit'));
  return jsonb_build_object('id', v_ticket.id, 'number', v_ticket.number, 'ackDueAt', v_ticket.ack_due_at, 'resolveDueAt', v_ticket.resolve_due_at);
end $$;

create function public.reply_ticket(p_user uuid, p_ticket uuid, p_body text, p_files uuid[], p_internal boolean, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.tickets;
  v_own boolean;
  v_message uuid;
  v_job jsonb;
begin
  select * into v_ticket from public.tickets where id = p_ticket for update;
  v_own := coalesce(v_ticket.user_id = p_user, false);
  if v_ticket.id is null or not (v_own or app.has_permission(p_user, 'ticket.edit')) then
    raise exception 'NOT_FOUND: That ticket was not found.';
  elsif v_own and p_internal then
    raise exception 'FORBIDDEN: You can''t add a staff note to your own ticket.';
  elsif v_ticket.status in ('resolved', 'closed') and not p_internal
      and not (v_own and v_ticket.resolved_at > now() - make_interval(days => app.support_setting('reopen_days'))) then
    raise exception 'INVALID_STATE: %', case when v_own then 'This ticket can no longer be opened again. Send a new one.' else 'This ticket is resolved. Only the person can open it again.' end;
  end if;

  v_message := app.add_ticket_message(p_ticket, p_user, not v_own, p_internal, p_body, p_files);
  v_job := jsonb_build_object('ticketId', p_ticket, 'messageId', v_message);
  if v_own then
    if v_ticket.status in ('resolved', 'closed') then
      update public.tickets set status = 'in_progress', resolved_at = null, resolve_alerted_at = null,
        resolve_due_at = now() + make_interval(days => app.support_setting('resolve_days')) where id = p_ticket;
    elsif v_ticket.status = 'waiting_user' then
      update public.tickets set status = 'in_progress' where id = p_ticket;
    end if;
    insert into public.jobs (kind, payload) values ('notify_ticket', v_job || jsonb_build_object('event', 'ticket_answer')
      || case when app.has_permission(v_ticket.assignee_id, 'ticket.edit') then jsonb_build_object('userId', v_ticket.assignee_id) else jsonb_build_object('permission', 'ticket.edit') end);
  else
    if not p_internal then
      if v_ticket.status = 'new' then
        update public.tickets set status = 'acknowledged' where id = p_ticket;
      end if;
      insert into public.jobs (kind, payload) values ('notify_ticket', v_job || jsonb_build_object('event', 'ticket_reply'));
    end if;
    perform public.record_audit(p_user, 'reply-ticket', 'tickets', p_ticket, null, jsonb_build_object('messageId', v_message, 'internal', p_internal), p_ip, p_request_id);
  end if;
  return jsonb_build_object('id', p_ticket, 'messageId', v_message, 'status', (select status from public.tickets where id = p_ticket));
end $$;

create function public.set_ticket_state(p_user uuid, p_ticket uuid, p_state public.ticket_status, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.tickets;
begin
  perform app.need(p_user, 'ticket.edit');
  select * into v_ticket from public.tickets where id = p_ticket for update;
  if v_ticket.id is null then
    raise exception 'NOT_FOUND: That ticket was not found.';
  elsif v_ticket.status in ('resolved', 'closed') and p_state = 'in_progress' then
    raise exception 'INVALID_STATE: Only the person can open this ticket again.';
  elsif not (case v_ticket.status
      when 'new' then p_state = 'acknowledged'
      when 'acknowledged' then p_state = 'assigned'
      when 'assigned' then p_state = 'in_progress'
      when 'in_progress' then p_state in ('waiting_user', 'resolved')
      when 'waiting_user' then p_state = 'in_progress'
      when 'resolved' then p_state = 'closed'
      else false end) then
    raise exception 'INVALID_STATE: Someone has already changed this ticket. Reload the page.';
  elsif p_state = 'resolved' and not exists (select 1 from public.ticket_messages where ticket_id = p_ticket and from_staff and not is_internal) then
    raise exception 'INVALID_STATE: Answer the person before you resolve the ticket.';
  end if;
  update public.tickets set status = p_state,
    assignee_id = case when p_state = 'assigned' then p_user else assignee_id end,
    resolved_at = case when p_state = 'resolved' then now() else resolved_at end
  where id = p_ticket;
  perform public.record_audit(p_user, 'set-ticket-state', 'tickets', p_ticket, jsonb_build_object('status', v_ticket.status), jsonb_build_object('status', p_state), p_ip, p_request_id);
  if p_state in ('acknowledged', 'resolved') then
    insert into public.jobs (kind, payload) values ('notify_ticket', jsonb_build_object('event', 'ticket_' || p_state, 'ticketId', p_ticket));
  end if;
  return jsonb_build_object('id', p_ticket, 'status', p_state);
end $$;

-- Each missed clock is flagged once. Real time: nights, weekends and holidays count.
create function app.flag_overdue_tickets() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  with waiting as (
    update public.tickets set ack_alerted_at = now() where status = 'new' and ack_alerted_at is null and ack_due_at < now() returning id
  ), queued as (
    insert into public.jobs (kind, payload)
    select 'notify_ticket', jsonb_build_object('event', 'ticket_overdue', 'ticketId', id, 'clock', 'acknowledge', 'permission', 'ticket.view') from waiting returning id
  ) select count(*) into v_count from queued;
  with unsolved as (
    update public.tickets set resolve_alerted_at = now() where status not in ('resolved', 'closed') and resolve_alerted_at is null and resolve_due_at < now() returning id
  ), queued as (
    insert into public.jobs (kind, payload)
    select 'notify_ticket', jsonb_build_object('event', 'ticket_overdue', 'ticketId', id, 'permission', 'ticket.view') from unsolved returning id
  ) select v_count + count(*) into v_count from queued;
  return v_count;
end $$;
select cron.schedule('flag-overdue-tickets', '*/5 * * * *', 'select app.flag_overdue_tickets()');

-- What the public pages say: the time limits, and the grievance officer once one is named.
create function public.support_details() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('acknowledgeHours', app.support_setting('acknowledge_hours'), 'resolveDays', app.support_setting('resolve_days'),
    'reopenDays', app.support_setting('reopen_days'),
    'officer', (select value from public.settings where key = 'support.grievance_officer' and btrim(coalesce(value ->> 'name', '')) <> ''))
$$;
grant execute on function public.support_details() to anon, authenticated;

create or replace function app.fill_text(p_text text, p_values jsonb) returns text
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
    elsif v_name = 'message' then
      -- An answer written by staff keeps its lines. Everything else stays short and on one line.
      v_result := v_result || btrim(regexp_replace(replace(p_values ->> v_name, E'\r\n', E'\n'), E'[\\x01-\\x09\\x0B-\\x1F\\x7F]+', ' ', 'g'));
    else
      v_result := v_result || left(btrim(regexp_replace(p_values ->> v_name, '[[:cntrl:][:space:]]+', ' ', 'g')), 200);
    end if;
  end loop;
  return v_result;
end $$;

create or replace function app.run_notice_job(p_job public.jobs) returns void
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
    when 'notify_ticket' then
      v_event := p_job.payload ->> 'event';
      -- With nobody named it goes to the person who wrote the ticket, by email only if they have no account.
      if v_right is null and v_user is null then
        select user_id, contact_email into v_user, v_address from public.tickets where id = (p_job.payload ->> 'ticketId')::uuid;
        v_event := v_event || case when v_user is null then '_visitor' else '' end;
      end if;
      v_values := (select jsonb_build_object('number', t.number,
          'due', app.india_time(case when p_job.payload ->> 'clock' = 'acknowledge' then t.ack_due_at else t.resolve_due_at end),
          'message', (select m.body from public.ticket_messages m where m.id = (p_job.payload ->> 'messageId')::uuid and not m.is_internal))
        from public.tickets t where t.id = (p_job.payload ->> 'ticketId')::uuid);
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

insert into public.templates (event, channel, category, is_urgent, title, body, path, variables)
select e.event, c.channel, 'security', e.urgent, e.title, e.body, e.path, e.variables
from (values
  ('ticket_new', false, 'New support ticket {number}', 'Someone asked for help. Acknowledge it by {due} (India time).', '/admin/tickets', array['number', 'due']),
  ('ticket_answer', false, 'New answer on ticket {number}', 'The person who asked for help has written again.', '/admin/tickets', array['number']),
  ('ticket_overdue', true, 'Support ticket {number} is late', 'It was due by {due} (India time). Deal with it now.', '/admin/tickets', array['number', 'due']),
  ('ticket_acknowledged', false, 'We have your message {number}', 'We are looking at it and will resolve it by {due} (India time).', '/learn/support', array['number', 'due']),
  ('ticket_reply', false, 'We answered your message {number}', 'Open Support to read our answer and reply.', '/learn/support', array['number']),
  ('ticket_resolved', false, 'Your message {number} is resolved', 'If it is not solved, reply in Support and we will look again.', '/learn/support', array['number']),
  ('ticket_acknowledged_visitor', false, 'We have your message {number}', 'We are looking at it and will resolve it by {due} (India time).', null, array['number', 'due']),
  ('ticket_reply_visitor', false, 'Our answer to your message {number}', E'{message}\n\nTo write back, use our Help page and give the number {number}.', '/contact', array['number', 'message']),
  ('ticket_resolved_visitor', false, 'Your message {number} is resolved', 'If it is not solved, write to us again on our Help page and give the number {number}.', '/contact', array['number'])
) as e (event, urgent, title, body, path, variables)
cross join (values ('in_app'::public.notification_channel), ('email')) as c (channel)
where not (e.event like '%\_visitor' and c.channel = 'in_app');

grant execute on function public.prepare_ticket_file(uuid, text, bigint), public.create_ticket(uuid, public.ticket_category, text, uuid[], text, text),
  public.reply_ticket(uuid, uuid, text, uuid[], boolean, inet, uuid), public.set_ticket_state(uuid, uuid, public.ticket_status, inet, uuid) to service_role;

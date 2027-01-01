-- P20a part 2 (CR-7, CR-8): staff actions for legal work, taking a course down, and links to private files.

insert into public.permissions (key) values ('consent.edit'), ('incident.view'), ('incident.edit');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.key = 'admin' and p.key in ('consent.edit', 'incident.view', 'incident.edit')) or (r.key = 'super_admin' and p.key = 'incident.view');

insert into public.settings (key, value) values ('legal.incident_report_hours', '6');

create type public.incident_severity as enum ('low', 'medium', 'high', 'critical');
create type public.incident_status as enum ('open', 'contained', 'closed');
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  severity public.incident_severity not null,
  status public.incident_status not null default 'open',
  detected_at timestamptz not null,
  report_due_at timestamptz not null,
  details text not null check (char_length(details) between 10 and 5000),
  checklist jsonb not null,
  timeline jsonb not null default '[]',
  created_by uuid not null references public.profiles (user_id) on delete restrict,
  overdue_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index incidents_created_by_idx on public.incidents (created_by);
create index incidents_due_idx on public.incidents (report_due_at) where overdue_alerted_at is null;
create trigger incidents_updated_at before update on public.incidents for each row execute function app.set_updated_at();
create trigger incidents_status before insert or update of status on public.incidents
for each row execute function app.enforce_transition('status', 'open', '{
  "open": ["contained", "closed"],
  "contained": ["open", "closed"],
  "closed": ["open"]
}');
alter table public.incidents enable row level security;
grant select on public.incidents to authenticated;
create policy incidents_read on public.incidents for select to authenticated using ((select app.i_can('incident.view')));

create function app.need(p_user uuid, p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_permission(p_user, p_permission) then
    raise exception 'FORBIDDEN: You do not have permission to do this.';
  end if;
end $$;

-- p_start is a day in India. Empty means at once.
create function public.save_policy(p_user uuid, p_policy uuid, p_kind public.policy_kind, p_body text, p_material boolean, p_start date, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_policy public.policies;
  v_start timestamptz := p_start::timestamp at time zone 'Asia/Kolkata';
begin
  perform app.need(p_user, 'policy.edit');
  perform pg_advisory_xact_lock(hashtext('app.policy.' || p_kind));
  if p_start < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'VALIDATION_FAILED: The start date cannot be in the past.';
  end if;
  if p_policy is null then
    if exists (select 1 from public.policies where kind = p_kind and published_at is null) then
      raise exception 'INVALID_STATE: There is already a draft of this document. Reload the page.';
    end if;
    insert into public.policies (kind, version, body, is_material, effective_at)
    values (p_kind, (select coalesce(max(version), 0) + 1 from public.policies where kind = p_kind), p_body, p_material, v_start)
    returning * into v_policy;
  else
    select * into v_policy from public.policies where id = p_policy and kind = p_kind for update;
    if v_policy.id is null then
      raise exception 'NOT_FOUND: That document was not found.';
    end if;
    if v_policy.published_at is not null then
      raise exception 'INVALID_STATE: A published policy cannot be changed. Make a new version.';
    end if;
    update public.policies set body = p_body, is_material = p_material, effective_at = v_start where id = p_policy returning * into v_policy;
  end if;
  perform public.record_audit(p_user, 'save-policy', 'policies', v_policy.id, null,
    jsonb_build_object('kind', v_policy.kind, 'version', v_policy.version, 'material', v_policy.is_material), p_ip, p_request_id);
  return jsonb_build_object('policyId', v_policy.id, 'version', v_policy.version);
end $$;

create function public.publish_policy(p_user uuid, p_policy uuid, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_policy public.policies;
begin
  perform app.need(p_user, 'policy.publish');
  select * into v_policy from public.policies where id = p_policy for update;
  if v_policy.id is null then
    raise exception 'NOT_FOUND: That document was not found.';
  end if;
  if v_policy.published_at is not null then
    raise exception 'INVALID_STATE: This version is already published.';
  end if;
  update public.policies set published_at = now(), published_by = p_user, effective_at = greatest(effective_at, now())
  where id = p_policy returning * into v_policy;
  perform public.record_audit(p_user, 'publish-policy', 'policies', p_policy, null,
    jsonb_build_object('kind', v_policy.kind, 'version', v_policy.version, 'effective_at', v_policy.effective_at), p_ip, p_request_id);
  return jsonb_build_object('policyId', p_policy, 'effectiveAt', v_policy.effective_at);
end $$;

-- An appeal starts a new clock of the same length.
create function public.decide_report(p_user uuid, p_report uuid, p_decision public.report_status, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_report public.takedown_reports;
begin
  perform app.need(p_user, 'moderation.edit');
  select * into v_report from public.takedown_reports where id = p_report for update;
  if v_report.id is null then
    raise exception 'NOT_FOUND: That report was not found.';
  end if;
  if not (case v_report.status
      when 'received' then p_decision in ('under_review', 'removed', 'rejected')
      when 'under_review' then p_decision in ('removed', 'rejected')
      when 'appealed' then p_decision in ('removed', 'rejected')
      else p_decision = 'appealed' end) then
    raise exception 'INVALID_STATE: Someone has already dealt with this report. Reload the page.';
  end if;
  update public.takedown_reports set status = p_decision,
    clock_due_at = case when p_decision = 'appealed'
      then now() + make_interval(hours => (select (value #>> '{}')::integer from public.settings where key = 'legal.report_hours.' || v_report.category))
      else clock_due_at end,
    overdue_alerted_at = case when p_decision = 'appealed' then null else overdue_alerted_at end
  where id = p_report;
  perform public.record_audit(p_user, 'decide-report', 'takedown_reports', p_report,
    jsonb_build_object('status', v_report.status), jsonb_build_object('status', p_decision, 'reason', p_reason), p_ip, p_request_id);
  if p_decision <> 'under_review' then
    insert into public.jobs (kind, payload) values ('notify_report_decided', jsonb_build_object('reportId', p_report, 'status', p_decision));
  end if;
  return jsonb_build_object('reportId', p_report, 'status', p_decision);
end $$;

create function public.decide_data_request(p_user uuid, p_request uuid, p_decision public.data_request_status, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.data_requests;
begin
  perform app.need(p_user, 'consent.edit');
  select * into v_request from public.data_requests where id = p_request for update;
  if v_request.id is null then
    raise exception 'NOT_FOUND: That request was not found.';
  end if;
  if v_request.status not in ('received', 'in_progress') or p_decision = 'received' or p_decision = v_request.status then
    raise exception 'INVALID_STATE: Someone has already dealt with this request. Reload the page.';
  end if;
  update public.data_requests set status = p_decision where id = p_request;
  perform public.record_audit(p_user, 'decide-data-request', 'data_requests', p_request,
    jsonb_build_object('status', v_request.status), jsonb_build_object('status', p_decision, 'reason', p_reason), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_data_request_decided', jsonb_build_object('requestId', p_request, 'userId', v_request.user_id));
  return jsonb_build_object('requestId', p_request, 'status', p_decision);
end $$;

-- Notes are only ever added. The time of detection is fixed once saved, because the clock runs from it.
create function public.save_incident(p_user uuid, p_incident uuid, p_title text, p_severity public.incident_severity, p_status public.incident_status,
  p_detected_at timestamptz, p_details text, p_checklist jsonb, p_note text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.incidents;
  v_new public.incidents;
  v_note jsonb := case when p_note is null then '[]' else jsonb_build_array(jsonb_build_object('at', now(), 'by', p_user, 'text', p_note)) end;
begin
  perform app.need(p_user, 'incident.edit');
  if p_incident is null then
    if p_detected_at > now() then
      raise exception 'VALIDATION_FAILED: The time it was found cannot be in the future.';
    end if;
    insert into public.incidents (title, severity, detected_at, report_due_at, details, checklist, timeline, created_by)
    values (p_title, p_severity, p_detected_at,
      p_detected_at + make_interval(hours => (select (value #>> '{}')::integer from public.settings where key = 'legal.incident_report_hours')),
      p_details, p_checklist, v_note, p_user)
    returning * into v_new;
    insert into public.jobs (kind, payload) values ('notify_incident', jsonb_build_object('incidentId', v_new.id, 'permission', 'incident.view'));
    if p_status <> 'open' then
      update public.incidents set status = p_status where id = v_new.id returning * into v_new;
    end if;
  else
    select * into v_old from public.incidents where id = p_incident for update;
    if v_old.id is null then
      raise exception 'NOT_FOUND: That incident was not found.';
    end if;
    update public.incidents set title = p_title, severity = p_severity, status = p_status, details = p_details, checklist = p_checklist, timeline = timeline || v_note
    where id = p_incident returning * into v_new;
  end if;
  perform public.record_audit(p_user, 'save-incident', 'incidents', v_new.id, case when v_old.id is not null then to_jsonb(v_old) end, to_jsonb(v_new), p_ip, p_request_id);
  return jsonb_build_object('incidentId', v_new.id, 'status', v_new.status);
end $$;

-- The steps taken on one report or data request, for people who may see it but not the whole audit log.
create function public.legal_history(p_entity text, p_id uuid) returns table (at timestamptz, by_name text, status text, reason text)
language sql stable security definer set search_path = '' as $$
  select l.created_at, p.full_name, l.after ->> 'status', l.after ->> 'reason'
  from public.audit_logs l left join public.profiles p on p.user_id = l.actor_id
  where l.entity = p_entity and l.entity_id = p_id and l.action in ('decide-report', 'decide-data-request')
    and ((p_entity = 'takedown_reports' and app.i_can('moderation.view')) or (p_entity = 'data_requests' and app.i_can('consent.view')))
  order by l.created_at
$$;
grant execute on function public.legal_history(text, uuid) to authenticated;

-- Each missed clock is flagged once. An incident counts as dealt with when the CERT-In step is ticked or it is closed.
create or replace function app.flag_overdue_legal() returns integer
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
  ), late_incidents as (
    update public.incidents set overdue_alerted_at = now()
    where status <> 'closed' and not coalesce((checklist ->> 'cert_in')::boolean, false) and overdue_alerted_at is null and report_due_at < now() returning id
  ), queued as (
    insert into public.jobs (kind, payload)
    select 'notify_legal_overdue', jsonb_build_object('reportId', id, 'permission', 'moderation.view') from reports
    union all
    select 'notify_legal_overdue', jsonb_build_object('requestId', id, 'permission', 'consent.view') from requests
    union all
    select 'notify_legal_overdue', jsonb_build_object('incidentId', id, 'permission', 'incident.view') from late_incidents
    returning id
  ) select count(*) into v_count from queued;
  return v_count;
end $$;

create function public.unpublish_course(p_user uuid, p_version uuid, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_course public.courses;
begin
  perform app.need(p_user, 'course.publish');
  select c.* into v_course from public.courses c join public.course_versions v on v.course_id = c.id
  where v.id = p_version and c.deleted_at is null for update of c;
  if v_course.id is null then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  if v_course.status <> 'published' or v_course.published_version_id <> p_version then
    raise exception 'INVALID_STATE: This version is not public now.';
  end if;
  update public.course_versions set status = 'unpublished' where id = p_version;
  update public.courses set status = 'unpublished' where id = v_course.id;
  perform public.record_audit(p_user, 'unpublish-course', 'course_versions', p_version,
    jsonb_build_object('status', 'published'), jsonb_build_object('status', 'unpublished', 'reason', p_reason), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_course_unpublished', jsonb_build_object('versionId', p_version, 'userId', v_course.creator_id));
  return jsonb_build_object('versionId', p_version, 'status', 'unpublished');
end $$;

-- As before, and a version that was taken down can also be put back.
create or replace function public.publish_course(p_user uuid, p_version uuid, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.course_versions;
  v_course public.courses;
begin
  if not app.has_permission(p_user, 'course.publish') then
    raise exception 'FORBIDDEN: You cannot publish courses.';
  end if;
  select * into v_version from public.course_versions where id = p_version;
  select * into v_course from public.courses where id = v_version.course_id and deleted_at is null for update;
  if v_course.id is null then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  select * into v_version from public.course_versions where id = p_version for update;
  if v_course.status = 'archived' or not (v_version.status = 'approved' or (v_version.status = 'unpublished' and v_course.published_version_id = p_version)) then
    raise exception 'INVALID_STATE: Only an approved course can be published.';
  end if;

  update public.course_versions set status = 'unpublished' where course_id = v_course.id and status = 'published';
  update public.course_versions set status = 'archived' where id = v_course.published_version_id and status = 'unpublished' and id <> p_version;
  update public.course_versions set status = 'published' where id = p_version;
  if v_course.status = 'published' then
    update public.courses set published_version_id = p_version where id = v_course.id;
  else
    update public.courses set published_version_id = p_version, status = 'published' where id = v_course.id;
  end if;
  perform public.record_audit(p_user, 'publish-course', 'course_versions', p_version,
    jsonb_build_object('published_version_id', v_course.published_version_id),
    jsonb_build_object('published_version_id', p_version), p_ip, p_request_id);
  return jsonb_build_object('versionId', p_version, 'status', 'published');
end $$;

-- Lesson files: learners through can_access, the course's creator, and reviewers. Thumbnails: creator and reviewers.
create function public.file_to_open(p_user uuid, p_asset uuid, p_version uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_lesson uuid;
  v_version uuid := p_version;
  v_key text;
  v_scan public.scan_status;
  v_allowed boolean;
begin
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

grant execute on function
  public.save_policy(uuid, uuid, public.policy_kind, text, boolean, date, inet, uuid), public.publish_policy(uuid, uuid, inet, uuid),
  public.decide_report(uuid, uuid, public.report_status, text, inet, uuid),
  public.decide_data_request(uuid, uuid, public.data_request_status, text, inet, uuid),
  public.save_incident(uuid, uuid, text, public.incident_severity, public.incident_status, timestamptz, text, jsonb, text, inet, uuid),
  public.unpublish_course(uuid, uuid, text, inet, uuid), public.file_to_open(uuid, uuid, uuid) to service_role;

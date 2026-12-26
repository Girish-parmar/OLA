-- P10a part 2: thumbnail and document uploads. Files are checked by content before they are attached.

-- Private: no browser policy exists, so a browser reaches a file only with a link the server signs.
insert into storage.buckets (id, name, public, file_size_limit) values ('course-files', 'course-files', false, 52428800);

insert into public.settings (key, value) values
  ('upload.document_max_bytes', '52428800'),
  ('upload.thumbnail_max_bytes', '5242880');

-- An upload that has been allowed but not yet checked.
create table public.upload_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null check (kind in ('document', 'slides', 'thumbnail')),
  target_id uuid not null, -- a lesson, or a course version for a thumbnail
  storage_key text not null unique,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index upload_tickets_user_idx on public.upload_tickets (user_id);
create trigger upload_tickets_updated_at before update on public.upload_tickets for each row execute function app.set_updated_at();
alter table public.upload_tickets enable row level security;

-- A new version keeps the thumbnail until another is uploaded.
alter table public.course_versions drop constraint course_versions_thumbnail_key_key;
create function app.keep_thumbnail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.thumbnail_key is null then
    select thumbnail_key into new.thumbnail_key from public.course_versions
    where course_id = new.course_id and version_no < new.version_no order by version_no desc limit 1;
  end if;
  return new;
end $$;
create trigger course_versions_thumbnail before insert on public.course_versions
for each row execute function app.keep_thumbnail();

create function app.check_file_edit(p_user uuid, p_kind text, p_target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_status public.course_version_status;
  v_type public.lesson_type;
begin
  if p_kind = 'thumbnail' then
    select c.creator_id, v.status into v_owner, v_status
    from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = p_target and c.deleted_at is null;
  else
    select c.creator_id, v.status, l.type into v_owner, v_status, v_type
    from public.lessons l
    join public.sections s on s.id = l.section_id
    join public.course_versions v on v.id = s.version_id
    join public.courses c on c.id = v.course_id
    where l.id = p_target and c.deleted_at is null;
  end if;
  if v_owner is null or not (app.has_permission(p_user, 'course.edit')
      or (v_owner = p_user and app.has_permission(p_user, 'course.create'))) then
    raise exception 'NOT_FOUND: That course was not found.';
  end if;
  if (p_kind = 'document' and v_type <> 'pdf') or (p_kind = 'slides' and v_type <> 'slides') then
    raise exception 'INVALID_STATE: This lesson does not take that kind of file.';
  end if;
  if v_status not in ('draft', 'changes_requested') then
    raise exception 'INVALID_STATE: Only a draft can be changed.';
  end if;
end $$;

create function public.prepare_upload(p_user uuid, p_kind text, p_target uuid, p_size bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_key text := p_kind || '/' || p_target || '/' || v_id;
begin
  perform app.check_file_edit(p_user, p_kind, p_target);
  if p_size > (select (value #>> '{}')::bigint from public.settings
      where key = case when p_kind = 'thumbnail' then 'upload.thumbnail_max_bytes' else 'upload.document_max_bytes' end) then
    raise exception 'VALIDATION_FAILED: This file is too large.';
  end if;
  insert into public.upload_tickets (id, user_id, kind, target_id, storage_key, size_bytes)
  values (v_id, p_user, p_kind, p_target, v_key, p_size);
  return jsonb_build_object('assetId', v_id, 'key', v_key);
end $$;

create function public.upload_ticket(p_user uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', t.kind, 'key', t.storage_key, 'size', t.size_bytes)
  from public.upload_tickets t where t.id = p_id and t.user_id = p_user
$$;

create function public.drop_upload(p_user uuid, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.upload_tickets where id = p_id and user_id = p_user
$$;

-- Attaches a file whose content has been checked. p_scan is the malware scanner's answer, and is not used for thumbnails.
create function public.finish_upload(p_user uuid, p_id uuid, p_scan public.scan_status, p_ip inet, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.upload_tickets;
begin
  select * into v_ticket from public.upload_tickets where id = p_id and user_id = p_user for update;
  if v_ticket.id is null then
    raise exception 'NOT_FOUND: That upload was not found.';
  end if;
  perform app.check_file_edit(p_user, v_ticket.kind, v_ticket.target_id); -- it may have been submitted meanwhile

  if v_ticket.kind = 'thumbnail' then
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

grant execute on function public.prepare_upload(uuid, text, uuid, bigint), public.upload_ticket(uuid, uuid),
  public.drop_upload(uuid, uuid), public.finish_upload(uuid, uuid, public.scan_status, inet, uuid) to service_role;

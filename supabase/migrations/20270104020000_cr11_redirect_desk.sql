-- CR-11: staff add and remove redirects, and see addresses that were not found.

create function public.save_redirect(p_user uuid, p_from text, p_to text, p_code integer, p_reason text, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform app.need(p_user, 'traffic.edit');
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  if exists (select 1 from public.redirects r where r.from_path = p_from) then
    raise exception 'INVALID_STATE: This old address already has a redirect. Remove that one first.';
  end if;
  -- A redirect would hide a page that people can open now.
  if exists (select 1 from public.courses c where c.status = 'published' and c.deleted_at is null and '/courses/' || c.slug = p_from)
     or exists (select 1 from public.profiles p where '/creators/' || p.creator_slug = p_from) then
    raise exception 'INVALID_STATE: A page is in use at the old address.';
  end if;
  begin
    insert into public.redirects (from_path, to_path, code) values (p_from, p_to, p_code) returning id into v_id;
  exception
    when check_violation then
      if sqlerrm like 'VALIDATION_FAILED: %' then
        raise exception '%', sqlerrm;
      end if;
      raise exception 'VALIDATION_FAILED: Use addresses inside this website, such as /courses/old-name. Staff and sign-in pages cannot be moved.';
    when unique_violation then
      raise exception 'INVALID_STATE: This old address already has a redirect. Remove that one first.';
  end;
  delete from public.broken_links b where b.path = p_from;
  perform public.record_audit(p_user, 'redirect.added', 'redirects', v_id, null,
    jsonb_build_object('from', p_from, 'to', p_to, 'code', p_code, 'reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('id', v_id);
end $$;

create function public.delete_redirect(p_user uuid, p_redirect uuid, p_reason text, p_ip inet, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.redirects;
begin
  perform app.need(p_user, 'traffic.edit');
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  delete from public.redirects r where r.id = p_redirect returning * into v_row;
  if v_row.id is null then
    raise exception 'NOT_FOUND: This redirect was already removed.';
  end if;
  perform public.record_audit(p_user, 'redirect.removed', 'redirects', v_row.id,
    jsonb_build_object('from', v_row.from_path, 'to', v_row.to_path, 'code', v_row.code),
    jsonb_build_object('reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('id', v_row.id);
end $$;
grant execute on function public.save_redirect(uuid, text, text, integer, text, inet, uuid), public.delete_redirect(uuid, uuid, text, inet, uuid) to service_role;

create table public.broken_links (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (char_length(path) <= 300),
  count integer not null default 1 check (count > 0),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index broken_links_last_seen_idx on public.broken_links (last_seen_at);
create trigger broken_links_updated_at before update on public.broken_links for each row execute function app.set_updated_at();
alter table public.broken_links enable row level security;
grant select on public.broken_links to authenticated;
create policy broken_links_read on public.broken_links for select to authenticated using ((select app.i_can('traffic.view')));

-- Called by the "page not found" screen. Anyone can call it, so it keeps no name, no address and no
-- query text, refuses private areas and anything like an email, and never holds more than 1,000 rows.
create function public.note_broken_link(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_path is null or char_length(p_path) > 300 or p_path !~ '^/[A-Za-z0-9._~%-][A-Za-z0-9._~%/-]*$' or p_path ~* '%40'
     or p_path ~ '^/(admin|super|creator|learn|api|sign-in|sign-up|two-step|reset|confirm|unsubscribe|maintenance)(/|$)' then
    return;
  end if;
  update public.broken_links set count = least(count, 2000000000) + 1, last_seen_at = now() where path = p_path;
  if found then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtext('broken_links'));
  if (select count(*) from public.broken_links) >= 1000 then
    -- The least seen goes first, so made-up addresses cannot push out a link that many people follow.
    delete from public.broken_links where id = (select b.id from public.broken_links b order by b.count, b.last_seen_at limit 1);
  end if;
  insert into public.broken_links (path) values (p_path)
  on conflict (path) do update set count = public.broken_links.count + 1, last_seen_at = now();
end $$;
grant execute on function public.note_broken_link(text) to anon, authenticated;

select cron.schedule('purge-broken-links', '47 2 * * *',
  $$delete from public.broken_links where last_seen_at < now() - interval '30 days'$$);

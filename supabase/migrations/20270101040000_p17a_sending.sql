-- P17a part 2 (CR-9): sending on a schedule, reading, unsubscribing, and the staff screen.

create extension if not exists pg_net with schema extensions;

-- The address and secret of the send-emails function live in Supabase Vault, which encrypts them.
-- Until the owner adds both, nothing is called. See docs/design/P17a.md.
create function app.call_email_sender() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'email_sender_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'email_sender_secret');
  v_time text := floor(extract(epoch from clock_timestamp()))::bigint::text;
begin
  if v_url is null or v_secret is null or not exists (
    select 1 from public.notifications where channel = 'email' and (
      (status = 'queued' and send_at <= now() and (is_urgent or not app.is_quiet_time(now())))
      or (status = 'sending' and updated_at < now() - interval '10 minutes'))) then
    return false;
  end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 45000, headers := jsonb_build_object(
    'Content-Type', 'application/json', 'x-sender-timestamp', v_time,
    'x-sender-signature', encode(extensions.hmac('send-emails:' || v_time, v_secret, 'sha256'), 'hex')));
  return true;
end $$;
select cron.schedule('send-emails', '* * * * *', 'select app.call_email_sender()');

-- As before, and it says who a message is for, which an unsubscribe link needs. An email nobody
-- tried to send for 3 days is given up, so switching sending on does not release old news.
drop function public.claim_emails(integer);
drop function app.claim_emails(integer, timestamptz);
create function app.claim_emails(p_limit integer, p_now timestamptz)
returns table (id uuid, user_id uuid, address text, title text, body text, path text, category public.notification_category)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  update public.notifications set status = 'queued' where status = 'sending' and updated_at < p_now - interval '10 minutes';
  update public.notifications set status = 'failed', last_error = coalesce(last_error, 'too_late')
  where status = 'queued' and (first_tried_at < p_now - interval '23 hours' or created_at < p_now - interval '3 days');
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
  select t.id, t.user_id, coalesce(t.address, u.email::text), t.title, t.body, t.path, t.category from taken t left join auth.users u on u.id = t.user_id;
end $$;
create function public.claim_emails(p_limit integer)
returns table (id uuid, user_id uuid, address text, title text, body text, path text, category public.notification_category)
language sql security definer set search_path = '' as $$
  select * from app.claim_emails(least(greatest(p_limit, 1), 100), now())
$$;

create index notifications_unread_idx on public.notifications (user_id) where channel = 'in_app' and read_at is null;

-- Empty means all of them.
create function public.mark_read(p_user uuid, p_notification uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  update public.notifications set read_at = now()
  where user_id = p_user and channel = 'in_app' and read_at is null and (p_notification is null or id = p_notification);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- p_seen is when the editor's copy was last changed, so two people cannot overwrite each other.
create function public.save_template(p_user uuid, p_template uuid, p_title text, p_body text, p_seen timestamptz, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.templates;
  v_new public.templates;
begin
  perform app.need(p_user, 'notification.edit');
  select * into v_old from public.templates where id = p_template for update;
  if v_old.id is null then
    raise exception 'NOT_FOUND: That template was not found.';
  end if;
  if v_old.updated_at <> p_seen then
    raise exception 'INVALID_STATE: Someone else has changed this template. Close it and open it again.';
  end if;
  begin
    update public.templates set title = p_title, body = p_body where id = p_template returning * into v_new;
  exception when check_violation then
    raise exception '%', sqlerrm; -- the trigger's message names the wrong variable
  end;
  perform public.record_audit(p_user, 'save-template', 'templates', p_template,
    jsonb_build_object('title', v_old.title, 'body', v_old.body), jsonb_build_object('title', v_new.title, 'body', v_new.body), p_ip, p_request_id);
  return jsonb_build_object('templateId', v_new.id, 'updatedAt', v_new.updated_at);
end $$;

-- Only ever to the person who asks. Each value shows as its own name in square brackets.
create function public.send_test(p_user uuid, p_template uuid, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_template public.templates;
  v_values jsonb;
begin
  perform app.need(p_user, 'notification.edit');
  select * into v_template from public.templates where id = p_template;
  if v_template.id is null then
    raise exception 'NOT_FOUND: That template was not found.';
  end if;
  select coalesce(jsonb_object_agg(name, '[' || name || ']'), '{}') into v_values from unnest(v_template.variables) name;
  insert into public.notifications (user_id, event, channel, category, is_urgent, title, body, path, dedupe_key, status, sent_at)
  values (p_user, 'template_test', v_template.channel, 'security', true, 'Test: ' || app.fill_text(v_template.title, v_values), app.fill_text(v_template.body, v_values),
    v_template.path, 'test:' || p_request_id, case v_template.channel when 'in_app' then 'sent' else 'queued' end::public.notification_status,
    case v_template.channel when 'in_app' then now() end);
  perform public.record_audit(p_user, 'send-test', 'templates', p_template, null, null, p_ip, p_request_id);
  return jsonb_build_object('channel', v_template.channel);
end $$;

-- What happened to each email. Addresses are masked and the text is left out.
create function public.email_log(p_status public.notification_status default null, p_limit integer default 50)
returns table (id uuid, title text, receiver text, status public.notification_status, attempts integer, last_error text, created_at timestamptz, sent_at timestamptz, send_at timestamptz, total bigint)
language sql stable security definer set search_path = '' as $$
  select n.id, n.title, regexp_replace(coalesce(n.address, u.email::text), '^(.).*(@.*)$', '\1***\2'), n.status, n.attempts, n.last_error, n.created_at, n.sent_at, n.send_at, count(*) over ()
  from public.notifications n left join auth.users u on u.id = n.user_id
  where (select app.i_can('notification.view')) and n.channel = 'email' and (p_status is null or n.status = p_status)
  order by n.created_at desc, n.id limit least(greatest(p_limit, 1), 200)
$$;
grant execute on function public.email_log(public.notification_status, integer) to authenticated;
grant execute on function public.claim_emails(integer), public.mark_read(uuid, uuid), public.save_template(uuid, uuid, text, text, timestamptz, inet, uuid),
  public.send_test(uuid, uuid, inet, uuid) to service_role;

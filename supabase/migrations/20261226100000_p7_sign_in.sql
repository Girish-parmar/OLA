-- P7 part 1: age check, activation on email confirmation, sign-in lockout.

create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_text text := new.raw_user_meta_data ->> 'dob';
  v_dob date;
begin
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

create function app.activate_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set state = 'active'
  where user_id = new.id and state = 'pending' and is_minor is false;
  return new;
end $$;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function app.activate_confirmed_user();

-- Counts an attempt before the password is checked. p_key is a hash of the email.
create function public.sign_in_attempt(p_key text)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  c_limit constant integer := 5;
  c_window constant interval := interval '15 minutes';
  v_bucket text := 'signin:' || p_key;
  v_row public.rate_limits;
begin
  perform pg_advisory_xact_lock(hashtext(v_bucket));
  select * into v_row from public.rate_limits r where r.bucket = v_bucket;
  if v_row.id is null or v_row.window_start <= now() - c_window then
    delete from public.rate_limits r where r.bucket = v_bucket;
    insert into public.rate_limits (bucket, window_start) values (v_bucket, now());
    return query select true, 0;
  elsif v_row.count >= c_limit then
    return query select false, greatest(1, ceil(extract(epoch from v_row.window_start + c_window - now())))::integer;
  else
    -- The lock runs 15 minutes from the fifth try, not from the first.
    update public.rate_limits r set count = r.count + 1,
      window_start = case when r.count + 1 >= c_limit then now() else r.window_start end
    where r.id = v_row.id;
    return query select true, 0;
  end if;
end $$;

create function public.sign_in_succeeded(p_key text) returns void
language sql security definer set search_path = '' as $$
  delete from public.rate_limits r where r.bucket = 'signin:' || p_key
$$;

grant execute on function public.sign_in_attempt(text), public.sign_in_succeeded(text) to service_role;

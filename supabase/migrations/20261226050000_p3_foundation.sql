-- P3: private schema, closed default privileges, shared trigger functions.

create schema if not exists app;
comment on schema app is 'Internal helpers. Not exposed by the API.';

-- Nothing is reachable until a migration grants it.
revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;

grant usage on schema app to anon, authenticated, service_role;

create function app.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Usage: trigger app.enforce_transition('<column>', '<first state>', '<json map from state to allowed states>')
create function app.enforce_transition() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_column text := tg_argv[0];
  v_new text := to_jsonb(new) ->> v_column;
  v_old text;
begin
  if tg_op = 'INSERT' then
    if v_new is distinct from tg_argv[1] then
      raise exception 'INVALID_STATE: % must start as %', tg_table_name, tg_argv[1] using errcode = 'check_violation';
    end if;
    return new;
  end if;
  v_old := to_jsonb(old) ->> v_column;
  if v_new is distinct from v_old
     and not coalesce((tg_argv[2]::jsonb -> v_old) ? v_new, false) then
    raise exception 'INVALID_STATE: % cannot go from % to %', tg_table_name, v_old, v_new using errcode = 'check_violation';
  end if;
  return new;
end $$;

create function app.reject_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is insert-only', tg_table_name using errcode = 'insufficient_privilege';
end $$;

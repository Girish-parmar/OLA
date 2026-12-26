begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

create function pg_temp.signup(p_id uuid, p_dob text, p_confirmed boolean default false) returns void language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_id || '@example.test',
    case when p_dob is null then '{}'::jsonb else jsonb_build_object('dob', p_dob) end, case when p_confirmed then now() end, now(), now())
$$;
create function pg_temp.state(p_id uuid) returns text language sql as $$ select state::text from public.profiles where user_id = p_id $$;
\set adult '00000000-0000-4000-9000-000000000001'
\set nodob '00000000-0000-4000-9000-000000000002'
\set child '00000000-0000-4000-9000-000000000003'

select lives_ok(format('select pg_temp.signup(%L, ''1990-05-01'')', :'adult'), 'an adult can sign up');
select is(pg_temp.state(:'adult'), 'pending', 'and waits for email confirmation');
update auth.users set email_confirmed_at = now() where id = :'adult';
select is(pg_temp.state(:'adult'), 'active', 'confirming activates the account');
select pg_temp.signup(:'nodob', null, true);
select is(pg_temp.state(:'nodob'), 'pending', 'without a date of birth the account stays pending');
select throws_ok(format('select pg_temp.signup(%L, %L)', :'child', ((now() at time zone 'Asia/Kolkata')::date - interval '18 years' + interval '1 day')::date::text),
  'P0001', 'CONSENT_REQUIRED: You must be 18 or older.', 'one day under 18 is refused');
select is((select count(*) from auth.users where id = :'child'), 0::bigint, 'and nothing is stored');
select lives_ok(format('select pg_temp.signup(%L, %L)', :'child', ((now() at time zone 'Asia/Kolkata')::date - interval '18 years')::date::text), 'the 18th birthday is enough');
select throws_ok($$ select pg_temp.signup(gen_random_uuid(), '2000-02-30') $$, '22008', null, 'an impossible date is refused');

set local role service_role;
select is((select count(*) from generate_series(1, 7), lateral sign_in_attempt('k' || repeat('', generate_series)) a where a.allowed), 5::bigint, 'five tries, then locked');
select ok((select not allowed and retry_after_seconds between 890 and 900 from sign_in_attempt('k')), 'the lock says how long to wait');
select sign_in_succeeded('k');
select ok((select allowed from sign_in_attempt('k')), 'a success clears the count');
reset role;
set local role anon;
select throws_ok($$ select sign_in_attempt('k') $$, '42501', null, 'the browser cannot touch the count');
reset role;

select * from finish();
rollback;

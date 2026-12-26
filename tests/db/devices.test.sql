begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(16);

\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set admin '00000000-0000-4000-8000-000000000002'
create function pg_temp.session(p_id int, p_user uuid, p_age interval default '0', p_agent text default null) returns uuid language plpgsql as $$
declare v uuid := ('00000000-0000-4000-9000-0000000000' || lpad(p_id::text, 2, '0'))::uuid;
begin
  insert into auth.sessions (id, user_id, created_at, user_agent, ip) values (v, p_user, now() - p_age, p_agent, '203.0.113.9');
  update public.devices set last_seen_at = now() - p_age where session_id = v;
  return v;
end $$;
create function pg_temp.live(p_user uuid) returns bigint language sql as $$ select count(*) from auth.sessions where user_id = p_user $$;
create function pg_temp.act_as(p_user text, p_session text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'session_id', p_session)::text, true),
         set_config('role', 'authenticated', true)
$$;

select pg_temp.session(1, :'user1', '2 hours', 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36');
select pg_temp.session(2, :'user1', '1 hour', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18) Version/18 Safari/604.1');
select is((select label from devices where session_id = '00000000-0000-4000-9000-000000000001'), 'Chrome on Android', 'a session is listed with a readable name');
select pg_temp.session(3, :'user1');
select is(pg_temp.live(:'user1'), 2::bigint, 'only two sessions stay');
select is_empty($$ select 1 from auth.sessions where id = '00000000-0000-4000-9000-000000000001' $$, 'the least recently used one is signed out');
select is((select event::text from sessions_log where session_id = '00000000-0000-4000-9000-000000000001' and event <> 'signed_in'), 'replaced', 'and the log says why');

select pg_temp.act_as(:'user1', '00000000-0000-4000-9000-000000000001');
select throws_ok('select check_session()', 'PT401', 'Your session has ended. Sign in again.', 'an ended session is refused at once');
reset role;
select pg_temp.act_as(:'user1', '00000000-0000-4000-9000-000000000002');
select lives_ok('select check_session()', 'an ordinary person is not timed out');
select is((select count(*) from my_devices()), 2::bigint, 'they see their two devices');
select is((select count(*) from my_devices() where current), 1::bigint, 'and which one they are on');
select throws_ok('select * from devices', '42501', null, 'but not the table');
reset role;

select pg_temp.session(4, :'admin', '31 minutes');
select pg_temp.act_as(:'admin', '00000000-0000-4000-9000-000000000004');
select throws_ok('select check_session()', 'PT401', null, 'staff away for 31 minutes are refused');
reset role;
select is(use_session(:'admin', '00000000-0000-4000-9000-000000000004'), false, 'server actions refuse it too');
select pg_temp.session(5, :'admin', '29 minutes');
select is(use_session(:'admin', '00000000-0000-4000-9000-000000000005'), true, '29 minutes is still fine');
select ok((select last_seen_at = now() from devices where session_id = '00000000-0000-4000-9000-000000000005'), 'and using it starts the clock again');
select is(use_session(:'user2', '00000000-0000-4000-9000-000000000005'), false, 'nobody can use another person''s session');

select throws_ok(format('select revoke_sessions(%L, %L, null)', :'user2', (select id from devices where session_id = '00000000-0000-4000-9000-000000000002')),
  'P0001', 'NOT_FOUND: That device is not signed in.', 'nobody can sign out another person''s device');
select is(revoke_sessions(:'user1', null, '203.0.113.5') ->> 'count', '2', 'sign out everywhere ends every session');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(44);
\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set session '00000000-0000-4000-8000-00000000f001'
\set other '00000000-0000-4000-8000-00000000f002'
create function pg_temp.act_as(p_user text, p_level text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_level)::text, true),
         set_config('role', 'authenticated', true)
$$;
create function pg_temp.flip(p_user text, p_key text, p_on boolean, p_reason text default 'A reason for this test', p_session text default '00000000-0000-4000-8000-00000000f001') returns jsonb language sql as $$
  select public.set_flag(p_user::uuid, p_session::uuid, p_key, p_on, p_reason, null, null)
$$;
create function pg_temp.entered(p_method text, p_ago interval) returns void language sql as $$
  delete from auth.mfa_amr_claims where session_id = '00000000-0000-4000-8000-00000000f001';
  insert into auth.mfa_amr_claims (id, session_id, created_at, updated_at, authentication_method)
  values (gen_random_uuid(), '00000000-0000-4000-8000-00000000f001', now(), now() - p_ago, p_method)
$$;
insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (:'session', :'super', now(), now(), 'aal2'), (:'other', :'admin', now(), now(), 'aal2');

-- Who may flip a switch, and with what
select results_eq('select key, enabled from feature_flags order by key', $$ values ('maintenance', false), ('payments', true), ('sign_ups', true) $$, 'the switches start in the open position');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true) $$, :'super'), 'P0001', 'MFA_REQUIRED: Enter a new code from your authenticator app.', 'a code is needed');
select pg_temp.entered('password', '0 minutes');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true) $$, :'super'), 'P0001', 'MFA_REQUIRED: Enter a new code from your authenticator app.', 'a password is not a code');
select pg_temp.entered('totp', '6 minutes');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true) $$, :'super'), 'P0001', 'MFA_REQUIRED: Enter a new code from your authenticator app.', 'an old code is not enough');
select pg_temp.entered('totp', '0 minutes');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true, 'A reason for this test', %L) $$, :'super', :'other'), 'P0001', 'MFA_REQUIRED: Enter a new code from your authenticator app.', 'somebody else''s session does not count');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true) $$, who), 'P0001', 'FORBIDDEN: You do not have permission to do this.', who || ' cannot flip a switch')
from (values (:'admin'), (:'creator'), (:'user1')) v (who);
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', true, '  too short ') $$, :'super'), 'P0001', 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.', 'a reason is needed');
select throws_ok(format($$ select pg_temp.flip(%L, 'no_such_switch', true) $$, :'super'), 'P0001', 'NOT_FOUND: There is no such switch.', 'an unknown switch is refused');
select throws_ok(format($$ select pg_temp.flip(%L, 'maintenance', false) $$, :'super'), 'P0001', 'INVALID_STATE: The switch is already set that way. Reload the page.', 'the same value is refused');
select is((select count(*) from audit_logs where action = 'flag.changed'), 0::bigint, 'refused changes are not recorded as changes');

-- Maintenance
select ok(not site_paused(null), 'the site is open');
select lives_ok(format($$ select pg_temp.flip(%L, 'maintenance', true, '  Moving the database  ') $$, :'super'), 'a super admin closes the site');
select results_eq($$ select actor_id, before, after from audit_logs where action = 'flag.changed' $$,
  format($$ values (%L::uuid, '{"key": "maintenance", "enabled": false}'::jsonb, '{"key": "maintenance", "enabled": true, "reason": "Moving the database"}'::jsonb) $$, :'super'), 'who, what and why are recorded');
select ok(site_paused(null), 'visitors wait');
select ok(site_paused(:'user1'), 'learners wait');
select ok(site_paused(:'creator'), 'creators wait');
select ok(not site_paused(:'admin'), 'admins keep working');
select ok(not site_paused(:'super'), 'super admins keep working');
update profiles set state = 'suspended' where user_id = :'admin';
select ok(site_paused(:'admin'), 'a suspended admin waits');

-- Sign-ups
select lives_ok(format($$ select pg_temp.flip(%L, 'sign_ups', false) $$, :'super'), 'a super admin closes sign-ups');
select throws_ok($$ insert into auth.users (id, email) values (gen_random_uuid(), 'late@example.test') $$, 'P0001', 'FEATURE_DISABLED: New accounts are closed for now.', 'no account can be made, in any way');
select lives_ok(format($$ select pg_temp.flip(%L, 'sign_ups', true) $$, :'super'), 'and opens them again');
select lives_ok($$ insert into auth.users (id, email) values (gen_random_uuid(), 'later@example.test') $$, 'accounts can be made again');

-- Redirects
select lives_ok($$ insert into redirects (from_path, to_path, code) values ('/t/a', '/t/b', 301), ('/t/b', '/t/c', 302) $$, 'redirects may follow each other');
select throws_ok($$ insert into redirects (from_path, to_path, code) values ('/t/c', '/t/a', 301) $$, '23514', 'VALIDATION_FAILED: This redirect leads back to itself.', 'a loop through several redirects is refused');
select throws_ok($$ update redirects set to_path = '/t/a' where from_path = '/t/b' $$, '23514', 'VALIDATION_FAILED: This redirect leads back to itself.', 'also when one is changed');
select throws_ok($$ insert into redirects (from_path, to_path, code) values ('/t/x', '/t/x', 301) $$, '23514', null, 'a redirect to itself is refused');
select throws_ok(format($$ insert into redirects (from_path, to_path, code) values ('/t/out', %L, 301) $$, place), '23514', null, 'not inside this website: ' || place)
from (values ('https://example.com'), ('//example.com'), ('/\example.com'), ('courses'), ('/a?b=c')) v (place);
select throws_ok(format($$ insert into redirects (from_path, to_path, code) values (%L, '/about', 301) $$, place), '23514', null, 'cannot be redirected: ' || place)
from (values ('/'), ('/admin/tickets'), ('/super'), ('/api/revalidate'), ('/sign-in'), ('/two-step'), ('/maintenance')) v (place);
select throws_ok($$ insert into redirects (from_path, to_path, code) values ('/t/code', '/about', 307) $$, '23514', null, 'only 301 and 302');

select is(site_rules() -> 'redirects' -> '/t/b', '{"to": "/t/c", "code": 302}'::jsonb, 'the website can read them');
select pg_temp.act_as(:'user1');
select is_empty('select * from redirects', 'a user cannot list redirects');
reset role;

select * from finish();
rollback;

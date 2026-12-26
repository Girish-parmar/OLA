begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
create function pg_temp.act_as(p_user text, p_level text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_level)::text, true),
         set_config('role', 'authenticated', true)
$$;

select pg_temp.act_as(:'admin', 'aal1');
select is_empty('select my_permissions()', 'an admin on one step has no rights');
select is((select count(*) from courses), 1::bigint, 'and sees no drafts');
select is(my_two_step(), '{"required": true, "step": "setup"}'::jsonb, 'and is asked to set it up');
reset role;
select pg_temp.act_as(:'admin', 'aal2');
select is((select count(*) from courses), 3::bigint, 'after the second step the rights work');
reset role;

select pg_temp.act_as(:'creator1', 'aal1');
select is((select count(*) from my_permissions()), 1::bigint, 'a creator without two-step keeps their right');
select is(my_two_step(), '{"required": false, "step": "done"}'::jsonb, 'and is not asked');
reset role;
insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
values ('00000000-0000-4000-9000-0000000000f1', :'creator1', 'totp', 'unverified', 'x', now(), now());
update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-9000-0000000000f1';
select pg_temp.act_as(:'creator1', 'aal1');
select is_empty('select my_permissions()', 'once set up, one step is not enough');
select is(my_two_step() ->> 'step', 'verify', 'and the code is asked for');
reset role;
delete from auth.mfa_factors where id = '00000000-0000-4000-9000-0000000000f1';
select results_eq($$ select action from audit_logs where entity_id = '00000000-0000-4000-9000-0000000000f1' order by action $$,
  $$ values ('two-step.added'), ('two-step.removed') $$, 'setting up and removing are audited');

set local role anon;
select throws_ok('select my_two_step()', '42501', null, 'visitors cannot ask');
reset role;
set local role authenticated;
select throws_ok($$ select check_two_step(gen_random_uuid()) $$, '42501', null, 'nobody can ask about someone else');
reset role;

select * from finish();
rollback;

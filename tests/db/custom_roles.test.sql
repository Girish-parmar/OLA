begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(21);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set user1 '00000000-0000-4000-8000-000000000021'
create function pg_temp.role(p_key text) returns uuid language sql as $$ select id from public.roles where key = p_key $$;
create function pg_temp.make(p_actor uuid, p_name text, p_from text) returns jsonb language sql as
  $$ select public.create_role(p_actor, p_name, pg_temp.role(p_from), 'A reason for this test', null, null) $$;
create function pg_temp.change(p_actor uuid, p_key text, p_add text[], p_remove text[] default '{}') returns jsonb language sql as
  $$ select public.update_role(p_actor, pg_temp.role(p_key), p_add, p_remove, 'A reason for this test', null, null) $$;

select throws_ok(format('select pg_temp.make(%L, ''Support'', ''user'')', :'admin'), 'P0001', 'FORBIDDEN: You do not have permission to do this.', 'an admin cannot create a role');
select throws_ok(format('select pg_temp.make(%L, ''Second Owner'', ''super_admin'')', :'super'), 'P0001', 'FORBIDDEN: A role that can appoint admins cannot be copied.', 'the super_admin role cannot be copied');
select lives_ok(format('select pg_temp.make(%L, ''  Support Agent  '', ''user'')', :'super'), 'a super_admin creates a role');
select results_eq($$ select name, is_system from roles where key = 'support_agent' $$, $$ values ('Support Agent', false) $$, 'with a clean name and key');
select throws_ok(format('select pg_temp.make(%L, ''support agent'', ''user'')', :'super'), 'P0001', 'VALIDATION_FAILED: A role with this name already exists.', 'names are unique');
select lives_ok(format('select pg_temp.make(%L, ''सहायता'', ''admin'')', :'super'), 'a name without Latin letters works');
select results_eq($$ select cardinality(app.role_rights(id)) from roles where name = 'सहायता' $$, array[32], 'a copy takes the same rights');

select lives_ok(format('select pg_temp.change(%L, ''support_agent'', ''{ticket.view,ticket.edit}'')', :'super'), 'rights can be added');
select is(app.role_rights(pg_temp.role('support_agent')), '{ticket.edit,ticket.view}'::text[], 'and are saved');
select lives_ok(format('select pg_temp.change(%L, ''support_agent'', ''{}'', ''{ticket.edit}'')', :'super'), 'and removed');
select is((select count(*) from audit_logs where action = 'update-role' and entity_id = pg_temp.role('support_agent')
  and before is not null and after ->> 'reason' = 'A reason for this test'), 2::bigint, 'each change is audited');

select throws_ok(format('select pg_temp.change(%L, ''super_admin'', ''{course.edit}'')', :'super'), 'P0001', 'FORBIDDEN: You cannot change a role that you hold.', 'nobody changes a role they hold');
select throws_ok(format('select pg_temp.change(%L, ''support_agent'', ''{admin.assign}'')', :'super'), 'P0001', 'FORBIDDEN: The right to appoint admins cannot be changed here.', 'the owner right cannot be added');
select throws_ok(format('select pg_temp.change(%L, ''user'', ''{ticket.view}'')', :'user1'), 'P0001', 'FORBIDDEN: You do not have permission to do this.', 'a user cannot change a role');
select set_config('app.actor_id', '', true);
delete from user_roles where user_id = :'super' and role_id = pg_temp.role('user');
select throws_ok(format('select pg_temp.change(%L, ''user'', ''{ticket.view}'')', :'super'), 'P0001', 'FORBIDDEN: Everyone has this role, so it cannot be given staff rights.', 'the sign-up role gets no staff rights');
select throws_ok(format('select pg_temp.change(%L, ''support_agent'', ''{nothing.view}'')', :'super'), 'P0001', 'NOT_FOUND: This right does not exist.', 'unknown right');
select throws_ok(format('select pg_temp.change(%L, ''support_agent'', ''{}'')', :'super'), 'P0001', 'VALIDATION_FAILED: Choose rights to add or remove.', 'an empty change is refused');
select throws_ok(format('select update_role(%L, gen_random_uuid(), ''{ticket.view}'', ''{}'', ''A reason for this test'', null, null)', :'super'), 'P0001', 'NOT_FOUND: This role does not exist.', 'unknown role');

set local role service_role;
select throws_ok($$ insert into roles (key, name) values ('sneaky', 'Sneaky') $$, '42501', null, 'the server key cannot add roles directly');
select throws_ok($$ update roles set name = 'Changed' $$, '42501', null, 'nor rename them');
reset role;
set local role authenticated;
select throws_ok($$ select create_role(gen_random_uuid(), 'x', gen_random_uuid(), 'x', null, null) $$, '42501', null, 'the browser cannot call the function');
reset role;

select * from finish();
rollback;

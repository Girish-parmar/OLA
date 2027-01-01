begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(38);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;
create function pg_temp.role(p_key text) returns uuid language sql as $$ select id from public.roles where key = p_key $$;
create function pg_temp.give(p_actor uuid, p_user uuid, p_key text, p_expires timestamptz default null, p_reason text default 'A reason for this test') returns jsonb
language sql as $$ select public.assign_role(p_actor, p_user, pg_temp.role(p_key), p_expires, p_reason, null, null) $$;
create function pg_temp.take(p_actor uuid, p_user uuid, p_key text) returns jsonb
language sql as $$ select public.revoke_role(p_actor, p_user, pg_temp.role(p_key), 'A reason for this test', null, null) $$;

-- Only the seed super_admin, whatever other tests left behind
delete from user_roles where role_id = pg_temp.role('super_admin') and user_id <> :'super';
-- A staff role that an admin may give, and one that holds a right the admin lacks
insert into roles (key, name) values ('test_support', 'Test Support'), ('test_auditor', 'Test Auditor');
insert into role_permissions (role_id, permission_id) select pg_temp.role('test_support'), id from permissions where key in ('ticket.view', 'ticket.edit');
insert into role_permissions (role_id, permission_id) select pg_temp.role('test_auditor'), id from permissions where key = 'audit.view';

-- Every role against every right, written out by hand rather than read from the migration
create temp table expected (person uuid, rights text[]);
insert into expected values
  (:'super', '{user.view,role.view,audit.view,setting.view,course.view,creator.view,order.view,certificate.view,ticket.view,moderation.view,policy.view,consent.view,incident.view,notification.view,report.view,traffic.view,flag.view,user.export,order.export,ticket.export,consent.export,report.export,audit.export,role.assign,admin.assign,flag.edit}'),
  (:'admin', '{user.view,role.view,setting.view,course.view,creator.view,order.view,certificate.view,ticket.view,moderation.view,policy.view,consent.view,notification.view,report.view,traffic.view,flag.view,consent.edit,incident.view,incident.edit,user.edit,user.suspend,role.assign,creator.approve,course.edit,course.approve,course.publish,order.refund,certificate.edit,ticket.edit,ticket.assign,moderation.edit,policy.edit,policy.publish,notification.edit,traffic.edit,setting.edit}'),
  (:'creator1', '{course.create}'), (:'user1', '{}');
select is((select count(*) from permissions), 45::bigint, 'the matrix covers every right');
select is_empty($$ select e.person, p.key from expected e cross join permissions p where check_permission(e.person, p.key) <> (p.key = any (e.rights)) $$,
  'each role has exactly its rights, across every role and right');

-- Who may give what
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'user1', :'user2', 'admin'), 'P0001', 'FORBIDDEN: You do not have permission to do this.', 'a user cannot give a role');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'creator1', :'user2', 'creator'), 'P0001', 'FORBIDDEN: You do not have permission to do this.', 'a creator cannot give a role');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'user2', 'super_admin'), 'P0001', 'FORBIDDEN: Only a super admin can change this person or role.', 'an admin cannot make a super_admin');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'user2', 'admin'), 'P0001', 'FORBIDDEN: Only a super admin can change this person or role.', 'an admin cannot make an admin');
select throws_ok(format('select pg_temp.take(%L, %L, %L)', :'admin', :'super', 'super_admin'), 'P0001', 'FORBIDDEN: Only a super admin can change this person or role.', 'an admin cannot remove a super_admin');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'super', 'test_support'), 'P0001', 'FORBIDDEN: Only a super admin can change this person or role.', 'an admin cannot touch a super_admin at all');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'user2', 'test_auditor'), 'P0001', 'FORBIDDEN: This role has rights that you do not have.', 'an admin cannot give rights they lack');
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'user2', 'creator'), 'P0001', 'FORBIDDEN: This role has rights that you do not have.', 'an admin cannot skip creator approval');
select lives_ok(format('select pg_temp.give(%L, %L, %L)', :'admin', :'user2', 'test_support'), 'an admin can give a staff role within their rights');
select ok(check_permission(:'user2', 'ticket.edit'), 'the role works at once');
select lives_ok(format('select pg_temp.take(%L, %L, %L)', :'admin', :'user2', 'test_support'), 'and can remove it');
select ok(not check_permission(:'user2', 'ticket.edit'), 'the right ends at once');

-- Own role and last super_admin
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'super', :'super', 'admin'), 'P0001', 'FORBIDDEN: You cannot change your own role.', 'nobody gives themselves a role');
select throws_ok(format('select pg_temp.take(%L, %L, %L)', :'super', :'super', 'super_admin'), 'P0001', 'FORBIDDEN: You cannot change your own role.', 'nobody removes their own role');
select throws_ok(format('insert into user_roles (user_id, role_id, reason, granted_by) values (%1$L, pg_temp.role(%2$L), %3$L, %1$L)', :'user2', 'admin', 'Written past the function'),
  'P0001', 'FORBIDDEN: You cannot change your own role.', 'the trigger holds without the function');
select set_config('app.actor_id', '', true);
select throws_ok(format('delete from user_roles where user_id = %L', :'super'), 'P0001', 'FORBIDDEN: The last super admin cannot be removed.', 'the last super_admin role cannot be deleted');
select throws_ok(format('update user_roles set expires_at = now() + interval ''1 day'' where user_id = %L', :'super'), 'P0001', 'FORBIDDEN: The last super admin cannot be removed.', 'nor given an end date');
select throws_ok(format('update profiles set state = ''suspended'' where user_id = %L', :'super'), 'P0001', 'FORBIDDEN: The last super admin cannot be removed.', 'nor suspended');
select throws_ok($$ delete from role_permissions where permission_id = (select id from permissions where key = 'admin.assign') $$, 'P0001', 'FORBIDDEN: The last super admin cannot be removed.', 'nor stripped of the right');
select lives_ok(format('select pg_temp.give(%L, %L, %L, now() + interval ''1 day'')', :'super', :'user2', 'super_admin'), 'a super_admin can appoint another, with an end date');
select throws_ok(format('select pg_temp.take(%L, %L, %L)', :'user2', :'super', 'super_admin'), 'P0001', 'FORBIDDEN: The last super admin cannot be removed.', 'a temporary super_admin does not count as the last');
select lives_ok(format('select pg_temp.give(%L, %L, %L)', :'super', :'user2', 'super_admin'), 'the end date can be removed');
select lives_ok(format('select pg_temp.take(%L, %L, %L)', :'user2', :'super', 'super_admin'), 'with two, one can go');

-- Validation (user2 is now the super_admin)
select throws_ok(format('select pg_temp.give(%L, %L, %L, now() - interval ''1 second'')', :'user2', :'user1', 'admin'), 'P0001', 'VALIDATION_FAILED: The end date must be in the future.', 'a past end date is refused');
select throws_ok(format('select pg_temp.give(%L, %L, %L, null, %L)', :'user2', :'user1', 'admin', '   short   '), 'P0001', 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.', 'a short reason is refused');
select throws_ok(format('select assign_role(%L, %L, gen_random_uuid(), null, ''A reason for this test'', null, null)', :'user2', :'user1'), 'P0001', 'NOT_FOUND: This role does not exist.', 'an unknown role is refused');
select throws_ok(format('select pg_temp.give(%L, gen_random_uuid(), %L)', :'user2', 'admin'), 'P0001', 'NOT_FOUND: This person does not exist.', 'an unknown person is refused');
select throws_ok(format('select pg_temp.take(%L, %L, %L)', :'user2', :'user1', 'admin'), 'P0001', 'NOT_FOUND: This person does not have this role.', 'a role not held cannot be removed');
update profiles set state = 'suspended' where user_id = :'user1';
select throws_ok(format('select pg_temp.give(%L, %L, %L)', :'user2', :'user1', 'admin'), 'P0001', 'INVALID_STATE: This account is not active.', 'a suspended person cannot get a role');

-- Records
select results_eq(format($$ select action, before is null, after ->> 'reason' from audit_logs where actor_id = %L and action = 'assign-role' $$, :'admin'),
  $$ values ('assign-role', true, 'A reason for this test') $$, 'a change is audited with its reason, and a refusal leaves no success row');
select is((select count(*) from jobs where kind = 'notify_role_changed' and payload ->> 'userId' = :'user2'), 4::bigint, 'every change queues a notice');

-- Direct access
set local role service_role;
select throws_ok($$ delete from user_roles $$, '42501', null, 'the server key cannot change roles directly');
select throws_ok($$ insert into role_permissions (role_id, permission_id) values (gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'nor rights');
reset role;
select pg_temp.act_as(:'creator1');
select is_empty('select * from people_with_roles()', 'a creator sees no people');
select throws_ok(format('select assign_role(%L, %L, gen_random_uuid(), null, ''Calling it directly'', null, null)', :'user2', :'creator1'), '42501', null, 'the browser cannot call the function and claim to be someone else');
reset role;
select pg_temp.act_as(:'admin');
select results_eq($$ select full_name, masked_email from people_with_roles('CREATOR1@example.test') $$, $$ values ('Sample Creator1', 'c***@example.test') $$, 'an admin finds a person by exact email, shown masked');
reset role;

select * from finish();
rollback;

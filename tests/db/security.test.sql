begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(37);

-- Every table, including ones added later
select is_empty($$ select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity $$,
  'every public table has row-level security');
select is_empty($$ select t.relname from pg_class t where t.relnamespace = 'public'::regnamespace and t.relkind = 'r'
  and (select count(*) from pg_attribute a where a.attrelid = t.oid and not a.attisdropped
    and ((a.attname = 'id' and a.atttypid = 'uuid'::regtype) or (a.attname in ('created_at', 'updated_at') and a.atttypid = 'timestamptz'::regtype))) <> 3 $$,
  'every public table has id, created_at and updated_at');
select is_empty($$ select c.conrelid::regclass, a.attname from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
  and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]) $$,
  'every foreign key is indexed');
select is_empty($$ select table_name, privilege_type from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT' $$,
  'browser roles have no table-wide write access');
select set_eq($$ select table_name || '.' || column_name from information_schema.column_privileges
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE') $$,
  $$ values ('profiles.full_name'), ('profiles.locale'), ('notification_preferences.user_id'), ('notification_preferences.category'), ('notification_preferences.channel'), ('notification_preferences.enabled') $$,
  'only a person''s own name, language and message choices are writable from the browser');
select set_eq($$ select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) $$,
  $$ values ('my_permissions'), ('site_rules'), ('commerce_details'), ('note_broken_link'), ('catalogue_search'), ('course_detail'), ('creator_list'), ('people_with_roles'), ('my_two_step'), ('check_session'), ('touch_session'), ('my_devices'), ('my_video_lessons'), ('current_policies'), ('legal_history'), ('email_log'), ('support_details'), ('learning_state'), ('lesson_article'), ('course_reviews'), ('save_note'), ('set_bookmark'), ('lesson_questions'), ('refund_watched'), ('staff_reviews'), ('set_wish'), ('my_learning'), ('creator_home'), ('creator_questions'), ('creator_students'), ('set_creator_address') $$, 'only the listed functions can be called from the browser');
select is_empty($$ select p.oid::regprocedure from pg_proc p where p.pronamespace in ('public'::regnamespace, 'app'::regnamespace)
  and not exists (select 1 from unnest(p.proconfig) s where s like 'search_path=%') $$, 'every function fixes its search path');

-- Seed people used below
\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
\set creator2 '00000000-0000-4000-8000-000000000012'
\set user1 '00000000-0000-4000-8000-000000000021'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;

-- Visitor
set local role anon;
select results_eq('select slug from courses', $$ values ('sample-poster-design') $$, 'visitor sees only the published course');
select is((select count(*) from course_versions), 1::bigint, 'visitor sees only the published version');
select is((select count(*) from lessons), 2::bigint, 'visitor sees the published syllabus');
select throws_ok('select * from profiles', '42501', null, 'visitor cannot read profiles');
select throws_ok('select * from lesson_assets', '42501', null, 'visitor cannot read files');
select throws_ok('select * from jobs', '42501', null, 'visitor cannot read jobs');
reset role;

-- User
select pg_temp.act_as(:'user1');
select results_eq('select user_id from profiles', format('values (%L::uuid)', :'user1'), 'user sees only their own profile');
select is((select count(*) from user_roles where user_id <> :'user1'), 0::bigint, 'user sees only their own roles');
select is((select count(*) from course_versions), 1::bigint, 'user cannot see drafts by direct query');
select is_empty('select * from lesson_assets', 'user cannot see file locations');
select is_empty('select * from audit_logs', 'user cannot read the audit log');
select is_empty('select * from roles', 'user cannot read the role list');
select is_empty('select my_permissions()', 'user has no staff permissions');
select throws_ok($$ update profiles set state = 'active' $$, '42501', null, 'user cannot change their own state');
select throws_ok($$ insert into user_roles (user_id, role_id, reason) values (gen_random_uuid(), gen_random_uuid(), 'please make me admin') $$, '42501', null, 'user cannot give themselves a role');
select lives_ok($$ update profiles set full_name = 'Changed Name' $$, 'user can update their own name');
reset role;
select is((select count(*) from profiles where full_name = 'Changed Name'), 1::bigint, 'the update touched only their own row');

-- Creators
select pg_temp.act_as(:'creator1');
select is((select count(*) from courses), 2::bigint, 'creator sees own draft and the published course');
select is((select count(*) from courses where creator_id = :'creator2'), 0::bigint, 'creator cannot see another creator''s draft');
select is((select count(*) from lesson_assets), 2::bigint, 'creator sees only their own files');
reset role;

-- Admin and super_admin
select pg_temp.act_as(:'admin');
select is((select count(*) from courses), 3::bigint, 'admin sees every course');
select is_empty('select * from audit_logs', 'admin cannot read the audit log by default');
reset role;
update user_roles set expires_at = now() - interval '1 second' where user_id = :'admin' and role_id = (select id from roles where key = 'admin');
select pg_temp.act_as(:'admin');
select is((select count(*) from courses), 1::bigint, 'an expired role stops working at once');
reset role;
-- A second super_admin, because the last one cannot be suspended (P6)
insert into user_roles (user_id, role_id, reason) select :'user1', id, 'Second super admin for this test' from roles where key = 'super_admin';
update profiles set state = 'suspended' where user_id = :'super';
select pg_temp.act_as(:'super');
select is_empty('select my_permissions()', 'a suspended super_admin has no permissions');
reset role;

-- Rules that hold even for the server key
set local role service_role;
select lives_ok($$ select record_audit(null, 'test.event', 'test', null, null, null, null, null) $$, 'server can write an audit row');
select throws_ok($$ update audit_logs set action = 'changed' $$, '42501', null, 'server cannot edit the audit log');
reset role;
select throws_ok($$ delete from audit_logs $$, '42501', null, 'even the owner cannot delete audit rows');
select throws_ok($$ update course_versions set status = 'published' where status = 'draft' $$, '23514', null, 'a draft cannot skip approval');
select throws_ok($$ insert into courses (creator_id, slug, status) values ('00000000-0000-4000-8000-000000000011', 'skip-ahead', 'published') $$, '23514', null, 'a course cannot start as published');
select throws_ok($$ update courses set published_version_id = '00000000-0000-4000-8000-0000000000e3' where slug = 'sample-poster-design' $$, '23503', null, 'a course cannot publish another course''s version');

select * from finish();
rollback;

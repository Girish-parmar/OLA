begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
\set creator '00000000-0000-4000-8000-000000000011'
\set admin '00000000-0000-4000-8000-000000000002'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set course '00000000-0000-4000-8000-0000000000d1'
create function pg_temp.act_as(p_user text, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true), set_config('role', 'authenticated', true)
$$;
create function pg_temp.buy(p_user uuid) returns uuid language plpgsql as $$
declare v_order uuid;
begin
  insert into policy_acceptances (user_id, policy_id) select p_user, id from policies on conflict do nothing;
  v_order := (create_order(p_user, array['00000000-0000-4000-8000-0000000000d1'::uuid], 99900, '{"name": "Asha Rao", "state": "27"}', null, null) ->> 'orderId')::uuid;
  perform attach_provider_order(v_order, 'order_' || v_order);
  perform record_payment(null, 'order_' || v_order, 'pay_' || v_order, true, 99900, 'INR', null, null);
  return (select i.id from order_items i where i.order_id = v_order);
end $$;
select is((select creator_id from courses where id = :'course'), :'creator'::uuid, 'the sample course belongs to this creator');
-- user2 becomes a second creator, with no course.
insert into user_roles (user_id, role_id, granted_by, reason) select :'user2', id, '00000000-0000-4000-8000-000000000001', 'For this test only' from roles where key = 'creator';
update profiles set full_name = 'Asha Rao' where user_id = :'user1';
select pg_temp.buy(:'user1') as item \gset
select l.id as first from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = :'course' order by s.position, l.position limit 1 \gset
select post_question(:'user1', :'first', null, 'How do I open the file?') ->> 'threadId' as thread \gset

-- Who may ask
select pg_temp.act_as(:'user1');
select throws_like('select creator_home()', 'FORBIDDEN%', 'a learner has no creator home');
select throws_like('select creator_questions()', 'FORBIDDEN%', 'nor questions');
select throws_like('select creator_students()', 'FORBIDDEN%', 'nor students');
select throws_like($$ select set_creator_address('asha') $$, 'FORBIDDEN%', 'nor an address');
reset role;
set local role anon;
select throws_ok('select creator_home()', '42501', null, 'visitors neither');
reset role;

-- Another creator sees nothing, also with the id of the course
select pg_temp.act_as(:'user2');
select is(creator_home() ->> 'learners', '0', 'another creator: no learners');
select is(creator_home() -> 'courses', '[]', 'no courses');
select is(creator_questions() ->> 'total', '0', 'no questions');
select is(creator_students(:'course'), '{"rows": [], "total": 0}', 'no students, also with the id of the course');
reset role;

-- The creator
select pg_temp.act_as(:'creator');
select is(creator_home() ->> 'learners', '1', 'one learner');
select is(creator_home() ->> 'completion', '0', 'who has not finished');
select is(creator_questions() ->> 'total', '1', 'one question waits');
select is(creator_questions() #>> '{rows,0,name}', 'Asha', 'with a first name');
select is(creator_students() ->> 'total', '1', 'one student');
select is((select array_agg(k order by k) from jsonb_object_keys(creator_students() #> '{rows,0}') k), array['course', 'ended', 'id', 'joinedAt', 'lastAt', 'name', 'percent'], 'only these facts');
select is(creator_students() #>> '{rows,0,name}', 'Asha', 'never the full name');
select unalike((creator_students() || creator_questions() || creator_home())::text, '%' || :'user1' || '%', 'the account id is not in any answer');
select is(creator_students('00000000-0000-4000-8000-00000000ffff') ->> 'total', '0', 'an unknown course looks like someone else''s');
select is(creator_students(null, 2) -> 'rows', '[]', 'page 2 is empty');
reset role;

-- Answers
select post_question(:'creator', :'first', :'thread', 'Use the Download button.');
select pg_temp.act_as(:'creator');
select is(creator_questions() ->> 'total', '0', 'an answered question does not wait');
reset role;
select post_question(:'user1', :'first', :'thread', 'Where is that button?');
update qa_posts set created_at = now() + interval '1 minute' where body = 'Where is that button?';
select pg_temp.act_as(:'creator');
select is(creator_questions() ->> 'total', '1', 'a new reply of the learner waits again');
reset role;
update qa_threads set status = 'hidden' where id = :'thread';
select pg_temp.act_as(:'creator');
select is(creator_questions() ->> 'total', '0', 'a hidden question does not wait');
reset role;

-- Completion agrees with the certificates
do $$ declare v record; begin
  for v in select l.id from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = '00000000-0000-4000-8000-0000000000d1' loop
    perform save_progress('00000000-0000-4000-8000-000000000021', v.id, 0, '[]', true);
  end loop;
end $$;
select submit_review(:'user1', :'course', 4, null);
select pg_temp.act_as(:'creator');
select is(creator_home() ->> 'completion', '100', 'finished');
select is(creator_home() ->> 'rating', '4.0', 'the rating');
select is(creator_students() #>> '{rows,0,percent}', '100', 'and for the student');
reset role;
update enrollments set expires_at = now() - interval '1 day' where source_order_item_id = :'item';
select pg_temp.act_as(:'creator');
select is(creator_students() #>> '{rows,0,ended}', 'true', 'ended access still counts');
reset role;
update enrollments set status = 'refunded' where source_order_item_id = :'item';
select pg_temp.act_as(:'creator');
select is(creator_home() ->> 'learners', '0', 'a refunded learner does not');
select is(creator_home() -> 'completion', 'null', 'and nothing is divided by zero');
reset role;

-- The public address
select creator_slug as taken from profiles where creator_slug is not null limit 1 \gset
select pg_temp.act_as(:'user2');
select throws_like($$ select set_creator_address('Asha Rao') $$, 'VALIDATION_FAILED%', 'letters, digits and hyphens');
select throws_like($$ select set_creator_address(null) $$, 'VALIDATION_FAILED%', 'not empty');
select throws_like(format('select set_creator_address(%L)', :'taken'), 'INVALID_STATE: Someone%', 'not one in use');
select lives_ok($$ select set_creator_address('test-teacher') $$, 'a free one');
select throws_like($$ select set_creator_address('other-name') $$, 'INVALID_STATE: The address%', 'only once');
reset role;
select is((select count(*) from audit_logs where action = 'set-creator-address' and actor_id = :'user2'), 1::bigint, 'logged');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('creator_learners', 'need_creator') and has_function_privilege('authenticated', p.oid, 'execute')), 0::bigint, 'the helpers are not for browsers');
select * from finish();
rollback;

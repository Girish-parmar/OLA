begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set course '00000000-0000-4000-8000-0000000000d1'
create function pg_temp.act_as(p_user text, p_aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true), set_config('role', 'authenticated', true)
$$;
create function pg_temp.enrol(p_user uuid) returns void language plpgsql as $$
declare v_order uuid;
begin
  insert into policy_acceptances (user_id, policy_id) select p_user, id from policies on conflict do nothing;
  v_order := (create_order(p_user, array['00000000-0000-4000-8000-0000000000d1'::uuid], 99900, '{"name": "Asha Rao", "state": "27"}', null, null) ->> 'orderId')::uuid;
  perform attach_provider_order(v_order, 'order_' || v_order);
  perform record_payment(null, 'order_' || v_order, 'pay_' || v_order, true, 99900, 'INR', null, null);
end $$;
select l.id as video from lessons l join sections s on s.id = l.section_id where s.version_id = '00000000-0000-4000-8000-0000000000e1' and l.type = 'video' \gset
select l.id as pdf from lessons l join sections s on s.id = l.section_id where s.version_id = '00000000-0000-4000-8000-0000000000e1' and l.type = 'pdf' \gset
set local session_replication_role = replica;
update lessons set required = (id = :'video') where id in (:'video', :'pdf');
set local session_replication_role = origin;
update profiles set full_name = 'Asha Rao' where user_id = :'user1';
select pg_temp.enrol(:'user1'), pg_temp.enrol(:'user2');

-- Issuing
select save_progress(:'user1', :'pdf', 0, '[]', true);
select is((select count(*) from certificates), 0::bigint, 'a lesson that is not required is not enough');
select save_progress(:'user1', :'video', 5, '[]', false);
select is((select count(*) from certificates), 0::bigint, 'nor is opening the required one');
select save_progress(:'user1', :'video', 5, '[]', true);
select is((select count(*) from certificates), 1::bigint, 'every required lesson is');
select public_id as code from certificates \gset
select matches(:'code'::text, '^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$', 'the code has its form');
select is((select count(distinct app.certificate_code()) from generate_series(1, 2000)), 2000::bigint, 'codes are random');
select is((select count(*) from notifications where user_id = :'user1' and event = 'certificate_issued' and path = '/learn/certificates/' || :'code'), 2::bigint, 'the learner is told');
select save_progress(:'user1', :'video', 5, '[]', true), app.issue_certificate(:'user1', :'course');
select is((select count(*) from certificates), 1::bigint, 'and gets only one');

-- The public check
update profiles set full_name = 'Someone Else' where user_id = :'user1';
select is(verify_certificate(:'code') - 'date', jsonb_build_object('name', 'Asha Rao', 'course', (select title from course_versions where id = '00000000-0000-4000-8000-0000000000e1'), 'grade', null, 'status', 'valid'),
  'it shows five things, and the name from the day it was made');
select throws_like($$ select verify_certificate('00000-00000-00000-00000') $$, 'NOT_FOUND%', 'an unknown code');
select is(has_function_privilege('anon', 'verify_certificate(text)', 'execute'), false, 'the check goes through the limited action');

-- Who reads
select pg_temp.act_as(:'user1');
select is((select count(*) from certificates), 1::bigint, 'the learner sees it');
select is(learning_state('sample-poster-design') ->> 'certificate', :'code'::text, 'also on the lesson page');
select throws_ok($$ update certificates set name_snapshot = 'King' $$, '42501', null, 'but cannot change it');
reset role;
select pg_temp.act_as(:'user2');
select is((select count(*) from certificates), 0::bigint, 'others do not');
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok('select * from certificates', '42501', null, 'nor visitors');
reset role;

-- Revoking
select throws_like(format('select revoke_certificate(%L, %L, %L, null, null)', who, :'code', 'Made by mistake'), 'FORBIDDEN%', who || ' may not revoke') from unnest(array[:'user1', :'creator', :'super']) who;
select throws_like(format('select revoke_certificate(%L, %L, %L, null, null)', :'admin', :'code', r), 'VALIDATION_FAILED%', 'a reason is needed') from unnest(array['Short', null]) r;
select lives_ok(format('select revoke_certificate(%L, %L, %L, null, null)', :'admin', :'code', 'Someone else took the course'), 'an admin revokes');
select is(verify_certificate(:'code') ->> 'status', 'revoked', 'the public page shows it');
select is(verify_certificate(:'code') ? 'reason', false, 'without the reason');
select is((select after ->> 'reason' from audit_logs where action = 'revoke-certificate'), 'Someone else took the course', 'it is logged');
select is((select count(*) from notifications where user_id = :'user1' and event = 'certificate_revoked'), 2::bigint, 'and the learner is told');
select throws_like(format('select revoke_certificate(%L, %L, %L, null, null)', :'admin', :'code', 'Once more please'), 'INVALID_STATE%', 'only once');
select app.issue_certificate(:'user1', :'course'), app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user1'), 1::bigint, 'and it is not replaced');

-- Once a day
update profiles set full_name = 'Dev Shah' where user_id = :'user2';
select save_progress(:'user2', :'pdf', 0, '[]', true);
set local session_replication_role = replica;
update lessons set required = false where id = :'video';
set local session_replication_role = origin;
select app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user2'), 0::bigint, 'when nothing is marked as required, every lesson counts');
set local session_replication_role = replica;
update lessons set required = true where id = :'pdf';
set local session_replication_role = origin;
update enrollments set expires_at = now() where user_id = :'user2';
select app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user2'), 0::bigint, 'nothing after access ends');
update enrollments set expires_at = null where user_id = :'user2';
select app.issue_due_certificates();
select is((select name_snapshot from certificates where user_id = :'user2'), 'Dev Shah', 'a learner who became complete gets one');

-- CR-13
select submit_review(:'user1', :'course', 1, 'Rude words in here'), submit_review(:'user2', :'course', 5, null);
select id as review from reviews where user_id = :'user1' \gset
select post_question(:'user1', :'video', null, 'First question') ->> 'threadId' as thread \gset
select post_question(:'creator', :'video', :'thread', 'An answer') ->> 'postId' as post \gset
select throws_like(format('select moderate_post(%L, %L, %L, true, %L, null, null)', who, 'review', :'review', 'Rude words used'), 'FORBIDDEN%', who || ' may not hide') from unnest(array[:'user1', :'creator', :'super']) who;
select throws_like(format('select moderate_post(%L, %L, %L, %L, %L, null, null)', :'admin', k, :'review', h, r), 'VALIDATION_FAILED%', 'refused') from (values ('note', true, 'Rude words used'), ('review', null, 'Rude words used'), ('review', true, 'Short'), ('review', true, null)) x (k, h, r);
select throws_like(format('select moderate_post(%L, %L, %L, true, %L, null, null)', :'admin', 'answer', :'review', 'Rude words used'), 'NOT_FOUND%', 'the kind must fit');
select moderate_post(:'admin', 'review', :'review', true, 'Rude words used', null, null);
select is((select rating_avg from courses where id = :'course'), 5.0, 'a hidden review does not count');
select throws_like(format('select moderate_post(%L, %L, %L, true, %L, null, null)', :'admin', 'review', :'review', 'Rude words used'), 'INVALID_STATE%', 'hidden once');
select submit_review(:'user1', :'course', 2, 'Other words in here');
select is(course_reviews('sample-poster-design') ->> 'total', '1', 'changing it does not bring it back');
select is((select count(*) from audit_logs where action = 'moderate-post'), 1::bigint, 'logged');
select pg_temp.act_as(:'user1');
select is(learning_state('sample-poster-design') -> 'review' ->> 'hidden', 'true', 'the writer sees that');
select throws_like('select staff_reviews(true)', 'FORBIDDEN%', 'but not the staff list');
reset role;
select pg_temp.act_as(:'admin', 'aal1');
select throws_like('select staff_reviews(true)', 'FORBIDDEN%', 'nor staff without the second step');
reset role;
select pg_temp.act_as(:'admin');
select is(staff_reviews(true) -> 'rows' -> 0 ->> 'reason', 'Rude words used', 'staff see why');
select is(staff_reviews(false) ->> 'total', '1', 'and the others');
reset role;
select moderate_post(:'admin', 'answer', :'post', true, 'Wrong and harmful', null, null);
select pg_temp.act_as(:'user2');
select is(lesson_questions(:'video') -> 'rows' -> 0 -> 'posts', '[]', 'a hidden answer is gone');
reset role;
select moderate_post(:'admin', 'question', :'thread', true, 'Private details inside', null, null);
select pg_temp.act_as(:'user2');
select is(lesson_questions(:'video') ->> 'total', '0', 'a hidden question too');
select is(lesson_questions(:'video') ->> 'mayHide', 'false', 'learners cannot hide');
reset role;
select pg_temp.act_as(:'admin');
select is(lesson_questions(:'video') #>> '{rows,0,hidden}', 'true', 'staff still see it, marked');
select is(lesson_questions(:'video') ->> 'mayHide', 'true', 'and may bring it back');
reset role;
select moderate_post(:'admin', 'question', :'thread', false, 'Details were not private', null, null);
select pg_temp.act_as(:'user2');
select is(lesson_questions(:'video') ->> 'total', '1', 'which they did');
select * from finish();
rollback;

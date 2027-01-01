begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
\set admin '00000000-0000-4000-8000-000000000002'
\set creator '00000000-0000-4000-8000-000000000011'
\set creator2 '00000000-0000-4000-8000-000000000012'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set user3 '00000000-0000-4000-8000-000000000023'
\set course '00000000-0000-4000-8000-0000000000d1'
create function pg_temp.act_as(p_user text, p_aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true), set_config('role', 'authenticated', true)
$$;
create function pg_temp.enrol(p_user uuid) returns void language plpgsql as $$
declare v_order uuid;
begin
  insert into policy_acceptances (user_id, policy_id) select p_user, id from policies;
  v_order := (create_order(p_user, array['00000000-0000-4000-8000-0000000000d1'::uuid], 99900, '{"name": "Asha Rao", "state": "27"}', null, null) ->> 'orderId')::uuid;
  perform attach_provider_order(v_order, 'order_' || p_user);
  perform record_payment(null, 'order_' || p_user, 'pay_' || p_user, true, 99900, 'INR', null, null);
end $$;
-- Moves the clock on for one person.
create function pg_temp.wait(p_user uuid, p_time interval) returns void language sql as $$
  update lesson_progress set credit_from = credit_from - p_time where user_id = p_user;
  update enrollments set created_at = created_at - p_time where user_id = p_user;
$$;
create function pg_temp.save(p_user uuid, p_lesson uuid, p_ranges jsonb default '[]', p_position integer default 0, p_done boolean default false) returns jsonb language sql as $$
  select save_progress(p_user, p_lesson, p_position, p_ranges, p_done)
$$;
select l.id as video from lessons l join sections s on s.id = l.section_id where s.version_id = '00000000-0000-4000-8000-0000000000e1' and l.type = 'video' \gset
select l.id as pdf from lessons l join sections s on s.id = l.section_id where s.version_id = '00000000-0000-4000-8000-0000000000e1' and l.type = 'pdf' \gset
select l.id as draft from lessons l join sections s on s.id = l.section_id where s.version_id = '00000000-0000-4000-8000-0000000000e2' and l.type = 'video' \gset
insert into video_assets (lesson_id, provider_id, status, size_bytes, duration_s, created_by) values (:'video', 'db-video', 'ready', 10, 600, :'creator');
select pg_temp.enrol(:'user1'), pg_temp.enrol(:'user2');
update profiles set full_name = 'Asha Rao' where user_id = :'user1';

-- Who saves progress
select throws_like(format('select pg_temp.save(%L, %L)', who, :'video'), 'FORBIDDEN%', who || ' is not enrolled') from unnest(array[:'user3', :'creator', :'admin']) who;
select throws_like(format('select pg_temp.save(null, %L)', :'video'), 'FORBIDDEN%', 'nor a visitor');
select throws_like(format('select pg_temp.save(%L, %L)', :'user1', :'draft'), 'FORBIDDEN%', 'a lesson of another course');
select throws_like(format('select pg_temp.save(%L, gen_random_uuid())', :'user1'), 'FORBIDDEN%', 'no such lesson');

-- Watch time
select is(pg_temp.save(:'user1', :'video', '[]', 5), '{"positionS": 5, "watchedPct": 0, "completed": false, "percent": 0}', 'the position alone is always fine');
select throws_like(format('select pg_temp.save(%L, %L, %L)', :'user1', :'video', '[[0, 600]]'), 'INVALID_STATE%', 'ten minutes cannot be watched in no time');
select pg_temp.wait(:'user1', '20 seconds');
select throws_like(format('select pg_temp.save(%L, %L, %L)', :'user1', :'video', '[[0, 46]]'), 'INVALID_STATE%', '46 seconds in 20');
select is(pg_temp.save(:'user1', :'video', '[[0, 40]]', 40) ->> 'watchedPct', '6', 'twice the speed is fine');
select throws_like(format('select pg_temp.save(%L, %L, %L)', :'user1', :'video', '[[40, 60]]'), 'INVALID_STATE%', 'the same minute is not used twice');
select is(pg_temp.save(:'user1', :'video', '[[0, 40]]', 10) ->> 'watchedPct', '6', 'watching a part again adds nothing');
select pg_temp.wait(:'user1', '5 hours');
select is(pg_temp.save(:'user1', :'video', '[[100, 400]]', 400) ->> 'watchedPct', '56', 'a part skipped is not counted');
select is((select credit_from from lesson_progress where user_id = :'user1'), now() - interval '15 minutes' + make_interval(secs => 300 / 2.25), 'at most 15 minutes of unused time are kept');
select throws_like(format('select pg_temp.save(%L, %L, %L)', :'user1', :'video', r), 'VALIDATION_FAILED%', 'refused: ' || r) from unnest(array['[["a", 5]]', '[[9, 5]]', '{}', '[5]', '[[5]]', '[[null, 9]]', '[[9, null]]', '[[]]']) r;
select throws_like(format('select pg_temp.save(%L, %L, %L, -1)', :'user1', :'video', '[]'), 'VALIDATION_FAILED%', 'no time before the start');
select pg_temp.wait(:'user1', '15 minutes');
select is(pg_temp.save(:'user1', :'video', '[[0, 530]]', 9000), '{"positionS": 600, "watchedPct": 88, "completed": false, "percent": 0}', 'not complete at 88%; the position stops at the end');
select is(pg_temp.save(:'user1', :'video', '[[500, 9000]]', 540), '{"positionS": 540, "watchedPct": 100, "completed": true, "percent": 50}', 'complete; seconds after the end do not count');
select pg_temp.act_as(:'user1');
select is(learning_state('sample-poster-design') -> 'lessons' -> 0 ->> 'positionS', '540', 'it goes on where it stopped');
reset role;
select pg_temp.save(:'user1', :'video', '[]', 591);
select pg_temp.act_as(:'user1');
select is(learning_state('sample-poster-design') -> 'lessons' -> 0 ->> 'positionS', '0', 'and from the start when almost finished');
reset role;
select is(pg_temp.save(:'user1', :'pdf', '[]', 0, true) ->> 'percent', '100', 'marked complete');
select is(pg_temp.save(:'user1', :'pdf') ->> 'completed', 'true', 'and stays so');

-- Marking complete is not watching
select is(pg_temp.save(:'user2', :'video', '[]', 0, true), '{"positionS": 0, "watchedPct": 0, "completed": true, "percent": 50}', 'a video marked complete');
select is((app.course_progress(:'user2', :'course')).watched, 0, 'is not watched');

-- The refund rule
select o.id as order1, i.id as item1 from orders o join order_items i on i.order_id = o.id where o.user_id = :'user1' \gset
select o.id as order2, i.id as item2 from orders o join order_items i on i.order_id = o.id where o.user_id = :'user2' \gset
select throws_like(format($$ select request_refund(%L, %L, %L, 'I chose the wrong course', null, null) $$, :'user1', :'order1', :'item1'), 'INVALID_STATE: Refunds are possible up to 30 percent watched. You have watched 100%', 'no refund after watching');
select pg_temp.wait(:'user2', '10 minutes');
select pg_temp.save(:'user2', :'video', '[[0, 360]]');
select is((app.course_progress(:'user2', :'course')).watched, 30, 'exactly 30%');
savepoint refund;
select lives_ok(format($$ select request_refund(%L, %L, %L, 'I chose the wrong course', null, null) $$, :'user2', :'order2', :'item2'), 'is still inside the rule');
select id as refund from refunds where order_id = :'order2' \gset
select pg_temp.act_as(:'admin');
select results_eq(format('select percent from refund_watched(array[%L]::uuid[])', :'refund'), 'values (30)', 'staff see the percentage');
reset role;
select pg_temp.act_as(:'admin', 'aal1');
select is_empty(format('select percent from refund_watched(array[%L]::uuid[])', :'refund'), 'not without the second step');
reset role;
select pg_temp.act_as(:'user2');
select is_empty(format('select percent from refund_watched(array[%L]::uuid[])', :'refund'), 'and nobody else');
reset role;
rollback to refund;

-- Notes and bookmarks
select pg_temp.act_as(:'user1');
select save_note(:'video', null, 12, '  Use two fonts  ') as note \gset
select results_eq('select at_s, body from notes', $$ values (12, 'Use two fonts') $$, 'a note');
select lives_ok(format('select save_note(%L, %L, null, %L)', :'video', :'note', 'Use one font'), 'can be changed');
select throws_like(format('select save_note(%L, null, null, %L)', :'video', b), 'VALIDATION_FAILED%', 'refused') from unnest(array['  ', repeat('x', 2001)]) b;
select set_bookmark(:'video', 30, true), set_bookmark(:'video', 30, true);
select is((select count(*) from bookmarks), 1::bigint, 'one bookmark for each time');
select throws_ok($$ insert into notes (user_id, lesson_id, body) select user_id, lesson_id, 'x' from lesson_progress $$, '42501', null, 'not written directly');
select throws_ok('update lesson_progress set watched_pct = 100', '42501', null, 'nor is progress');
select throws_ok('select save_progress(null, null, 0, null, true)', '42501', null, 'nor by function');
reset role;
select pg_temp.act_as(:'admin');
select is((select count(*) from notes) + (select count(*) from bookmarks) + (select count(*) from lesson_progress), 0::bigint, 'private, also from staff');
select throws_like(format('select save_note(%L, %L, null, null)', :'video', :'note'), 'NOT_FOUND%', 'nobody removes another''s note');
select throws_like(format('select save_note(%L, null, null, %L)', :'video', 'Hello'), 'FORBIDDEN%', 'notes are for learners');
reset role;

-- Questions
select throws_like(format($$ select post_question(%L, %L, null, 'Which paper size?') $$, who, :'video'), 'FORBIDDEN%', 'asking is for learners') from unnest(array[:'user3', :'creator']) who;
select throws_like(format($$ select post_question(%L, %L, null, 'Hm') $$, :'user1', :'video'), 'VALIDATION_FAILED%', 'too short');
select (post_question(:'user1', :'video', null, 'Which paper size?') ->> 'threadId') as thread \gset
select throws_like(format($$ select post_question(%L, %L, %L, 'A3') $$, who, :'video', :'thread'), 'NOT_FOUND%', who || ' may not answer') from unnest(array[:'user2', :'user3', :'creator2']) who;
select throws_like(format($$ select post_question(%L, %L, %L, 'A3') $$, :'creator', :'draft', :'thread'), 'NOT_FOUND%', 'not under another lesson');
select lives_ok(format($$ select post_question(%L, %L, %L, 'A3 is best') $$, :'creator', :'video', :'thread'), 'the creator answers');
select lives_ok(format($$ select post_question(%L, %L, %L, 'Thank you') $$, :'user1', :'video', :'thread'), 'the asker adds to it');
select app.run_notice_jobs();
select is((select count(*) from jobs where kind = 'notify_question' and status <> 'done'), 0::bigint, 'all messages are written');
select results_eq(format($$ select event, path from notifications where user_id = %L and channel = 'in_app' and event like 'question%%' $$, :'user1'),
  format($$ values ('question_answered', '/learn/sample-poster-design/%s') $$, :'video'), 'the asker is told, with a link to the lesson');
select is((select count(*) from notifications where user_id = :'creator' and channel = 'in_app' and event = 'question_asked'), 2::bigint, 'and the creator');
select pg_temp.act_as(:'user2');
select results_eq(format($$ select q ->> 'name', q ->> 'mayReply', jsonb_array_length(q -> 'posts') from jsonb_array_elements(lesson_questions(%L) -> 'rows') q $$, :'video'), $$ values ('Asha', 'false', 2) $$, 'other learners read it with the first name');
select is((select count(*) from qa_threads), 0::bigint, 'but not the table behind it');
reset role;
select pg_temp.act_as(:'user3');
select throws_like(format('select lesson_questions(%L)', :'video'), 'FORBIDDEN%', 'people without the course do not');
reset role;
select pg_temp.act_as(:'admin', 'aal1');
select throws_like(format('select lesson_questions(%L)', :'video'), 'FORBIDDEN%', 'nor staff without the second step');
reset role;
select pg_temp.act_as(:'creator');
select is(lesson_questions(:'video') -> 'rows' -> 0 ->> 'mayReply', 'true', 'the creator may answer');
select is(learning_state('sample-poster-design') - array['lessons', 'files', 'courseId'], '{"teaches": true, "enrolled": false, "percent": 0, "lastLessonId": null, "certificate": null, "review": null}', 'and is not a learner');
reset role;

-- Reviews
select throws_like(format($$ select submit_review(%L, %L, 5, null) $$, :'user3', :'course'), 'FORBIDDEN%', 'only learners review');
savepoint little;
update lesson_progress set completed_at = null where user_id = :'user2';
select throws_like(format($$ select submit_review(%L, %L, 5, null) $$, :'user2', :'course'), 'FORBIDDEN: You can review a course after%', 'after 30% of the course');
rollback to little;
select throws_like(format('select submit_review(%L, %L, %s)', :'user1', :'course', r), 'VALIDATION_FAILED%', 'refused: ' || r) from unnest(array['0, null', '6, null', 'null, null', $$5, 'Short'$$]) r;
select submit_review(:'user1', :'course', 2, null), submit_review(:'user2', :'course', 5, 'Clear and short lessons');
select submit_review(:'user1', :'course', 4, 'Better the second time');
select is((select rating_avg from courses where id = :'course'), 4.5, 'one each, and the average follows');
update reviews set status = 'hidden' where user_id = :'user2';
select is((select rating_avg from courses where id = :'course'), 4.0, 'a hidden one does not count');
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is(course_reviews('sample-poster-design') ->> 'total', '1', 'visitors read reviews');
select is(course_reviews('sample-poster-design') -> 'rows' -> 0 ->> 'name', 'Asha', 'with a first name only');
select is(learning_state('sample-poster-design') - array['lessons', 'files', 'courseId'], '{"teaches": false, "enrolled": false, "percent": 0, "lastLessonId": null, "certificate": null, "review": null}', 'the player works for visitors');
select is(learning_state('sample-colour-basics'), null, 'not for drafts');
select throws_ok('select * from reviews', '42501', null, 'but not the table');
reset role;

-- Files and articles
update lesson_assets set scan_status = 'clean' where lesson_id = :'pdf';
update lessons set type = 'article' where id = :'pdf';
insert into lesson_contents (lesson_id, body) values (:'pdf', 'Read this');
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is(learning_state('sample-poster-design') -> 'files', '[]', 'no files for visitors');
select is(lesson_article(:'pdf'), null, 'and no article');
reset role;
select pg_temp.act_as(:'user1');
select is(jsonb_array_length(learning_state('sample-poster-design') -> 'files'), 1, 'learners see files');
select is(lesson_article(:'pdf'), 'Read this', 'and articles');
reset role;
update lessons set type = 'pdf' where id = :'pdf';

-- A new version keeps what learners did
select save_course_draft(:'creator', :'course', jsonb_build_object('title', 'Sample: Poster design', 'outcomes', '[]'::jsonb, 'prerequisites', '[]'::jsonb, 'level', 'beginner', 'language', 'en', 'pricePaise', 99900,
  'categoryId', (select category_id from courses where id = :'course'),
  'sections', jsonb_build_array(jsonb_build_object('title', 'Start', 'lessons', jsonb_build_array(
    jsonb_build_object('id', :'video', 'title', 'Welcome again', 'type', 'video', 'isPreview', false, 'required', true),
    jsonb_build_object('title', 'New one', 'type', 'video', 'isPreview', false, 'required', true)))))::jsonb, null, null) ->> 'versionId' as version2 \gset
set local session_replication_role = replica;
update course_versions set status = 'unpublished' where course_id = :'course' and status = 'published';
update course_versions set status = 'published' where id = :'version2';
update courses set published_version_id = :'version2' where id = :'course';
set local session_replication_role = origin;
select l.id as video2 from lessons l join sections s on s.id = l.section_id where s.version_id = :'version2' and l.title = 'Welcome again' \gset
select isnt(:'video2'::text, :'video'::text, 'the lesson has a new ID');
select pg_temp.act_as(:'user1');
select is(learning_state('sample-poster-design') ->> 'percent', '50', 'one of two lessons is complete');
select is(learning_state('sample-poster-design') ->> 'lastLessonId', :'video2'::text, 'the last lesson is found');
select is(lesson_questions(:'video2') ->> 'total', '1', 'the question too');
select lives_ok(format('select save_note(%L, null, 1, %L)', :'video2', 'After the change'), 'notes go on');
select is((select count(distinct lesson_id) from notes), 1::bigint, 'next to the old ones');
reset role;
select is(pg_temp.save(:'user1', :'video2', '[]', 77) ->> 'watchedPct', '100', 'progress goes on');

-- The end of access
update enrollments set expires_at = now() where user_id = :'user1';
select throws_like(format('select pg_temp.save(%L, %L)', :'user1', :'video2'), 'FORBIDDEN%', 'nothing is saved after access ends');
select throws_like(format($$ select submit_review(%L, %L, 1, null) $$, :'user1', :'course'), 'FORBIDDEN%', 'no review either');
select pg_temp.act_as(:'user1');
select lives_ok(format('select save_note(%L, %L, null, null)', :'video2', :'note'), 'own notes can still be removed');
select * from finish();
rollback;

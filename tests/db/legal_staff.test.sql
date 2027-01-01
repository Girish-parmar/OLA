begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(17);

\set admin '00000000-0000-4000-8000-000000000002'
\set super '00000000-0000-4000-8000-000000000001'
\set user1 '00000000-0000-4000-8000-000000000021'
\set published '00000000-0000-4000-8000-0000000000e1'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;
create function pg_temp.incident(p_found timestamptz, p_reported boolean) returns jsonb language sql as $$
  select public.save_incident('00000000-0000-4000-8000-000000000002', null, 'Test incident', 'high', 'open', p_found, 'Something went wrong here.',
    jsonb_build_object('cert_in', p_reported), 'First note', null, null) $$;

-- The functions check the right themselves, not only the action in front of them
select throws_like(format('select decide_report(%L, %L, %L, %L, null, null)', :'user1', gen_random_uuid(), 'removed', 'Ten characters'), 'FORBIDDEN%', 'a learner cannot decide a report');
select throws_like(format('select save_incident(%L, null, %L, %L, %L, now(), %L, %L, null, null, null)', :'super', 'Test', 'low', 'open', 'Ten characters', '{}'), 'FORBIDDEN%', 'super_admin sees incidents but does not edit them');
select throws_like(format('select unpublish_course(%L, %L, %L, null, null)', :'user1', :'published', 'Ten characters'), 'FORBIDDEN%', 'a learner cannot take a course down');

-- An appeal restarts the clock
select report_content('copyright', 'https://example.test/x', 'Twenty characters or more of text.', 'Made Up', 'made@example.test', null) ->> 'reference' as reference \gset
select id as report from takedown_reports where reference = :'reference' \gset
update takedown_reports set clock_due_at = now() - interval '1 hour' where id = :'report';
select is(app.flag_overdue_legal(), 1, 'the late report is flagged');
select decide_report(:'admin', :'report', 'removed', 'It was copied.', null, null);
select throws_like(format('select decide_report(%L, %L, %L, %L, null, null)', :'admin', :'report', 'rejected', 'Ten characters'), 'INVALID_STATE%', 'a decided report needs an appeal first');
select decide_report(:'admin', :'report', 'appealed', 'They sent proof.', null, null);
select ok((select clock_due_at > now() + interval '35 hours' and overdue_alerted_at is null from takedown_reports where id = :'report'), 'an appeal gets a full new clock and can be flagged again');

select pg_temp.act_as(:'admin');
select bag_eq(format('select status, reason from legal_history(%L, %L)', 'takedown_reports', :'report'),
  $$ values ('removed', 'It was copied.'), ('appealed', 'They sent proof.') $$, 'an admin sees the steps taken');
reset role;
select pg_temp.act_as(:'user1');
select is_empty(format('select * from legal_history(%L, %L)', 'takedown_reports', :'report'), 'a learner sees no steps');
select is((select count(*) from incidents)::int, 0, 'a learner sees no incidents');
reset role;

-- Incident clock
select pg_temp.incident(now() - interval '7 hours', false);
select pg_temp.incident(now() - interval '7 hours', true);
select pg_temp.incident(now() - interval '5 hours', false);
select is(app.flag_overdue_legal(), 1, 'only an unreported incident past 6 hours is flagged');
select throws_like($$ select pg_temp.incident(now() + interval '1 hour', false) $$, 'VALIDATION_FAILED%', 'an incident cannot be found in the future');

-- Taking a course down and putting it back
select unpublish_course(:'admin', :'published', 'Reported and confirmed.', null, null);
select is(course_detail('sample-poster-design'), null, 'a course that is taken down is not public');
select throws_like(format('select unpublish_course(%L, %L, %L, null, null)', :'admin', :'published', 'Ten characters'), 'INVALID_STATE%', 'it cannot be taken down twice');
select is((select count(*) from lessons l join sections s on s.id = l.section_id where s.version_id = :'published' and can_access(null, l.id))::int, 0, 'its previews stop at once');
select publish_course(:'admin', :'published', null, null);
select is(course_detail('sample-poster-design') ->> 'slug', 'sample-poster-design', 'it can be put back');
select is((select status::text from course_versions where id = :'published'), 'published', 'and the same version is published');

-- Files
select throws_like(format('select file_to_open(%L, (select id from lesson_assets limit 1), null)', :'admin'), 'INVALID_STATE%', 'a file that is not checked clean never opens');
select * from finish();
rollback;

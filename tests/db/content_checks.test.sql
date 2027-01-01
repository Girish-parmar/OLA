begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
\set creator2 '00000000-0000-4000-8000-000000000012'
\set published '00000000-0000-4000-8000-0000000000e1'
\set waiting '00000000-0000-4000-8000-0000000000e3'
\set all_ticked '{"quality":true,"copyright":true,"pricing":true}'
\set signed '{"topic":true,"ai_label":true,"claims":true,"recognition":true,"testimonials":true}'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;

select throws_ok(format('insert into content_checks (version_id, rule, result) values (%L, %L, %L)', :'waiting', 'market_data', 'passed'), '23514', null, 'a passed check must name its reviewer');
select throws_like(format('select decide_course(%L, %L, %L, %L, %L, %L, null, null)', :'admin', :'waiting', 'approved', :'all_ticked', '{"topic":true}', '[]'), 'VALIDATION_FAILED%', 'one signature is not enough');
select decide_course(:'admin', :'waiting', 'approved', :'all_ticked', :'signed', '[]', null, null);
select is((select count(*)::int from content_checks where version_id = :'waiting' and result = 'passed' and reviewer_id = :'admin'), 5, 'every check names the reviewer');

-- However publishing is tried, a check that is not passed stops it
update content_checks set result = 'failed' where version_id = :'waiting' and rule = 'claims';
select throws_like(format('select publish_course(%L, %L, null, null)', :'admin', :'waiting'), 'INVALID_STATE: A reviewer must sign%', 'one failed check stops publishing');
select throws_like(format('update course_versions set status = %L where id = %L', 'published', :'waiting'), 'INVALID_STATE: A reviewer must sign%', 'also when the row is changed directly');
update content_checks set result = 'passed' where version_id = :'waiting';
select lives_ok(format('select publish_course(%L, %L, null, null)', :'admin', :'waiting'), 'it can be published once all are passed');
select unpublish_course(:'admin', :'published', 'Reported and confirmed.', null, null);
delete from content_checks where version_id = :'published';
select throws_like(format('select publish_course(%L, %L, null, null)', :'admin', :'published'), 'INVALID_STATE: A reviewer must sign%', 'a version without any checks cannot be put back');

-- Who may read and write them
select pg_temp.act_as(:'creator2');
select is((select count(*)::int from content_checks where version_id = :'waiting'), 5, 'the creator sees the checks of their own course');
select throws_ok(format('update content_checks set result = %L where version_id = %L', 'passed', :'waiting'), '42501', null, 'but cannot change them');
reset role;
select pg_temp.act_as(:'creator1');
select is((select count(*)::int from content_checks where version_id = :'waiting'), 0, 'another creator sees none');
reset role;
set local role anon;
select throws_ok('select 1 from content_checks', '42501', null, 'nor does a visitor');
reset role;
select * from finish();
rollback;

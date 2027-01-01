begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(18);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;
update notifications set status = 'skipped' where status = 'queued';
delete from vault.secrets where name in ('email_sender_url', 'email_sender_secret');

-- The call that starts sending
select app.notify('call-0001', 'role_assigned', '{"role": "Creator"}', :'user1');
select is(app.call_email_sender(), false, 'nothing is called until the address and secret are saved');
select vault.create_secret('http://127.0.0.1:9/send-emails', 'email_sender_url');
select vault.create_secret(repeat('s', 32), 'email_sender_secret');
select is(app.call_email_sender(), true, 'a waiting email starts a call');
select is((select row(url, headers ->> 'x-sender-signature' = encode(hmac('send-emails:' || (headers ->> 'x-sender-timestamp'), repeat('s', 32), 'sha256'), 'hex'), convert_from(body, 'utf8'), headers::text like '%' || repeat('s', 32) || '%')::text
  from net.http_request_queue where url like 'http://127.0.0.1:9/%'), '(http://127.0.0.1:9/send-emails,t,{},f)', 'it is signed, and carries no message and no secret');
select claim_emails(50);
select is(app.call_email_sender(), false, 'no call when nothing waits');
select app.notify('old-00001', 'role_assigned', '{"role": "Creator"}', :'user1');
update notifications set created_at = now() - interval '4 days' where dedupe_key like 'old-00001:%';
select is((select count(*)::int from claim_emails(50)), 0, 'an email older than 3 days is not sent any more');

-- Reading
select app.notify('read-0002', 'role_assigned', '{"role": "Creator"}', :'user2');
select is(mark_read(:'user1', (select id from notifications where dedupe_key = 'read-0002:' || :'user2' || ':in_app')), 0, 'nobody marks another person''s message');
select is(mark_read(:'user2', (select id from notifications where dedupe_key = 'read-0002:' || :'user2' || ':in_app')), 1, 'people mark their own');
select is(mark_read(:'user1', null), 2, 'or all of them at once');

-- Templates
select id as template, updated_at as seen from templates where event = 'course_approved' and channel = 'email' \gset
select throws_like(format('select save_template(%L, %L, %L, %L, %L, null, null)', :'super', :'template', 'Title', 'Text', :'seen'), 'FORBIDDEN%', 'super_admin reads templates but does not edit them');
select throws_ok(format('select save_template(%L, %L, %L, %L, %L, null, null)', :'admin', :'template', 'Title', 'For {role}', :'seen'), 'P0001', 'VALIDATION_FAILED: {role} is not available in this message.', 'a wrong variable is named in plain words');
select save_template(:'admin', :'template', 'New title', 'About {course}', :'seen', null, null);
select is((select title from templates where id = :'template'), 'New title', 'an admin changes the words');
select is((select before ->> 'title' from audit_logs where action = 'save-template' and entity_id = :'template'), 'Your course was approved', 'and the old words stay in the log');
select throws_like(format('select save_template(%L, %L, %L, %L, %L, null, null)', :'admin', :'template', 'Title', 'Text', timestamptz :'seen' - interval '1 second'), 'INVALID_STATE%', 'an outdated copy is refused');
select send_test(:'admin', :'template', null, '00000000-0000-4000-8000-0000000000aa');
select results_eq($$ select user_id, title, body from notifications where event = 'template_test' $$, format('values (%L::uuid, %L, %L)', :'admin', 'Test: New title', 'About [course]'), 'a test goes only to the person who asked');

-- The log
select pg_temp.act_as(:'admin');
select is((select receiver from email_log() where title = 'Test: New title'), 'a***@example.test', 'addresses in the log are masked');
select is((select count(*)::int from email_log('failed') where status <> 'failed'), 0, 'the log can show one state');
reset role;
select pg_temp.act_as(:'user1');
select is((select count(*)::int from email_log()), 0, 'a learner cannot read the log');
select is((select count(*)::int from templates), 0, 'nor the templates');
reset role;
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(42);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set published '00000000-0000-4000-8000-0000000000e1'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;
create function pg_temp.status(p_key text) returns text language sql as $$ select status::text from public.notifications where dedupe_key like p_key || ':%' and channel = 'email' $$;
-- Only what this test makes counts, whatever other tests left behind.
update jobs set status = 'running' where status = 'queued';
update notifications set status = 'skipped' where status = 'queued';
-- Tomorrow in India, so the test does not depend on the day it runs.
select ((now() at time zone 'Asia/Kolkata')::date + 1 + time '12:00') at time zone 'Asia/Kolkata' as noon,
  ((now() at time zone 'Asia/Kolkata')::date + 1 + time '23:00') at time zone 'Asia/Kolkata' as night \gset

-- Templates
select throws_like($$ insert into templates (event, channel, category, title, body, variables) values ('test_bad', 'email', 'courses', 'Hello', 'Dear {name}', '{course}') $$, '%{name} is not available%', 'a template cannot use an unknown variable');
select is(app.fill_text('Hi {a}, {b}', '{"a": "{b}", "b": "two"}'), 'Hi {b}, two', 'a value is never filled in again');
select is(app.fill_text('{a}', jsonb_build_object('a', E'one\r\nBcc: two')), 'one Bcc: two', 'a value stays on one line');
select throws_like($$ select app.fill_text('Hi {a}', '{"a": " "}') $$, '%{a} is missing%', 'an empty value stops the message');

-- Never twice
select is(app.notify('event-0001', 'course_approved', '{"course": "Colour"}', :'creator1'), 2, 'one event gives one message on each channel');
select is(app.notify('event-0001', 'course_approved', '{"course": "Colour"}', :'creator1'), 0, 'the same event again gives none');
insert into jobs (kind, payload) select 'notify_course_unpublished', jsonb_build_object('versionId', :'published', 'userId', :'creator1', 'eventKey', 'provider-event-7') from generate_series(1, 2);
select is(app.run_notice_jobs(), 2, 'both jobs for one event finish');
select is((select count(*)::int from notifications where event = 'course_unpublished'), 2, 'but the person is told once on each channel');

-- Preferences
insert into notification_preferences (user_id, category, channel, enabled) values (:'creator1', 'courses', 'email', false);
select is(app.notify('event-0002', 'course_approved', '{"course": "Colour"}', :'creator1'), 1, 'a channel that is off gets nothing, the other still does');
select is((select count(*)::int from app.claim_emails(50, :'noon')), 0, 'turning a channel off also stops what is waiting');
select is(pg_temp.status('event-0001'), 'skipped', 'and it is recorded as skipped');
select is(app.notify('event-0003', 'role_assigned', '{"role": "Creator"}', :'creator1'), 2, 'security messages always send');
select throws_ok($$ insert into notification_preferences (user_id, category, channel, enabled) values ('00000000-0000-4000-8000-000000000011', 'security', 'email', false) $$, '23514', null, 'and cannot be turned off');

-- Marketing
insert into templates (event, channel, category, title, body) values ('test_offer', 'email', 'marketing', 'An offer', 'For a test'), ('test_offer', 'in_app', 'marketing', 'An offer', 'For a test');
select is(app.notify('offer-0001', 'test_offer', '{}', :'user1'), 0, 'no marketing without consent');
select set_consent(:'user1', 'marketing_email', true, null);
select is(app.notify('offer-0002', 'test_offer', '{}', :'user1'), 1, 'consent for email allows email only');
select set_consent(:'user1', 'marketing_email', false, null);
select is((select count(*)::int from app.claim_emails(50, :'noon') where title = 'An offer'), 0, 'withdrawing stops marketing that is already waiting');
select is(app.notify('offer-0003', 'test_offer', '{}', :'user1'), 0, 'and any more of it');
select set_consent(:'user2', 'marketing_email', true, null);
update profiles set dob = current_date - interval '17 years' where user_id = :'user2';
select is(app.notify('offer-0004', 'test_offer', '{}', :'user2'), 0, 'nobody under 18 gets marketing');
update profiles set dob = null where user_id = :'user2';
select is(app.notify('offer-0005', 'test_offer', '{}', :'user2'), 0, 'nor anyone whose age is not known');

-- Account state
update profiles set state = 'suspended' where user_id = :'user2';
select is(app.notify('event-0004', 'course_approved', '{"course": "Colour"}', :'user2'), 0, 'a suspended person gets no course messages');
select is(app.notify('event-0005', 'role_revoked', '{"role": "Creator"}', :'user2'), 2, 'but does get security messages');
update profiles set state = 'banned' where user_id = :'user2';
select is(app.notify('event-0006', 'role_revoked', '{"role": "Creator"}', :'user2'), 0, 'a banned person gets none');

-- Quiet hours
select results_eq($$ select app.is_quiet_time(t::timestamptz) from unnest(array['2027-01-05 20:59+05:30', '2027-01-05 21:00+05:30', '2027-01-06 07:59+05:30', '2027-01-06 08:00+05:30']) t $$, $$ values (false), (true), (true), (false) $$, 'quiet from 21:00 to 08:00 in India');
update notifications set status = 'sent' where status = 'sending'; -- the clock jumps, which would look like a stopped sender
update notifications set status = 'skipped' where status = 'queued';
select app.notify('quiet-0001', 'data_request_decided', '{"status": "done"}', :'user1');
select app.notify('quiet-0002', 'role_assigned', '{"role": "Creator"}', :'user1');
select results_eq(format('select title from app.claim_emails(50, %L)', :'night'), $$ values ('You were given the role Creator') $$, 'at night only urgent email goes');
update notifications set status = 'sent' where status = 'sending'; -- the clock jumps, which would look like a stopped sender
select results_eq(format('select title, address from app.claim_emails(50, %L::timestamptz + interval ''1 day'')', :'noon'), $$ values ('An update on your data request', 'user1@example.test') $$, 'the rest follows by day');

-- Retries
update notifications set status = 'sent' where status = 'sending'; -- the clock jumps, which would look like a stopped sender
select app.notify('retry-0001', 'role_assigned', '{"role": "Creator"}', :'user1');
create temp table mail as select id from app.claim_emails(50, now());
select finish_email((select id from mail), 'retry', null, '503 service_unavailable');
select ok((select status = 'queued' and send_at = now() + interval '5 minutes' from notifications where id = (select id from mail)), 'the first retry waits 5 minutes');
update notifications set attempts = 5, send_at = now() where id = (select id from mail);
select is((select count(*)::int from app.claim_emails(50, now()) where id = (select id from mail)), 1, 'the sixth and last try');
select finish_email((select id from mail), 'retry', null, 'no_answer');
select is(pg_temp.status('retry-0001'), 'failed', 'then it has failed');
select app.notify('late-0001', 'role_assigned', '{"role": "Creator"}', :'user1');
update notifications set first_tried_at = now() - interval '24 hours' where dedupe_key like 'late-0001:%';
select is((select count(*)::int from app.claim_emails(50, now())), 0, 'no try after the provider may have forgotten the first');
select is(pg_temp.status('late-0001'), 'failed', 'it is recorded as failed');

select app.notify('stuck-0001', 'role_assigned', '{"role": "Creator"}', :'user1');
select app.claim_emails(50, now());
select is((select count(*)::int from app.claim_emails(50, now() + interval '11 minutes')), 1, 'a sender that stopped halfway is picked up after 10 minutes');

-- Jobs
insert into jobs (kind, payload) values ('notify_something_new', '{}'), ('notify_role_changed', jsonb_build_object('roleId', (select id from roles where key = 'creator'), 'change', 'rights'));
select is(app.run_notice_jobs(), 1, 'a job that fails does not stop the next one');
select results_eq($$ select status::text, attempts, run_at > now() from jobs where kind = 'notify_something_new' $$, $$ values ('queued', 1, true) $$, 'it waits and is tried again');
select is((select count(distinct user_id)::int from notifications where event = 'role_rights_changed'), (select count(*)::int from user_roles ur join roles r on r.id = ur.role_id where r.key = 'creator'), 'everyone with the role hears that its rights changed');
update jobs set attempts = 4, run_at = now() where kind = 'notify_something_new';
select app.run_notice_jobs();
select is((select status::text from jobs where kind = 'notify_something_new'), 'failed', 'after five tries the job has failed');

-- A report reaches the staff who may see it, and the answer reaches the reporter
select report_content('copyright', 'https://example.test/x', 'A private sentence about me here.', 'Made Up', 'made@example.test', null);
select app.run_notice_jobs();
select bag_eq($$ select distinct user_id from notifications where event = 'content_report' $$, $$ select * from app.people_with('moderation.view') $$, 'a report alerts everyone who may see reports');
select is_empty($$ select id from notifications where body like '%private sentence%' or body like '%Made Up%' or body like '%made@example.test%' $$, 'without the details or the reporter');
select decide_report(:'admin', (select id from takedown_reports order by created_at desc, reference desc limit 1), 'removed', 'It was copied.', null, null);
select app.run_notice_jobs();
select results_eq($$ select address, channel::text, body like '%The content was removed.' from notifications where event = 'report_decided' $$, $$ values ('made@example.test', 'email', true) $$, 'the reporter is answered by email only');

-- What the browser can reach
select app.notify('read-0001', 'role_assigned', '{"role": "Creator"}', :'user1');
select pg_temp.act_as(:'user1');
select is((select count(*)::int from notifications where user_id <> :'user1' or channel = 'email'), 0, 'people see only their own messages, and no email records');
select throws_ok($$ insert into notification_preferences (user_id, category, channel, enabled) values ('00000000-0000-4000-8000-000000000011', 'courses', 'email', true) $$, '42501', null, 'nobody sets another person''s choices');
select throws_ok($$ update notifications set read_at = now() $$, '42501', null, 'messages cannot be changed from the browser');
select is((select count(*)::int from templates), 0, 'a learner cannot read templates');
reset role;
select * from finish();
rollback;

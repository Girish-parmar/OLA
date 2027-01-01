begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(51);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;
create function pg_temp.say(p_user text, p_ticket uuid, p_body text, p_internal boolean default false, p_files uuid[] default '{}') returns jsonb
language sql as $$ select public.reply_ticket(p_user::uuid, p_ticket, p_body, p_files, p_internal, null, gen_random_uuid()) $$;
create function pg_temp.move(p_user text, p_ticket uuid, p_state text) returns jsonb
language sql as $$ select public.set_ticket_state(p_user::uuid, p_ticket, p_state::public.ticket_status, null, gen_random_uuid()) $$;
create function pg_temp.sent(p_event text) returns bigint language sql as $$ select count(*) from public.notifications where event = p_event $$;
-- Only what this test makes counts, whatever other tests left behind.
update jobs set status = 'running' where status = 'queued';
delete from notifications where event like 'ticket%';
update tickets set ack_alerted_at = now(), resolve_alerted_at = now();

-- Making a ticket
select throws_like(format('select create_ticket(%L, %L, %L, %L, null, null)', :'user1', 'payment', 'Too short', '{}'), 'VALIDATION_FAILED%', 'a first message of under 20 characters is refused');
select throws_like($$ select create_ticket(null, 'payment', 'I paid but the course is closed.', '{}', null, null) $$, 'VALIDATION_FAILED%', 'a visitor must give a name and an email address');
select (create_ticket(:'user1', 'payment', 'I paid but the course is closed.', '{}', 'Ignored Name', 'ignored@example.test') ->> 'id')::uuid as mine \gset
select (create_ticket(:'user2', 'privacy', 'Please remove my old phone number.', '{}', null, null) ->> 'id')::uuid as other \gset
select (create_ticket(null, 'other', 'Do you teach in Hindi as well?', '{}', 'Made Up', 'made@example.test') ->> 'id')::uuid as visitors \gset
select ok((select number ~ '^OLA-T-\d{6}$' and contact_name is null and contact_email is null from tickets where id = :'mine'), 'it gets a number, and no second name for a signed-in person');
select is((select priority::text from tickets where id = :'other'), 'high', 'privacy is urgent');
select is((select priority::text from tickets where id = :'mine'), 'normal', 'payment is not');
select ok((select bool_and(ack_due_at - created_at = interval '24 hours' and resolve_due_at - created_at = interval '7 days') from tickets where id in (:'mine', :'other', :'visitors')),
  'both clocks are real time, whatever day of the week it is');
select throws_ok($$ insert into tickets (category, ack_due_at, resolve_due_at) values ('other', now(), now()) $$, '23514', null, 'a ticket always has someone to answer');

-- Who sees what
select pg_temp.say(:'admin', :'mine', 'Checked with the bank. Looks genuine.', true);
select pg_temp.act_as(:'user1');
select results_eq('select id from tickets', format('values (%L::uuid)', :'mine'), 'a person sees only their own ticket');
select results_eq('select body from ticket_messages', $$ values ('I paid but the course is closed.') $$, 'and never an internal note');
select is(pg_catalog.has_column_privilege('public.ticket_files', 'storage_key', 'select'), false, 'nor where a file is kept');
select throws_ok(format('insert into ticket_messages (ticket_id, body) values (%L, %L)', :'mine', 'Written around the rules'), '42501', null, 'nobody writes from the browser');
select throws_ok('update tickets set status = ''closed''', '42501', null, 'or changes a ticket');
reset role;
select pg_temp.act_as(:'super');
select is((select count(*) from ticket_messages where ticket_id = :'mine')::int, 2, 'staff with ticket.view see all of it');
reset role;
set local role anon;
select throws_ok('select * from tickets', '42501', null, 'a visitor sees no tickets');
select is(support_details() -> 'officer', 'null'::jsonb, 'nobody is shown as grievance officer until one is named');
reset role;
update settings set value = '{"name": "Made Up Officer", "email": "officer@example.test"}' where key = 'support.grievance_officer';
select is(support_details() -> 'officer' ->> 'name', 'Made Up Officer', 'then the name is shown');

-- Replying
select throws_like(format('select pg_temp.say(%L, %L, %L)', :'user2', :'mine', 'Let me in'), 'NOT_FOUND%', 'someone else''s ticket does not exist for you');
select throws_like(format('select pg_temp.say(%L, %L, %L, true)', :'user1', :'mine', 'A note'), 'FORBIDDEN%', 'a person cannot write a staff note');
select throws_like(format('select pg_temp.say(%L, %L, %L)', :'super', :'mine', 'Only looking'), 'NOT_FOUND%', 'ticket.view alone does not answer');
select throws_ok($$ update ticket_messages set body = 'Changed afterwards' $$, '42501', null, 'a message cannot be changed');
select throws_ok($$ delete from ticket_messages $$, '42501', null, 'or removed');
select is((select status::text from tickets where id = :'mine'), 'new', 'a note does not count as an answer');

-- Steps
select throws_like(format('select pg_temp.move(%L, %L, %L)', :'super', :'mine', 'acknowledged'), 'FORBIDDEN%', 'moving a ticket needs ticket.edit');
select throws_like(format('select pg_temp.move(%L, %L, %L)', :'admin', :'mine', 'resolved'), 'INVALID_STATE%', 'steps cannot be skipped');
select throws_ok(format('update tickets set status = ''closed'' where id = %L', :'mine'), '23514', null, 'not even directly in the database');
select pg_temp.move(:'admin', :'mine', s) from unnest(array['acknowledged', 'assigned', 'in_progress']) s;
select is((select assignee_id from tickets where id = :'mine'), :'admin'::uuid, 'whoever takes it is recorded');
select throws_like(format('select pg_temp.move(%L, %L, %L)', :'admin', :'mine', 'resolved'), 'INVALID_STATE%Answer%', 'it cannot be resolved without an answer');
select pg_temp.say(:'admin', :'mine', 'Which UPI app did you use?');
select pg_temp.move(:'admin', :'mine', 'waiting_user');
select is(pg_temp.say(:'user1', :'mine', 'The one from my bank.') ->> 'status', 'in_progress', 'an answer from the person puts it back in progress');
select pg_temp.move(:'admin', :'mine', 'resolved');
select throws_like(format('select pg_temp.say(%L, %L, %L)', :'admin', :'mine', 'One more thing'), 'INVALID_STATE%', 'staff cannot answer a resolved ticket');
select throws_like(format('select pg_temp.move(%L, %L, %L)', :'admin', :'mine', 'in_progress'), 'INVALID_STATE%', 'or open it again');
update tickets set resolved_at = now() - interval '6 days 23 hours', resolve_due_at = now() - interval '1 day', resolve_alerted_at = now() where id = :'mine';
select pg_temp.move(:'admin', :'mine', 'closed');
select is(pg_temp.say(:'user1', :'mine', 'It is closed again.') ->> 'status', 'in_progress', 'the person can, within 7 days, also when closed');
select ok((select resolve_due_at = now() + interval '7 days' and resolve_alerted_at is null and resolved_at is null from tickets where id = :'mine'), 'with a full new clock');
select pg_temp.move(:'admin', :'mine', 'resolved');
update tickets set resolved_at = now() - interval '7 days 1 second' where id = :'mine';
select throws_like(format('select pg_temp.say(%L, %L, %L)', :'user1', :'mine', 'Too late'), 'INVALID_STATE%', 'but not after 7 days');
select is((select count(*) from audit_logs where entity = 'tickets' and entity_id = :'mine' and action = 'set-ticket-state')::int, 7, 'every step by staff is logged');
select is((select count(*) from audit_logs where entity = 'tickets' and entity_id = :'mine' and after::text like '%UPI%')::int, 0, 'without the text');

-- Files
insert into ticket_files (id, user_id, name, size_bytes, storage_key, scan_status)
select gen_random_uuid(), :'user2', 'photo-' || n || '.png', 10, 'ticket/test/' || n, case n when 7 then 'infected' when 1 then 'clean' else 'pending' end::scan_status from generate_series(1, 7) n;
select array_agg(id) filter (where name <> 'photo-7.png') as six, array_agg(id) filter (where name in ('photo-1.png', 'photo-2.png')) as two, array_agg(id) filter (where name = 'photo-7.png') as bad,
  (array_agg(id) filter (where name = 'photo-1.png'))[1] as clean, (array_agg(id) filter (where name = 'photo-2.png'))[1] as unchecked from ticket_files where storage_key like 'ticket/test/%' \gset
select throws_like(format('select pg_temp.say(%L, %L, %L, false, %L)', :'user2', :'other', 'Six files', :'six'), 'VALIDATION_FAILED%5 files%', 'five files at most');
select throws_like(format('select pg_temp.say(%L, %L, %L, false, %L)', :'user2', :'other', 'A bad file', :'bad'), 'VALIDATION_FAILED%', 'an unsafe file cannot be added');
select throws_like(format('select pg_temp.say(%L, %L, %L, false, %L)', :'admin', :'other', 'Not my file', :'two'), 'VALIDATION_FAILED%', 'nor someone else''s');
select pg_temp.say(:'user2', :'other', 'Here they are.', false, :'two');
select throws_like(format('select pg_temp.say(%L, %L, %L, false, %L)', :'user2', :'other', 'The same again', :'two'), 'VALIDATION_FAILED%', 'nor one that was already sent');
select is(file_to_open(:'user2', :'clean', null), 'ticket/test/1', 'the writer opens a clean file');
select is(file_to_open(:'super', :'clean', null), 'ticket/test/1', 'and so does staff');
select throws_like(format('select file_to_open(%L, %L, null)', :'user1', :'clean'), 'FORBIDDEN%', 'nobody else does');
select throws_like(format('select file_to_open(null, %L, null)', :'clean'), 'FORBIDDEN%', 'a visitor does not');
select throws_like(format('select file_to_open(%L, %L, null)', :'super', :'unchecked'), 'INVALID_STATE%', 'an unchecked file opens for nobody');
insert into ticket_files (id, user_id, name, size_bytes, storage_key, scan_status) values (gen_random_uuid(), :'admin', 'bank.pdf', 10, 'ticket/test/note', 'clean');
select id as note from ticket_files where name = 'bank.pdf' \gset
select pg_temp.say(:'admin', :'other', 'For us only.', true, array[:'note'::uuid]);
select throws_like(format('select file_to_open(%L, %L, null)', :'user2', :'note'), 'FORBIDDEN%', 'a file on a staff note stays with the staff');
select pg_temp.act_as(:'user2');
select is((select count(*) from ticket_files)::int, 2, 'and is not listed either');
reset role;

-- Messages and clocks
select pg_temp.say(:'admin', :'visitors', E'Not yet.\nWe plan to.');
select pg_temp.move(:'admin', :'visitors', s) from unnest(array['assigned', 'in_progress', 'resolved']) s;
update tickets set ack_due_at = now() - interval '1 minute' where id = :'other';
select is(app.flag_overdue_tickets(), 1, 'a missed clock is flagged');
update tickets set resolve_due_at = now() - interval '1 minute' where id in (:'other', :'visitors');
select is(app.flag_overdue_tickets(), 1, 'each clock once, and none for a resolved ticket');
select app.run_notice_jobs();
select is((select count(*) from jobs where kind = 'notify_ticket' and status <> 'done')::int, 0, 'every message could be written');
select results_eq($$ select body from notifications where event = 'ticket_reply_visitor' and address = 'made@example.test' $$,
  format('values (%L)', E'Not yet.\nWe plan to.\n\nTo write back, use our Help page and give the number ' || (select number from tickets where id = :'visitors') || '.'), 'a visitor gets the answer itself by email');
select results_eq($$ select distinct user_id from notifications where event = 'ticket_overdue' order by 1 $$,
  $$ select distinct p from app.people_with('ticket.view') p order by 1 $$, 'late tickets go to everyone who watches them');

select * from finish();
rollback;

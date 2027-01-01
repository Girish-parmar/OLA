begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
\set creator '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set user2 '00000000-0000-4000-8000-000000000022'
\set course '00000000-0000-4000-8000-0000000000d1'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text, true), set_config('role', 'authenticated', true)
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
update profiles set full_name = 'Asha Rao' where user_id = :'user1';
select slug from courses where id = :'course' \gset
select l.id as first from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = :'course' order by s.position, l.position limit 1 \gset
select l.id as second from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = :'course' order by s.position, l.position offset 1 limit 1 \gset

-- Wishlist
select pg_temp.act_as(:'user1');
select set_wish(:'course', true), set_wish(:'course', true);
select is((select count(*) from wishlists), 1::bigint, 'a course is saved once');
select throws_like($$ select set_wish('00000000-0000-4000-8000-0000000000d2', true) $$, 'NOT_FOUND%', 'not one that is not public');
select throws_ok(format('insert into wishlists (user_id, course_id) values (%L, %L)', :'user1', :'course'), '42501', null, 'only through the function');
reset role;
select pg_temp.act_as(:'user2');
select is((select count(*) from wishlists), 0::bigint, 'others do not see it');
select set_wish(:'course', false);
reset role;
select is((select count(*) from wishlists), 1::bigint, 'nor remove it');
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok('select my_learning()', '42501', null, 'visitors have no list');
reset role;
insert into wishlists (user_id, course_id) select :'user2', id from courses on conflict do nothing;
select pg_temp.act_as(:'user1');
select is(my_learning(), '[]', 'no courses yet');
reset role;

-- My courses
select pg_temp.buy(:'user1') as item \gset
select is((select count(*) from wishlists where user_id = :'user1'), 0::bigint, 'a bought course leaves the wishlist');
select pg_temp.act_as(:'user1');
select is(my_learning() -> 0 ->> 'started', 'false', 'not started');
select is(my_learning() #>> '{0,lesson,id}', :'first'::text, 'so the first lesson');
select is(my_learning() -> 0 ->> 'access', 'open', 'it is open');
reset role;
select save_progress(:'user1', :'second', 1, '[]', false);
select pg_temp.act_as(:'user1');
select is(my_learning() #>> '{0,lesson,id}', :'second'::text, 'the last opened one');
reset role;
select save_progress(:'user1', :'second', 1, '[]', true);
select pg_temp.act_as(:'user1');
select is(my_learning() #>> '{0,lesson,id}', case when (select count(*) from jsonb_array_elements(learning_state(:'slug') -> 'lessons')) > 2
  then learning_state(:'slug') #>> '{lessons,2,id}' else :'first'::text end, 'then the next that is not complete');
reset role;
do $$ declare v record; begin
  for v in select l.id from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = '00000000-0000-4000-8000-0000000000d1' loop
    perform save_progress('00000000-0000-4000-8000-000000000021', v.id, 0, '[]', true);
  end loop;
end $$;
select pg_temp.act_as(:'user1');
select is(my_learning() -> 0 ->> 'percent', '100', 'complete');
select isnt(my_learning() #>> '{0,lesson,id}', null, 'there is still a lesson to open');
select isnt(my_learning() -> 0 ->> 'certificate', null, 'and a certificate');
reset role;
select pg_temp.act_as(:'user2');
select is(my_learning(), '[]', 'others see nothing of it');
reset role;

-- A refund revokes the certificate
select public_id as code from certificates where user_id = :'user1' \gset
update enrollments set status = 'refunded' where source_order_item_id = :'item';
select is((select revoke_reason from certificates where public_id = :'code'), 'The course was refunded.', 'the certificate goes with the refund');
select is(verify_certificate(:'code') ->> 'status', 'revoked', 'the public page shows it');
select is((select count(*) from audit_logs where action = 'revoke-certificate' and actor_id is null), 1::bigint, 'logged');
select pg_temp.act_as(:'user1');
select is(my_learning(), '[]', 'and the course leaves the list');
reset role;
select app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user1'), 1::bigint, 'no new one without the course');
update orders set status = 'refunded' where id = (select order_id from order_items where id = :'item');
select pg_temp.buy(:'user1') as item2 \gset
select app.issue_due_certificates(), app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user1' and revoked_at is null and public_id <> :'code'), 1::bigint, 'buying again brings one new certificate');
select revoke_certificate('00000000-0000-4000-8000-000000000002', (select public_id from certificates where user_id = :'user1' and revoked_at is null), 'Someone else took it', null, null);
select app.issue_due_certificates();
select is((select count(*) from certificates where user_id = :'user1'), 2::bigint, 'but not after staff revoked it');

-- Access that ended, and a course off sale
update enrollments set expires_at = now() - interval '1 day' where source_order_item_id = :'item2';
select pg_temp.act_as(:'user1');
select is(my_learning() #>> '{0,access}', 'ended', 'ended access is shown');
select is(my_learning() #> '{0,lesson}', 'null', 'without a lesson');
reset role;
update enrollments set expires_at = null where source_order_item_id = :'item2';
set local session_replication_role = replica;
update courses set status = 'unpublished' where id = :'course';
set local session_replication_role = origin;
select pg_temp.act_as(:'user1');
select is(my_learning() #>> '{0,access}', 'closed', 'a course off sale too');
reset role;

-- Signing in again
insert into auth.sessions (id, user_id, created_at) values ('00000000-0000-4000-8000-00000000aa01', :'user1', now() - interval '14 minutes'), ('00000000-0000-4000-8000-00000000aa02', :'user1', now() - interval '16 minutes');
select is(signed_in_lately(:'user1', '00000000-0000-4000-8000-00000000aa01'), true, 'a new session');
select is(signed_in_lately(:'user1', '00000000-0000-4000-8000-00000000aa02'), false, 'not an older one');
select is(signed_in_lately(:'user2', '00000000-0000-4000-8000-00000000aa01'), false, 'nor another person''s');
select is(has_function_privilege('authenticated', 'signed_in_lately(uuid, uuid)', 'execute'), false, 'only the server asks');
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(25);

\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator1 '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true),
         set_config('role', 'authenticated', true)
$$;

-- Policies
select throws_ok($$ update policies set body = 'Changed after it was published' where kind = 'terms' $$, 'P0001', null, 'a published policy cannot be edited');
select throws_ok($$ delete from policies where kind = 'terms' $$, 'P0001', null, 'a published policy cannot be deleted');
insert into policies (kind, version, body, is_material, effective_at, published_at) values
  ('terms', 2, 'A small change of wording only.', false, now() - interval '1 minute', now()),
  ('terms', 3, 'This one starts next week, not now.', true, now() + interval '7 days', now()),
  ('creator_agreement', 1, 'Terms for people who teach here.', true, now(), now());
insert into policies (kind, version, body) values ('refund', 1, 'A draft that nobody has published.');
select lives_ok($$ update policies set body = 'A draft can still be changed.' where kind = 'refund' $$, 'a draft can be edited');
select throws_ok($$ insert into policies (kind, version, body, published_at) values ('cookies', 1, 'Published without a start date.', now()) $$, '23514', null, 'publishing needs a start date');

set local role anon;
select results_eq($$ select kind::text, version, must_accept from current_policies() $$,
  $$ values ('terms', 2, false), ('privacy', 1, false), ('creator_agreement', 1, false) $$, 'a visitor sees the versions in force and is asked for nothing');
select is_empty($$ select 1 from policies where kind = 'refund' $$, 'a visitor cannot read a draft');
reset role;

select accept_policy(:'user1', (select id from policies where kind = 'terms' and version = 2), '10.0.0.1');
select accept_policy(:'creator1', (select id from policies where kind = 'terms' and version = 2), null);
select throws_ok(format('select accept_policy(%L, %L, null)', :'user1', (select id from policies where kind = 'terms' and version = 3)), 'P0001', null, 'a future version cannot be accepted');
select throws_ok($$ update policy_acceptances set ip = null $$, '42501', null, 'an acceptance cannot be changed');
select throws_ok($$ delete from policy_acceptances $$, '42501', null, 'an acceptance cannot be deleted');

select pg_temp.act_as(:'user1');
select results_eq($$ select kind::text, must_accept from current_policies() $$, $$ values ('terms', false), ('privacy', true), ('creator_agreement', false) $$, 'a learner is asked for what they have not accepted');
select is((select count(*) from policy_acceptances)::int, 1, 'a learner sees only their own acceptances');
reset role;
select pg_temp.act_as(:'creator1');
select ok((select must_accept from current_policies() where kind = 'creator_agreement'), 'a creator is asked for the creator agreement');
reset role;
insert into policies (kind, version, body, is_material, effective_at, published_at) values ('terms', 4, 'An important change, in force at once.', true, now(), now());
select pg_temp.act_as(:'user1');
select ok((select must_accept from current_policies() where kind = 'terms'), 'an important change is asked for again');
reset role;

-- Consents
select set_consent(:'user1', 'marketing_email', true, '10.0.0.1');
select set_consent(:'user1', 'marketing_email', true, '10.0.0.1');
select is((select count(*) from consents where user_id = :'user1')::int, 1, 'giving consent twice keeps one record');
select throws_ok($$ update consents set granted_at = now() - interval '1 year' $$, '42501', null, 'the time of a consent cannot be changed');
select throws_ok($$ delete from consents $$, '42501', null, 'a consent cannot be deleted');
select set_consent(:'user1', 'marketing_email', false, '10.0.0.2');
select throws_ok($$ update consents set withdrawn_at = null $$, '42501', null, 'a withdrawal cannot be undone');

-- Clocks
select report_content(c, 'https://example.test/x', 'Twenty characters or more of text.', 'Made Up', 'made@example.test', null) from unnest(enum_range(null::report_category)) c;
select results_eq($$ select category::text, extract(epoch from clock_due_at - created_at)::int / 3600 from takedown_reports order by category $$,
  $$ values ('copyright', 36), ('court_order', 3), ('impersonation', 36), ('intimate_imagery', 2), ('unlawful_content', 36) $$, 'each report gets its own clock');
select create_data_request(:'user1', 'access', null, null, null);
select is(app.flag_overdue_legal(), 0, 'nothing is overdue yet');
update takedown_reports set clock_due_at = now() - interval '1 second' where category in ('court_order', 'copyright');
update takedown_reports set status = 'removed' where category = 'copyright';
update data_requests set due_at = now() - interval '1 second';
select is(app.flag_overdue_legal(), 2, 'an open report and an open request past their time are flagged, a closed one is not');
select is(app.flag_overdue_legal(), 0, 'each is flagged only once');
select is_empty(format($$ select 1 from jobs j cross join (values (%L::uuid), (%L::uuid)) p (id)
  where j.kind = 'notify_legal_overdue' and not app.has_permission(p.id, j.payload ->> 'permission') $$, :'super', :'admin'), 'the alert reaches admin and super_admin');

select pg_temp.act_as(:'user1');
select is((select count(*) from takedown_reports)::int, 0, 'a learner cannot read reports');
select is((select count(*) from data_requests)::int, 1, 'a learner sees their own data request');
reset role;
select pg_temp.act_as(:'creator1');
select is((select count(*) from data_requests)::int + (select count(*) from consents)::int, 0, 'another person sees neither requests nor consents');
reset role;
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(31);
\set admin '00000000-0000-4000-8000-000000000002'
\set user1 '00000000-0000-4000-8000-000000000021'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true), set_config('role', 'authenticated', true)
$$;
create function pg_temp.add(p_user text, p_from text, p_to text, p_code integer default 302, p_reason text default 'A reason for this test') returns jsonb language sql as $$
  select public.save_redirect(p_user::uuid, p_from, p_to, p_code, p_reason, null, null)
$$;

select throws_ok(format($$ select pg_temp.add(%L, '/old', '/about') $$, who), 'P0001', 'FORBIDDEN: You do not have permission to do this.', who || ' cannot add')
from (values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000011'), (:'user1')) v (who);
select throws_ok(format($$ select pg_temp.add(%L, '/old', '/about', 302, 'short') $$, :'admin'), 'P0001', 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.', 'a reason is needed');
select throws_like(format($$ select pg_temp.add(%L, %L, %L) $$, :'admin', f, x), 'VALIDATION_FAILED: Use addresses inside%', 'refused: ' || f || ' to ' || x)
from (values ('/old', 'https://example.com'), ('/old', '//example.com'), ('/admin/x', '/about'), ('/sign-in', '/about'), ('old', '/about')) v (f, x);
select throws_ok(format($$ select pg_temp.add(%L, '/courses/sample-poster-design', '/about') $$, :'admin'), 'P0001', 'INVALID_STATE: A page is in use at the old address.', 'a course on sale is not hidden');
select throws_ok(format($$ select pg_temp.add(%L, '/creators/sample-creator1', '/about') $$, :'admin'), 'P0001', 'INVALID_STATE: A page is in use at the old address.', 'nor a creator');

select lives_ok($$ select note_broken_link('/old') $$, 'a missing page is noted');
select lives_ok(format($$ select pg_temp.add(%L, '/old', '/about', 301, '  The page has moved  ') $$, :'admin'), 'an admin adds a redirect');
select is((select count(*) from broken_links where path = '/old'), 0::bigint, 'it is no longer a missing page');
select results_eq($$ select actor_id, after from audit_logs where action = 'redirect.added' $$,
  format($$ values (%L::uuid, '{"from": "/old", "to": "/about", "code": 301, "reason": "The page has moved"}'::jsonb) $$, :'admin'), 'who, what and why are recorded');
select throws_ok(format($$ select pg_temp.add(%L, '/old', '/contact') $$, :'admin'), 'P0001', 'INVALID_STATE: This old address already has a redirect. Remove that one first.', 'one redirect for each address');
select lives_ok(format($$ select pg_temp.add(%L, '/older', '/old') $$, :'admin'), 'two in a row are fine');
select throws_ok(format($$ select pg_temp.add(%L, '/a-b', '/a-b') $$, :'admin'), 'P0001', 'VALIDATION_FAILED: This redirect leads back to itself.', 'a loop is explained');

select throws_ok(format($$ select delete_redirect(%L, (select id from redirects where from_path = '/old'), 'A reason for this test', null, null) $$, :'user1'), 'P0001', 'FORBIDDEN: You do not have permission to do this.', 'a user cannot remove');
select lives_ok(format($$ select delete_redirect(%L, (select id from redirects where from_path = '/old'), 'A reason for this test', null, null) $$, :'admin'), 'an admin removes it');
select is((select before ->> 'from' from audit_logs where action = 'redirect.removed'), '/old', 'and that is recorded');
select throws_ok(format($$ select delete_redirect(%L, gen_random_uuid(), 'A reason for this test', null, null) $$, :'admin'), 'P0001', 'NOT_FOUND: This redirect was already removed.', 'twice is explained');

-- Missing pages
delete from broken_links;
set local role anon;
select lives_ok($$ select note_broken_link(p) from unnest(array['/lost', '/lost', '/admin/secret', '/learn/x/y', '/unsubscribe/x', '/a%40b.in', '/me@b.in', '/x?token=1', '//evil', null, '/' || repeat('a', 400)]) p $$, 'a visitor may report, and bad values are ignored');
select throws_ok('select * from broken_links', '42501', null, 'a visitor cannot read the list');
reset role;
select results_eq('select path, count from broken_links', $$ values ('/lost', 2) $$, 'only ordinary addresses are kept, and counted');
insert into broken_links (path, last_seen_at) select '/made-up-' || n, now() - interval '1 hour' from generate_series(1, 999) n;
select note_broken_link('/one-more');
select is((select count(*) from broken_links), 1000::bigint, 'never more than 1,000');
select is((select count from broken_links where path = '/lost'), 2, 'the most wanted stays');
select ok(exists (select 1 from broken_links where path = '/one-more'), 'and the new one is kept');
select ok((select command from cron.job where jobname = 'purge-broken-links') like '%30 days%', 'old ones are removed after 30 days');
select pg_temp.act_as(:'user1');
select is_empty('select * from broken_links', 'a user reads none');
reset role;
select pg_temp.act_as(:'admin');
select is((select count(*) from broken_links), 1000::bigint, 'an admin reads them');
reset role;
select * from finish();
rollback;

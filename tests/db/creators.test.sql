begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(9);

set local role anon;
select results_eq('select * from creator_list()', $$ values ('sample-creator1', 'Sample Creator1', 1::bigint) $$, 'lists only creators with a published course');
select is_empty($$ select * from creator_list('sample-creator2') $$, 'a creator with drafts only has no public page');
select results_eq($$ select slug from catalogue_search(p_creator => 'sample-creator1') $$, $$ values ('sample-poster-design') $$, 'lists that creator''s published courses');
select is_empty($$ select slug from catalogue_search(p_creator => 'nobody') $$, 'an unknown creator has no courses');
select is(course_detail('sample-poster-design') ->> 'creator_slug', 'sample-creator1', 'the course links to its creator');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}', true), set_config('role', 'authenticated', true);
select throws_ok($$ update profiles set creator_slug = 'someone-else' $$, '42501', null, 'a creator cannot change their own page address');
reset role;

select throws_ok($$ update profiles set creator_slug = 'Not A Slug' where creator_slug = 'sample-creator1' $$, '23514', null, 'a bad address is rejected');
update profiles set creator_slug = null where creator_slug = 'sample-creator1';
set local role anon;
select is_empty('select * from creator_list()', 'without an address there is no public page');
select is(course_detail('sample-poster-design') -> 'creator_slug', 'null'::jsonb, 'and the course does not link to one');
reset role;

select * from finish();
rollback;

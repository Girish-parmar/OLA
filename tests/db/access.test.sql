begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

\set user1 '00000000-0000-4000-8000-000000000021'
select l.id as preview from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id
  where c.slug = 'sample-poster-design' and l.is_preview \gset
select l.id as paid from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id
  where c.slug = 'sample-poster-design' and not l.is_preview \gset
select l.id as draft from lessons l join sections s on s.id = l.section_id join courses c on c.id = (select course_id from course_versions v where v.id = s.version_id)
  where c.status <> 'published' and l.is_preview limit 1 \gset

select ok(can_access(null, :'preview'), 'a visitor may open a free preview');
select ok(can_access(:'user1', :'preview'), 'so may an active person');
select ok(not can_access(:'user1', :'paid'), 'a paid lesson is refused without a purchase');
select ok(not can_access(null, :'draft'), 'a preview in an unpublished course is refused');
select ok(not can_access(:'user1', gen_random_uuid()), 'an unknown lesson is refused');
select ok(not can_access(gen_random_uuid(), :'preview'), 'an unknown person is refused');

update profiles set state = 'suspended' where user_id = :'user1';
select ok(not can_access(:'user1', :'preview'), 'suspension applies at once');
update profiles set state = 'banned' where user_id = :'user1';
select ok(not can_access(:'user1', :'preview'), 'a banned person is refused');
update profiles set state = 'active' where user_id = '00000000-0000-4000-8000-000000000022';
update profiles set state = 'deletion_requested' where user_id = '00000000-0000-4000-8000-000000000022';
select ok(can_access('00000000-0000-4000-8000-000000000022', :'preview'), 'asking for deletion keeps access until it happens');

update courses set status = 'unpublished' where slug = 'sample-poster-design';
select ok(not can_access(null, :'preview'), 'unpublishing applies at once');

select ok(not has_function_privilege('anon', 'public.can_access(uuid, uuid)', 'execute'), 'visitors cannot call it directly');
select ok(not has_function_privilege('authenticated', 'public.can_access(uuid, uuid)', 'execute'), 'nor can signed-in people ask about others');
select ok(has_function_privilege('service_role', 'public.can_access(uuid, uuid)', 'execute'), 'server actions can');

select * from finish();
rollback;

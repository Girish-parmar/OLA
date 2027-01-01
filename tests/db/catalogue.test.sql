begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(19);

-- Three more published courses, made up for this test only
create function pg_temp.add_course(p_slug text, p_title text, p_price bigint, p_level course_level, p_language text, p_rating numeric)
returns void language plpgsql as $$
declare v_course uuid; v_version uuid;
begin
  insert into courses (creator_id, category_id, slug, rating_avg)
  values ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000c2', p_slug, p_rating) returning id into v_course;
  insert into course_versions (course_id, version_no, title, price_paise, level, language)
  values (v_course, 1, p_title, p_price, p_level, p_language) returning id into v_version;
  update course_versions set status = 'submitted' where id = v_version;
  update course_versions set status = 'approved' where id = v_version;
  insert into content_checks (version_id, rule, result, reviewer_id) values (v_version, 'topic', 'passed', '00000000-0000-4000-8000-000000000002');
  update course_versions set status = 'published' where id = v_version;
  update courses set status = 'published', published_version_id = v_version where id = v_course;
end $$;
select pg_temp.add_course('t-free', 'Save 100% of your time', 0, 'beginner', 'hi', 4.5);
select pg_temp.add_course('t-cheap', 'Snake_case names', 10000, 'advanced', 'en', 3.2);
select pg_temp.add_course('t-dear', 'Large systems', 500000, 'advanced', 'en', null);

set local role anon;
select is((select count(*) from catalogue_search()), 4::bigint, 'lists published courses only');
select results_eq($$ select slug from catalogue_search(p_sort => 'price_low') $$, $$ values ('t-free'), ('t-cheap'), ('sample-poster-design'), ('t-dear') $$, 'sorts by price, low first');
select results_eq($$ select slug from catalogue_search(p_sort => 'price_high') limit 1 $$, $$ values ('t-dear') $$, 'sorts by price, high first');
select results_eq($$ select slug from catalogue_search(p_sort => 'rating') limit 2 $$, $$ values ('t-free'), ('t-cheap') $$, 'puts unrated courses last');
select results_eq($$ select slug from catalogue_search(p_query => '100%') $$, $$ values ('t-free') $$, 'percent sign is plain text');
select results_eq($$ select slug from catalogue_search(p_query => '_') $$, $$ values ('t-cheap') $$, 'underscore is plain text');
select is_empty($$ select slug from catalogue_search(p_query => '\') $$, 'backslash is plain text');
select results_eq($$ select slug from catalogue_search(p_query => '  SNAKE ') $$, $$ values ('t-cheap') $$, 'search ignores case and outer spaces');
select results_eq($$ select slug from catalogue_search(p_price => 'free') $$, $$ values ('t-free') $$, 'filters free courses');
select results_eq($$ select slug from catalogue_search(p_level => 'advanced', p_min_rating => 3) $$, $$ values ('t-cheap') $$, 'combines filters');
select results_eq($$ select slug from catalogue_search(p_language => 'hi', p_category => 'programming') $$, $$ values ('t-free') $$, 'filters language and category');
select results_eq($$ select slug, total from catalogue_search(p_sort => 'price_low', p_page => 2, p_page_size => 3) $$, $$ values ('t-dear', 4::bigint) $$, 'pages and counts the total');
select is((select count(*) from catalogue_search(p_page => -5, p_page_size => 0)), 1::bigint, 'silly page values are made safe');
select is(course_detail('sample-colour-basics'), null, 'a draft has no public page');
select is(course_detail('sample-poster-design') ->> 'creator_name', 'Sample Creator1', 'shows the creator name');
select is(course_detail('sample-poster-design') ->> 'uses_ai', 'false', 'says whether AI was used');
select is(jsonb_array_length(course_detail('sample-poster-design') -> 'sections' -> 0 -> 'lessons'), 2, 'shows the syllabus');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}', true), set_config('role', 'authenticated', true);
select is(course_detail('sample-colour-basics'), null, 'a creator''s own draft is not on the public page either');
reset role;
update courses set status = 'unpublished' where slug = 'sample-poster-design';
set local role anon;
select is(course_detail('sample-poster-design'), null, 'unpublishing removes the page data');
reset role;

select * from finish();
rollback;

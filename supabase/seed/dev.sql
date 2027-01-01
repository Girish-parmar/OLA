-- Development only. Every person here is made up. Passwords are random, so nobody can sign in
-- with these accounts until a local password is set.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-4000-8000-0000000000' || n)::uuid, 'authenticated', 'authenticated',
  email, extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('01', 'super@example.test'), ('02', 'admin@example.test'),
  ('11', 'creator1@example.test'), ('12', 'creator2@example.test'),
  ('21', 'user1@example.test'), ('22', 'user2@example.test'), ('23', 'user3@example.test'),
  ('24', 'user4@example.test'), ('25', 'user5@example.test')
) as t (n, email);

update public.profiles set full_name = 'Sample ' || initcap(split_part(u.email, '@', 1)), dob = date '1990-01-01', state = 'active'
from auth.users u where u.id = profiles.user_id;

insert into public.user_roles (user_id, role_id, reason)
select u.id, r.id, 'Development seed data' from auth.users u
join public.roles r on r.key = case
  when u.email like 'super@%' then 'super_admin' when u.email like 'admin@%' then 'admin'
  when u.email like 'creator%' then 'creator' end;

insert into public.categories (id, slug, name) values
  ('00000000-0000-4000-8000-0000000000c1', 'design', 'Design'),
  ('00000000-0000-4000-8000-0000000000c2', 'programming', 'Programming');

-- Course d1 is published, d2 is a draft, d3 is waiting for review.
insert into public.courses (id, creator_id, category_id, slug) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-0000000000c1', 'sample-poster-design'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-0000000000c1', 'sample-colour-basics'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000c2', 'sample-first-program');
insert into public.course_versions (id, course_id, version_no, title, outcomes, price_paise, validity_days) values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000d1', 1, 'Sample: Poster design', '{Plan a layout,Choose type}', 99900, null),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000d2', 1, 'Sample: Colour basics', '{Mix a palette}', 0, null),
  ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000d3', 1, 'Sample: Your first program', '{Write a loop}', 49900, 365);
insert into public.sections (version_id, position, title)
select id, 1, 'Getting started' from public.course_versions;
insert into public.lessons (section_id, position, title, type, is_preview)
select id, 1, 'Welcome', 'video'::public.lesson_type, true from public.sections
union all select id, 2, 'Course notes', 'pdf'::public.lesson_type, false from public.sections;
insert into public.lesson_assets (lesson_id, kind, storage_key)
select id, 'document', 'sample/' || id || '.pdf' from public.lessons where type = 'pdf';

update public.course_versions set status = 'submitted' where version_no = 1 and id <> '00000000-0000-4000-8000-0000000000e2';
update public.course_versions set status = 'approved' where id = '00000000-0000-4000-8000-0000000000e1';
insert into public.content_checks (version_id, rule, result, reviewer_id)
select '00000000-0000-4000-8000-0000000000e1', r, 'passed', '00000000-0000-4000-8000-000000000002'
from unnest(array['topic', 'ai_label', 'claims', 'recognition', 'testimonials']::public.content_rule[]) r;
insert into public.content_checks (version_id, rule)
select '00000000-0000-4000-8000-0000000000e3', r from unnest(array['topic', 'ai_label', 'claims', 'recognition', 'testimonials']::public.content_rule[]) r;
update public.course_versions set uses_ai = false where status in ('submitted', 'approved');
update public.course_versions set status = 'published' where id = '00000000-0000-4000-8000-0000000000e1';
update public.courses set status = 'published', published_version_id = '00000000-0000-4000-8000-0000000000e1'
where id = '00000000-0000-4000-8000-0000000000d1';

update public.course_versions set subtitle = 'Plan, lay out and finish a poster', level = 'beginner',
  description = 'A made-up course for local development. It walks through planning a poster, choosing type and preparing it for print.'
where id = '00000000-0000-4000-8000-0000000000e1';
update public.courses set is_featured = true where slug = 'sample-poster-design';

update public.profiles set creator_slug = 'sample-creator1' where user_id = '00000000-0000-4000-8000-000000000011';
update public.profiles set creator_slug = 'sample-creator2' where user_id = '00000000-0000-4000-8000-000000000012';

-- Made-up texts for local development only. They are not legal documents.
insert into public.policies (kind, version, body, effective_at, published_at)
select k::public.policy_kind, 1, E'DRAFT, needs lawyer review.\n\n## Sample section\n\nThis is a made-up sample ' || k || E' text for local development.\nIt has no legal effect.', now(), now()
from unnest(array['terms', 'privacy']) k;

-- A page that moved (P23a).
insert into public.redirects (from_path, to_path, code) values ('/courses/sample-old-poster-course', '/courses/sample-poster-design', 301);

-- A made-up seller, so that buying can be tried here (P13a). The GSTIN only has the right form.
update public.settings set value = '{"name": "Sample Academy (made up)", "address": "1 Sample Street, Pune 411001", "state": "27", "gstin": "27AAAAA0000A1Z2", "sac": "999293"}' where key = 'commerce.seller';
update public.settings set value = '1800' where key = 'commerce.tax_rate_bps';
update public.feature_flags set enabled = true where key = 'payments';

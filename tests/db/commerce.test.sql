begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
\set super '00000000-0000-4000-8000-000000000001'
\set admin '00000000-0000-4000-8000-000000000002'
\set creator '00000000-0000-4000-8000-000000000011'
\set user1 '00000000-0000-4000-8000-000000000021'
\set course '00000000-0000-4000-8000-0000000000d1'
create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true), set_config('role', 'authenticated', true)
$$;
create function pg_temp.price() returns bigint language sql as $$
  select v.price_paise from public.courses c join public.course_versions v on v.id = c.published_version_id where c.slug = 'sample-poster-design'
$$;
create function pg_temp.buy(p_user text, p_total bigint default pg_temp.price(), p_billing jsonb default '{"name": "Asha Rao", "state": "27"}', p_courses uuid[] default array['00000000-0000-4000-8000-0000000000d1'::uuid]) returns jsonb language sql as $$
  select public.create_order(p_user::uuid, p_courses, p_total, p_billing, null, null)
$$;
create function pg_temp.event(p_name text, p_id text default gen_random_uuid()::text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'hash', repeat('a', 64), 'name', p_name)
$$;

-- Settings
select is(app.valid_gstin(g), ok, 'GSTIN ' || coalesce(g, 'empty')) from (values ('27AAPFU0939F1ZV', true), ('27AAPFU0939F1ZW', false), ('27aapfu0939f1zv', false), ('', false), (null, false)) v (g, ok);
select throws_like(format($$ update settings set value = %L where key = %L $$, v, 'commerce.' || k), 'VALIDATION_FAILED%', k || ' refuses ' || v)
from (values ('refund_days', '-1'), ('refund_days', '1.5'), ('refund_days', '"30"'), ('tax_rate_bps', '2801'), ('invoice_prefix', '"LONG"'), ('seller', '{}'),
  ('seller', '{"name": "Shop", "address": "1 Long Street", "state": "29", "gstin": "27AAPFU0939F1ZV", "sac": "999293"}')) x (k, v);
select is((select jsonb_agg(value order by key) from settings where key in ('commerce.refund_days', 'commerce.refund_max_watched_percent')), '[30, 30]', 'the owner''s refund rule: 30 days, 30%');
select results_eq('select app.tax_inside(99900, 1800, true), app.tax_inside(99900, 1800, false)', 'values (15238::bigint, 15239::bigint)', 'tax inside 999 rupees at 18%');
select is((select count(*) from generate_series(100, 20000) p where app.tax_inside(p, 1800, true) % 2 <> 0), 0::bigint, 'two equal halves inside one state');

-- Who may buy, and at what price
select throws_like(format('select pg_temp.buy(%L)', :'user1'), 'CONSENT_REQUIRED%', 'terms come first');
insert into policy_acceptances (user_id, policy_id) select u, p.id from policies p, unnest(array[:'user1', :'creator', :'admin']::uuid[]) u;
select throws_like(format('select pg_temp.buy(%L, 100)', :'user1'), 'INVALID_STATE: The price has changed%', 'an altered price is refused');
select throws_like(format('select pg_temp.buy(%L, null)', :'user1'), 'INVALID_STATE: The price has changed%', 'and so is no price');
select throws_like(format('select pg_temp.buy(%L)', :'creator'), 'ALREADY_OWNED%', 'not your own course');
select throws_like(format($$ select pg_temp.buy(%L, p_courses := array['00000000-0000-4000-8000-0000000000d2'::uuid]) $$, :'user1'), 'NOT_FOUND%', 'a draft cannot be bought');
select throws_like(format($$ select pg_temp.buy(%L, p_courses := array[%2$L, %2$L]::uuid[]) $$, :'user1', :'course'), 'VALIDATION_FAILED%', 'the same course twice');
select throws_like(format($$ select pg_temp.buy(%L, p_billing := %L) $$, :'user1', b), 'VALIDATION_FAILED%', 'billing ' || b)
from (values ('{}'), ('{"name": "Asha", "state": "99"}'), ('{"name": "Asha", "state": "29", "gstin": "27AAPFU0939F1ZV", "address": "1 Long Street"}'), ('{"name": "Asha", "state": "27", "gstin": "27AAPFU0939F1ZV"}')) v (b);
savepoint closed;
update feature_flags set enabled = false where key = 'payments';
select throws_like(format('select pg_temp.buy(%L)', :'user1'), 'FEATURE_DISABLED%', 'closed while the switch is off');
update feature_flags set enabled = true where key = 'payments';
update settings set value = 'null' where key = 'commerce.seller';
select throws_like(format('select pg_temp.buy(%L)', :'user1'), 'FEATURE_DISABLED%', 'closed without a seller');
rollback to closed;
update profiles set state = 'suspended' where user_id = :'user1';
select throws_like(format('select pg_temp.buy(%L)', :'user1'), 'FORBIDDEN%', 'a suspended person cannot buy');
rollback to closed;

-- One order from start to paid
select (pg_temp.buy(:'user1') ->> 'orderId') as first \gset
select attach_provider_order(:'first', 'order_first');
select throws_like(format($$ select attach_provider_order(%L, 'order_other') $$, :'first'), 'INVALID_STATE%', 'started once');
select lives_ok(format($$ select order_to_verify(%L, %L) $$, :'user1', :'first'), 'the buyer can check it');
select throws_like(format($$ select order_to_verify(%L, %L) $$, :'creator', :'first'), 'NOT_FOUND%', 'nobody else can');
select l.id as lesson from lessons l join sections s on s.id = l.section_id join courses c on c.published_version_id = s.version_id where c.id = :'course' and not l.is_preview limit 1 \gset
select is(can_access(:'user1', :'lesson'), false, 'locked before paying');
select is(record_payment(pg_temp.event('payment.failed'), 'order_first', 'pay_failed', false, pg_temp.price(), 'INR', null, 'BAD_REQUEST_ERROR'), 'failed', 'a failed try');
select is((select status::text from orders where id = :'first'), 'failed', 'is shown');
select is(record_payment(pg_temp.event('payment.captured'), 'order_first', 'pay_wrong', true, 100, 'INR', 0, null), 'wrong_amount', 'a wrong amount buys nothing');
select is(record_payment(pg_temp.event('payment.captured'), 'order_first', 'pay_wrong', true, pg_temp.price(), 'USD', 0, null), 'wrong_amount', 'nor another currency');
select is((select count(*) from audit_logs where action = 'payment.attention'), 1::bigint, 'staff are told once');
select is((select count(*) from enrollments), 0::bigint, 'nothing was opened');
select is(record_payment(pg_temp.event('payment.captured', 'evt_one'), 'order_first', 'pay_first', true, pg_temp.price(), 'INR', 2000, null), 'paid', 'the real payment');
select is(record_payment(pg_temp.event('payment.captured', 'evt_one'), 'order_first', 'pay_first', true, pg_temp.price(), 'INR', 2000, null), 'duplicate', 'the same event again');
select is(record_payment(pg_temp.event('payment.captured'), 'order_first', 'pay_first', true, pg_temp.price(), 'INR', 2000, null), 'known', 'another event for the same payment');
select is(record_payment(null, 'order_first', 'pay_first', true, pg_temp.price(), 'INR', 2000, null), 'known', 'and our own check');
select is(record_payment(pg_temp.event('payment.failed'), 'order_first', 'pay_late', false, pg_temp.price(), 'INR', null, null), 'failed', 'a late failure');
select is((select status::text from orders where id = :'first'), 'paid', 'changes nothing');
select results_eq('select (select count(*) from invoices), (select count(*) from enrollments), (select count(*) from jobs where payload ->> ''event'' = ''order_paid'')', 'values (1::bigint, 1::bigint, 1::bigint)', 'one invoice, one enrolment, one message');
select is(can_access(:'user1', :'lesson'), true, 'the course opens');
select is(can_access(:'creator', :'lesson'), false, 'for the buyer only');
select is(can_access(null, :'lesson'), false, 'and not for visitors');
select matches((select number from invoices), '^OLA/[0-9]{2}-[0-9]{2}/000001$', 'the first invoice number');
select cmp_ok((select max(length(number)) from invoices), '<=', 16, 'GST allows 16 characters');
select results_eq('select cgst_paise = sgst_paise, igst_paise, total_paise from invoices', $$ select true, 0::bigint, pg_temp.price() $$, 'tax split inside one state');
select is(record_payment(pg_temp.event('payment.captured'), 'order_first', 'pay_second', true, pg_temp.price(), 'INR', null, null), 'paid_twice', 'a second payment is kept and reported');
select is((select count(*) from invoices), 1::bigint, 'without a second invoice');
select throws_like(format('select pg_temp.buy(%L)', :'user1'), 'ALREADY_OWNED%', 'not bought twice');
select is(record_payment(pg_temp.event('payment.captured'), 'order_unknown', 'pay_unknown', true, 100, 'INR', null, null), 'not_ours', 'a stranger''s payment');

-- Expired access ends at once
savepoint expired;
update enrollments set expires_at = now() - interval '1 second';
select is(can_access(:'user1', :'lesson'), false, 'access ends when it expires');
select lives_ok(format('select pg_temp.buy(%L)', :'user1'), 'and the course can be bought again');
rollback to expired;
update profiles set state = 'suspended' where user_id = :'user1';
select is(can_access(:'user1', :'lesson'), false, 'suspension stops access too');
rollback to expired;

-- Refunds
select id as item from order_items where order_id = :'first' \gset
select throws_like(format($$ select request_refund(%L, %L, %L, 'I chose the wrong course', null, null) $$, :'creator', :'first', :'item'), 'NOT_FOUND%', 'only the buyer asks');
select throws_like(format($$ select request_refund(%L, %L, %L, 'short', null, null) $$, :'user1', :'first', :'item'), 'VALIDATION_FAILED%', 'with a reason');
update orders set paid_at = now() - interval '30 days' where id = :'first';
select throws_like(format($$ select request_refund(%L, %L, %L, 'I chose the wrong course', null, null) $$, :'user1', :'first', :'item'), 'INVALID_STATE: Refunds can be asked for within 30 days%', 'not after 30 days');
update orders set paid_at = now() - interval '29 days 23 hours' where id = :'first';
select (request_refund(:'user1', :'first', :'item', 'I chose the wrong course', null, null) ->> 'refundId') as refund \gset
select throws_like(format($$ select request_refund(%L, %L, %L, 'I chose the wrong course', null, null) $$, :'user1', :'first', :'item'), 'INVALID_STATE: A refund was already%', 'only once');
select throws_like(format($$ select decide_refund(%L, %L, true, 'A reason for this test', null, null) $$, who, :'refund'), 'FORBIDDEN%', who || ' cannot decide') from unnest(array[:'super', :'creator', :'user1']) who;
select is(record_refund(pg_temp.event('refund.processed'), :'refund', 'rfnd_early', 'processed', pg_temp.price()), 'not_approved', 'nothing completes before it is approved');
savepoint undecided;
select is(decide_refund(:'admin', :'refund', false, 'Watched the whole course', null, null) ->> 'status', 'rejected', 'an admin can say no');
select is(can_access(:'user1', :'lesson'), true, 'the course stays open');
rollback to undecided;
select is((decide_refund(:'admin', :'refund', true, 'Inside the rule', null, null) - 'refundId' - 'receipt'), jsonb_build_object('status', 'processing', 'amountPaise', pg_temp.price(), 'paymentId', 'pay_first'), 'an admin approves');
select is(can_access(:'user1', :'lesson'), true, 'open until the money is sent');
select is(record_refund(null, :'refund', null, 'failed', pg_temp.price()), 'failed', 'Razorpay can refuse');
select matches(decide_refund(:'admin', :'refund', true, 'Trying once more', null, null) ->> 'receipt', '-2$', 'a new try has a new receipt');
select is(record_refund(pg_temp.event('refund.processed'), :'refund', 'rfnd_first', 'processed', 1), 'not_ours', 'another amount is not ours');
select is(record_refund(pg_temp.event('refund.processed', 'evt_refund'), :'refund', 'rfnd_first', 'processed', pg_temp.price()), 'completed', 'the money is sent');
select is(record_refund(pg_temp.event('refund.processed', 'evt_refund'), :'refund', 'rfnd_first', 'processed', pg_temp.price()), 'duplicate', 'the same event again');
select is(record_refund(pg_temp.event('refund.failed'), :'refund', 'rfnd_first', 'failed', pg_temp.price()), 'known', 'a late failure changes nothing');
select is(can_access(:'user1', :'lesson'), false, 'access ends');
select is((select status::text from orders where id = :'first'), 'refunded', 'the order is refunded');
select is((select count(*) from credit_notes where number ~ '^OLC/[0-9]{2}-[0-9]{2}/000001$' and total_paise = pg_temp.price()), 1::bigint, 'one credit note');

-- The books
select is((select sum(debit_paise) - sum(credit_paise) from ledger_entries), 0::numeric, 'the ledger balances to zero');
select results_eq($$ select a.code, sum(e.debit_paise - e.credit_paise)::bigint from ledger_entries e join ledger_accounts a on a.id = e.account_id group by 1 order by 1 $$,
  $$ values ('course_sales', 0::bigint), ('gateway', -2000), ('gateway_fees', 2000), ('gst_payable', 0) $$, 'after a full refund only the fee is left');
select lives_ok('set constraints all immediate', 'every transaction balances');
set constraints all deferred;
savepoint books;
select throws_like(format($$ do 'begin perform app.post(''sale'', gen_random_uuid(), ''[{"account": "gateway", "debit": 5}, {"account": "course_sales", "credit": 4}]''); set constraints all immediate; end' $$), 'Ledger transaction % does not balance', 'a lopsided entry is refused');
rollback to books;
select throws_ok('update ' || n || ' set updated_at = now()', null, null, n || ' cannot be changed') from unnest(array['invoices', 'credit_notes', 'ledger_entries', 'ledger_transactions']) n;
rollback to books;

-- Paid late, and paid for two orders of the same course
select (pg_temp.buy(:'user1', p_billing := '{"name": "Asha Rao", "state": "29"}') ->> 'orderId') as second \gset
select (pg_temp.buy(:'user1') ->> 'orderId') as third \gset
select attach_provider_order(:'second', 'order_second'), attach_provider_order(:'third', 'order_third');
update orders set expires_at = now() where id = :'second';
select order_checked(:'second');
select is((select status::text from orders where id = :'second'), 'expired', 'an old order expires');
select is(record_payment(null, 'order_second', 'pay_2', true, pg_temp.price(), 'INR', null, null), 'paid', 'but a late payment still counts');
select results_eq('select cgst_paise + sgst_paise, igst_paise > 0 from invoices i join orders o on o.id = i.order_id where o.provider_order_id = ''order_second''', 'values (0::bigint, true)', 'another state pays IGST');
select is(record_payment(null, 'order_third', 'pay_3', true, pg_temp.price(), 'INR', null, null), 'paid', 'the same course in two orders');
select is((select count(*) from enrollments where status = 'active'), 1::bigint, 'opens once');
select results_eq(format('select status::text, requested_by from refunds where order_id = %L', :'third'), 'values (''requested'', null::uuid)', 'and the second asks for its own refund');
select is((select right(max(number), 6) from invoices), '000003', 'numbers have no gaps');

-- Bank disputes
select is(record_dispute(pg_temp.event('payment.dispute.created'), 'pay_2', 'created'), 'dispute', 'a dispute');
select is((select status::text from orders where id = :'second'), 'disputed', 'is shown');
select is(record_dispute(pg_temp.event('payment.dispute.won'), 'pay_2', 'won'), 'dispute', 'and won');
select is((select status::text from orders where id = :'second'), 'paid', 'is over');

-- Messages
select cmp_ok(app.run_notice_jobs(), '>', 5, 'the messages are written');
select is((select count(*) from jobs where kind like 'notify%' and status <> 'done'), 0::bigint, 'none failed');
select is((select count(*) from notifications where user_id = :'user1' and event = 'order_paid' and channel = 'in_app'), 3::bigint, 'one for each paid order');
select is(app.rupees(12345678), 'Rs 1,23,456.78', 'amounts as Indians write them');

-- Who sees what
select pg_temp.act_as(:'user1');
select is((select count(*) from orders), 3::bigint, 'a buyer sees their orders');
select is((select count(*) from credit_notes), 1::bigint, 'and credit notes');
select is((select count(*) from payments) + (select count(*) from ledger_entries) + (select count(*) from payment_events), 0::bigint, 'but not the books');
select throws_ok('select * from number_series', '42501', null, 'nor the number series');
reset role;
select pg_temp.act_as(:'creator');
select is((select count(*) from orders) + (select count(*) from order_items) + (select count(*) from invoices) + (select count(*) from refunds) + (select count(*) from enrollments), 0::bigint, 'nobody else sees them');
reset role;
select pg_temp.act_as(:'admin');
select is((select count(*) from orders), 3::bigint, 'an admin sees all');
reset role;
set local role anon;
select throws_ok('select * from orders', '42501', null, 'a visitor sees none');
select is(commerce_details(), '{"open": true, "refundDays": 30, "refundMaxWatched": 30}', 'but may read the refund rule');
reset role;
set local role service_role;
select throws_ok($$ update orders set status = 'paid' $$, '42501', null, 'the server key alone cannot mark an order paid');
reset role;
select * from finish();
rollback;

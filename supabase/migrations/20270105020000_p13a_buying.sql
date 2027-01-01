-- P13a part 2: buying, recording payments, refunds and the checks that run on a schedule.

-- One rule for what has to be accepted, used by the notice on the site and by buying.
create function app.must_accept(p_user uuid, p_kind public.policy_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  with live as (select p.* from public.policies p where p.kind = p_kind and p.published_at is not null and p.effective_at <= now())
  select p_user is not null and exists (select 1 from live) and not exists (
    select 1 from public.policy_acceptances a join public.policies p on p.id = a.policy_id
    where a.user_id = p_user and p.kind = p_kind
      -- The last version that changed something important. The first version always counts.
      and p.version >= (select coalesce(max(l.version) filter (where l.is_material), min(l.version)) from live l))
$$;
create or replace function public.current_policies()
returns table (id uuid, kind public.policy_kind, version integer, effective_at timestamptz, body text, must_accept boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, c.version, c.effective_at, c.body,
    (c.kind in ('terms', 'privacy') or (c.kind = 'creator_agreement' and app.i_can('course.create'))) and app.must_accept((select auth.uid()), c.kind)
  from (select distinct on (p.kind) p.* from public.policies p where p.published_at is not null and p.effective_at <= now() order by p.kind, p.version desc) c
  order by c.kind
$$;

-- The tax inside a price. Inside one state it is two equal halves, so they never differ by a paisa.
create function app.tax_inside(p_total bigint, p_rate integer, p_same_state boolean) returns bigint
language sql immutable set search_path = '' as $$
  select case when p_same_state then 2 * round(p_total * p_rate / 2.0 / (10000 + p_rate)) else round(p_total::numeric * p_rate / (10000 + p_rate)) end::bigint
$$;

create function app.post(p_type text, p_ref uuid, p_entries jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.ledger_transactions (ref_type, ref_id) values (p_type, p_ref) returning id into v_id;
  insert into public.ledger_entries (transaction_id, account_id, debit_paise, credit_paise)
  select v_id, (select a.id from public.ledger_accounts a where a.code = e.account), coalesce(e.debit, 0), coalesce(e.credit, 0)
  from jsonb_to_recordset(p_entries) as e (account text, debit bigint, credit bigint) where coalesce(e.debit, 0) + coalesce(e.credit, 0) > 0;
end $$;

-- Everything that happens once an order is paid. Runs in one transaction with the payment.
create function app.complete_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_item record;
  v_same_state boolean;
  v_refunds integer := 0;
begin
  select * into v_order from public.orders where id = p_order;
  -- One order of a person at a time, so two payments cannot both open the same course.
  perform pg_advisory_xact_lock(hashtext('buying:' || v_order.user_id));
  if v_order.status in ('created', 'failed') then
    update public.orders set status = 'pending' where id = p_order;
  end if;
  update public.orders set status = 'paid', paid_at = now() where id = p_order;

  if v_order.total_paise > 0 then
    v_same_state := v_order.seller ->> 'state' = v_order.buyer_state;
    insert into public.invoices (order_id, number, seller, buyer, lines, tax_rate_bps, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise)
    select p_order, app.next_number(app.commerce('invoice_prefix') #>> '{}'), v_order.seller,
      jsonb_build_object('name', v_order.buyer_name, 'state', v_order.buyer_state, 'address', v_order.buyer_address, 'gstin', v_order.buyer_gstin),
      (select jsonb_agg(jsonb_build_object('title', i.title, 'taxable', i.price_paise - i.tax_paise, 'tax', i.tax_paise, 'total', i.price_paise) order by i.title, i.id)
        from public.order_items i where i.order_id = p_order),
      v_order.tax_rate_bps, v_order.total_paise - v_order.tax_paise,
      case when v_same_state then v_order.tax_paise / 2 else 0 end, case when v_same_state then v_order.tax_paise / 2 else 0 end,
      case when v_same_state then 0 else v_order.tax_paise end, v_order.total_paise;
    perform app.post('sale', p_order, jsonb_build_array(
      jsonb_build_object('account', 'gateway', 'debit', v_order.total_paise),
      jsonb_build_object('account', 'course_sales', 'credit', v_order.total_paise - v_order.tax_paise),
      jsonb_build_object('account', 'gst_payable', 'credit', v_order.tax_paise)));
  end if;

  for v_item in select i.*, c.status as course_status, c.deleted_at as course_deleted from public.order_items i join public.courses c on c.id = i.course_id where i.order_id = p_order order by i.id loop
    update public.enrollments set status = 'ended'
    where user_id = v_order.user_id and course_id = v_item.course_id and status = 'active' and expires_at <= now();
    if exists (select 1 from public.enrollments where user_id = v_order.user_id and course_id = v_item.course_id and status = 'active')
       or v_item.course_status <> 'published' or v_item.course_deleted is not null then
      -- Money arrived for something that cannot be given. A person decides, and nothing is hidden.
      if v_item.price_paise > 0 then
        insert into public.refunds (order_id, order_item_id, amount_paise, reason)
        values (p_order, v_item.id, v_item.price_paise, 'Automatic: this course was already owned or no longer on sale when the payment arrived.');
        v_refunds := v_refunds + 1;
      end if;
    else
      insert into public.enrollments (user_id, course_id, version_id, source_order_item_id, expires_at)
      values (v_order.user_id, v_item.course_id, v_item.version_id, v_item.id, now() + make_interval(days => v_item.validity_days));
    end if;
  end loop;

  perform public.record_audit(null, 'order.paid', 'orders', p_order, null, jsonb_build_object('number', v_order.number, 'total', v_order.total_paise), null, null);
  insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'order_paid', 'orderId', p_order, 'userId', v_order.user_id));
  if v_refunds > 0 then
    insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'refund_requested', 'orderId', p_order, 'permission', 'order.refund'));
  end if;
end $$;

-- Prices come from the database. p_seen_total is what the buyer saw, and a different total stops the order.
create function public.create_order(p_user uuid, p_courses uuid[], p_seen_total bigint, p_billing jsonb, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_total bigint;
  v_count integer;
  v_rate integer := 0;
  v_seller jsonb;
  v_same_state boolean := false;
  v_state text := p_billing ->> 'state';
begin
  perform pg_advisory_xact_lock(hashtext('buying:' || p_user));
  if not exists (select 1 from public.profiles where user_id = p_user and state = 'active' and deleted_at is null) then
    raise exception 'FORBIDDEN: Your account cannot buy courses now. Contact support if you need help.';
  end if;
  if coalesce(cardinality(p_courses), 0) not between 1 and 10 or cardinality(p_courses) <> (select count(distinct c) from unnest(p_courses) c) then
    raise exception 'VALIDATION_FAILED: Choose 1 to 10 different courses.';
  end if;
  if app.must_accept(p_user, 'terms') or app.must_accept(p_user, 'privacy') then
    raise exception 'CONSENT_REQUIRED: Please accept our terms and privacy notice at the top of the page first.';
  end if;
  select count(*), sum(v.price_paise) into v_count, v_total from public.courses c join public.course_versions v on v.id = c.published_version_id
  where c.id = any (p_courses) and c.status = 'published' and c.deleted_at is null;
  if v_count <> cardinality(p_courses) then
    raise exception 'NOT_FOUND: A course in your cart is no longer on sale. Go back to your cart and remove it.';
  end if;
  if exists (select 1 from public.courses where id = any (p_courses) and creator_id = p_user) then
    raise exception 'ALREADY_OWNED: You cannot buy your own course.';
  end if;
  if exists (select 1 from public.enrollments where user_id = p_user and course_id = any (p_courses) and status = 'active' and (expires_at is null or expires_at > now())) then
    raise exception 'ALREADY_OWNED: You already have a course in this cart. Remove it, then try again.';
  end if;
  if p_seen_total is distinct from v_total then
    raise exception 'INVALID_STATE: The price has changed. Check the new total, then try again.';
  end if;

  if v_total > 0 then
    if not app.payments_open() then
      raise exception 'FEATURE_DISABLED: Payments are closed for now. Please try again later.';
    end if;
    if char_length(btrim(coalesce(p_billing ->> 'name', ''))) not between 2 and 100 or not app.valid_state(v_state) then
      raise exception 'VALIDATION_FAILED: Give the name and state for the invoice.';
    end if;
    if p_billing ->> 'gstin' is not null and (not app.valid_gstin(p_billing ->> 'gstin') or left(p_billing ->> 'gstin', 2) <> v_state) then
      raise exception 'VALIDATION_FAILED: Check the GSTIN. It must be correct and belong to the state you chose.';
    end if;
    if char_length(btrim(coalesce(p_billing ->> 'address', ''))) not between 10 and 300 and (p_billing ->> 'gstin' is not null or p_billing ->> 'address' is not null) then
      raise exception 'VALIDATION_FAILED: Give an address of 10 to 300 characters. It is needed with a GSTIN.';
    end if;
    v_rate := (app.commerce('tax_rate_bps') #>> '{}')::integer;
    v_seller := app.commerce('seller');
    v_same_state := v_seller ->> 'state' = v_state;
  end if;

  insert into public.orders (user_id, subtotal_paise, tax_paise, total_paise, tax_rate_bps, seller, buyer_name, buyer_state, buyer_address, buyer_gstin, expires_at)
  select p_user, v_total, coalesce(sum(app.tax_inside(v.price_paise, v_rate, v_same_state)), 0), v_total, v_rate, v_seller,
    case when v_total > 0 then btrim(p_billing ->> 'name') end, case when v_total > 0 then v_state end,
    case when v_total > 0 then btrim(p_billing ->> 'address') end, case when v_total > 0 then p_billing ->> 'gstin' end,
    now() + make_interval(hours => (app.commerce('order_hours') #>> '{}')::integer)
  from public.courses c join public.course_versions v on v.id = c.published_version_id where c.id = any (p_courses)
  returning * into v_order;
  insert into public.order_items (order_id, course_id, version_id, title, price_paise, tax_paise, validity_days)
  select v_order.id, c.id, v.id, v.title, v.price_paise, app.tax_inside(v.price_paise, v_rate, v_same_state), v.validity_days
  from public.courses c join public.course_versions v on v.id = c.published_version_id where c.id = any (p_courses);
  perform public.record_audit(p_user, 'order.created', 'orders', v_order.id, null, jsonb_build_object('number', v_order.number, 'total', v_total), p_ip, p_request_id);
  if v_total = 0 then
    perform app.complete_order(v_order.id);
  end if;
  return (select jsonb_build_object('orderId', o.id, 'number', o.number, 'status', o.status, 'totalPaise', o.total_paise, 'taxPaise', o.tax_paise,
    'lines', (select jsonb_agg(jsonb_build_object('title', i.title, 'pricePaise', i.price_paise) order by i.title) from public.order_items i where i.order_id = o.id))
    from public.orders o where o.id = v_order.id);
end $$;

create function public.attach_provider_order(p_order uuid, p_provider_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set provider_order_id = p_provider_id, status = 'pending' where id = p_order and status = 'created';
  if not found then
    raise exception 'INVALID_STATE: This order has already been started.';
  end if;
end $$;

-- The buyer's own order, for checking the answer that came back through the browser.
create function public.order_to_verify(p_user uuid, p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order and user_id = p_user and provider_order_id is not null;
  if v_order.id is null then
    raise exception 'NOT_FOUND: We could not find this order.';
  end if;
  return jsonb_build_object('providerOrderId', v_order.provider_order_id, 'status', v_order.status);
end $$;

create function app.payment_alert(p_order uuid, p_what text, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.record_audit(null, 'payment.attention', 'orders', p_order, null, jsonb_build_object('what', p_what, 'reference', p_ref), null, null);
  insert into public.jobs (kind, payload) values ('notify_payment_alert', jsonb_build_object('what', p_what, 'reference', p_ref, 'permission', 'order.refund'));
end $$;

-- p_event is empty when the payment was read by us and not sent to us. Safe to call any number of times.
create function public.record_payment(p_event jsonb, p_provider_order text, p_payment text, p_captured boolean, p_amount bigint, p_currency text, p_fee bigint, p_error text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_payment public.payments;
  v_outcome text;
begin
  select * into v_order from public.orders where provider_order_id = p_provider_order for update;
  if p_event is not null then
    insert into public.payment_events (provider_event_id, payload_hash, event, order_id, outcome)
    values (p_event ->> 'id', p_event ->> 'hash', p_event ->> 'name', v_order.id, 'received') on conflict (provider_event_id) do nothing;
    if not found then
      return 'duplicate';
    end if;
  end if;

  select * into v_payment from public.payments where provider_id = p_payment;
  if v_order.id is null then
    v_outcome := 'not_ours';
  elsif v_payment.status = 'captured' then
    v_outcome := 'known';
  elsif p_captured and (p_amount <> v_order.total_paise or p_currency <> 'INR') then
    v_outcome := 'wrong_amount';
    perform app.payment_alert(v_order.id, 'a payment with the wrong amount', v_order.number) where not exists (
      select 1 from public.audit_logs a where a.entity = 'orders' and a.entity_id = v_order.id and a.action = 'payment.attention');
  elsif p_captured then
    insert into public.payments as p (order_id, provider_id, status, amount_paise, fee_paise) values (v_order.id, p_payment, 'captured', p_amount, p_fee)
    on conflict (provider_id) do update set status = 'captured', amount_paise = excluded.amount_paise, fee_paise = excluded.fee_paise, error_code = null
    returning p.* into v_payment;
    if p_fee > 0 then
      perform app.post('gateway_fee', v_payment.id, jsonb_build_array(jsonb_build_object('account', 'gateway_fees', 'debit', p_fee), jsonb_build_object('account', 'gateway', 'credit', p_fee)));
    end if;
    if v_order.status in ('pending', 'failed', 'expired') then
      update public.orders set payment_id = v_payment.id where id = v_order.id;
      perform app.complete_order(v_order.id);
      v_outcome := 'paid';
    else
      v_outcome := 'paid_twice';
      perform app.payment_alert(v_order.id, 'a second payment', v_order.number);
    end if;
  else
    insert into public.payments (order_id, provider_id, status, amount_paise, error_code) values (v_order.id, p_payment, 'failed', p_amount, left(p_error, 100))
    on conflict (provider_id) do nothing;
    if v_order.status = 'pending' then
      update public.orders set status = 'failed' where id = v_order.id;
    end if;
    v_outcome := 'failed';
  end if;
  if p_event is not null then
    update public.payment_events set outcome = v_outcome where provider_event_id = p_event ->> 'id';
  end if;
  return v_outcome;
end $$;

-- A bank is asked to take a payment back. Won puts the order back; anything else is for a person.
create function public.record_dispute(p_event jsonb, p_payment text, p_state text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  select o.* into v_order from public.orders o join public.payments p on p.order_id = o.id where p.provider_id = p_payment for update of o;
  insert into public.payment_events (provider_event_id, payload_hash, event, order_id, outcome)
  values (p_event ->> 'id', p_event ->> 'hash', p_event ->> 'name', v_order.id, case when v_order.id is null then 'not_ours' else 'dispute' end) on conflict (provider_event_id) do nothing;
  if not found then
    return 'duplicate';
  elsif v_order.id is null then
    return 'not_ours';
  end if;
  if p_state = 'created' and v_order.status = 'paid' then
    update public.orders set status = 'disputed' where id = v_order.id;
  elsif p_state = 'won' and v_order.status = 'disputed' then
    update public.orders set status = 'paid' where id = v_order.id;
  end if;
  perform app.payment_alert(v_order.id, 'a bank dispute (' || p_state || ')', v_order.number);
  return 'dispute';
end $$;

create function public.request_refund(p_user uuid, p_order uuid, p_item uuid, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_item public.order_items;
  v_days integer := (app.commerce('refund_days') #>> '{}')::integer;
  v_id uuid;
begin
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Tell us why in 10 to 500 characters.';
  end if;
  select * into v_order from public.orders where id = p_order and user_id = p_user for update;
  select * into v_item from public.order_items where id = p_item and order_id = v_order.id;
  if v_item.id is null then
    raise exception 'NOT_FOUND: We could not find this order.';
  end if;
  if v_order.status not in ('paid', 'part_refunded') or v_item.price_paise = 0 then
    raise exception 'INVALID_STATE: There is nothing to refund on this order.';
  end if;
  if v_order.paid_at + make_interval(days => v_days) <= now() then
    raise exception 'INVALID_STATE: Refunds can be asked for within % days of paying.', v_days;
  end if;
  if exists (select 1 from public.refunds where order_item_id = p_item) then
    raise exception 'INVALID_STATE: A refund was already asked for. Contact support if you need help.';
  end if;
  insert into public.refunds (order_id, order_item_id, amount_paise, reason, requested_by)
  values (p_order, p_item, v_item.price_paise, btrim(p_reason), p_user) returning id into v_id;
  perform public.record_audit(p_user, 'refund.requested', 'refunds', v_id, null, jsonb_build_object('order', v_order.number, 'amount', v_item.price_paise), p_ip, p_request_id);
  insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'refund_requested', 'orderId', p_order, 'permission', 'order.refund'));
  return jsonb_build_object('refundId', v_id, 'status', 'requested');
end $$;

-- Razorpay refuses a receipt it has seen, so a lost answer cannot pay twice. A new try after a failure needs a new one.
create function app.refund_receipt(p_refund uuid, p_attempt integer) returns text
language sql immutable set search_path = '' as $$ select replace(p_refund::text, '-', '') || '-' || p_attempt $$;

-- Approving also starts the refund. Approving a failed one tries it again. The caller then asks Razorpay to pay it.
create function public.decide_refund(p_user uuid, p_refund uuid, p_approve boolean, p_reason text, p_ip inet, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_refund public.refunds;
  v_order public.orders;
begin
  perform app.need(p_user, 'order.refund');
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'VALIDATION_FAILED: Give a reason of 10 to 500 characters.';
  end if;
  select * into v_refund from public.refunds where id = p_refund for update;
  if v_refund.id is null then
    raise exception 'NOT_FOUND: This refund was not found.';
  end if;
  select * into v_order from public.orders where id = v_refund.order_id;
  if p_user in (v_order.user_id, v_refund.requested_by) then
    raise exception 'FORBIDDEN: Someone else must decide your own refund.';
  end if;
  if v_refund.status <> 'requested' and not (p_approve and v_refund.status = 'failed') then
    raise exception 'INVALID_STATE: This refund was already decided. Reload the page.';
  end if;
  if p_approve then
    if v_order.status = 'disputed' then
      raise exception 'INVALID_STATE: The bank is deciding about this payment. Wait for its answer, or the buyer could be paid twice.';
    end if;
    if v_refund.status = 'requested' then
      update public.refunds set status = 'approved', approver_id = p_user, decision_reason = btrim(p_reason), decided_at = now() where id = p_refund;
    end if;
    update public.refunds set status = 'processing', provider_id = null, attempts = attempts + 1 where id = p_refund;
  else
    update public.refunds set status = 'rejected', approver_id = p_user, decision_reason = btrim(p_reason), decided_at = now() where id = p_refund;
    insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'refund_rejected', 'orderId', v_order.id, 'userId', v_order.user_id));
  end if;
  perform public.record_audit(p_user, case when not p_approve then 'refund.rejected' when v_refund.status = 'failed' then 'refund.retried' else 'refund.approved' end, 'refunds', p_refund,
    jsonb_build_object('status', v_refund.status), jsonb_build_object('order', v_order.number, 'amount', v_refund.amount_paise, 'reason', btrim(p_reason)), p_ip, p_request_id);
  return jsonb_build_object('refundId', p_refund, 'status', case when p_approve then 'processing' else 'rejected' end, 'amountPaise', v_refund.amount_paise,
    'receipt', app.refund_receipt(p_refund, v_refund.attempts + 1), 'paymentId', (select p.provider_id from public.payments p where p.id = v_order.payment_id));
end $$;

-- Safe to call any number of times, in any order. p_refund is our own number, which Razorpay sends back.
create function public.record_refund(p_event jsonb, p_refund uuid, p_provider_id text, p_state text, p_amount bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_refund public.refunds;
  v_order public.orders;
  v_item public.order_items;
  v_invoice public.invoices;
  v_outcome text;
begin
  select * into v_refund from public.refunds where id = p_refund or provider_id = p_provider_id order by (id = p_refund) desc limit 1;
  select * into v_order from public.orders where id = v_refund.order_id for update;
  select * into v_refund from public.refunds where id = v_refund.id for update;
  if p_event is not null then
    insert into public.payment_events (provider_event_id, payload_hash, event, order_id, outcome)
    values (p_event ->> 'id', p_event ->> 'hash', p_event ->> 'name', v_order.id, 'received') on conflict (provider_event_id) do nothing;
    if not found then
      return 'duplicate';
    end if;
  end if;

  if v_refund.id is null or p_amount <> v_refund.amount_paise then
    -- Made by hand on Razorpay's own site, or changed there.
    v_outcome := 'not_ours';
    if p_event is not null then
      perform app.payment_alert(v_order.id, 'a refund that was not made here', p_provider_id);
    end if;
  elsif v_refund.status = 'completed' then
    v_outcome := 'known';
  elsif v_refund.status not in ('processing', 'failed') then
    v_outcome := 'not_approved';
    perform app.payment_alert(v_order.id, 'a refund nobody approved here', v_order.number);
  elsif p_state = 'processed' then
    if v_refund.status = 'failed' then
      update public.refunds set status = 'processing' where id = v_refund.id;
    end if;
    update public.refunds set status = 'completed', provider_id = p_provider_id, completed_at = now() where id = v_refund.id;
    select * into v_item from public.order_items where id = v_refund.order_item_id;
    select * into v_invoice from public.invoices where order_id = v_order.id;
    insert into public.credit_notes (invoice_id, refund_id, number, title, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise)
    values (v_invoice.id, v_refund.id, app.next_number(app.commerce('credit_note_prefix') #>> '{}'), v_item.title, v_item.price_paise - v_item.tax_paise,
      case when v_invoice.seller ->> 'state' = v_invoice.buyer ->> 'state' then v_item.tax_paise / 2 else 0 end,
      case when v_invoice.seller ->> 'state' = v_invoice.buyer ->> 'state' then v_item.tax_paise / 2 else 0 end,
      case when v_invoice.seller ->> 'state' = v_invoice.buyer ->> 'state' then 0 else v_item.tax_paise end, v_item.price_paise);
    perform app.post('refund', v_refund.id, jsonb_build_array(
      jsonb_build_object('account', 'course_sales', 'debit', v_item.price_paise - v_item.tax_paise),
      jsonb_build_object('account', 'gst_payable', 'debit', v_item.tax_paise), jsonb_build_object('account', 'gateway', 'credit', v_item.price_paise)));
    update public.enrollments set status = 'refunded' where source_order_item_id = v_item.id and status = 'active';
    update public.orders o set status = case when o.total_paise = (select sum(r.amount_paise) from public.refunds r where r.order_id = o.id and r.status = 'completed')
      then 'refunded' else 'part_refunded' end::public.order_status where o.id = v_order.id;
    perform public.record_audit(null, 'refund.completed', 'refunds', v_refund.id, null, jsonb_build_object('order', v_order.number, 'amount', v_refund.amount_paise), null, null);
    insert into public.jobs (kind, payload) values ('notify_order', jsonb_build_object('event', 'refund_completed', 'orderId', v_order.id, 'userId', v_order.user_id));
    v_outcome := 'completed';
  elsif p_state = 'failed' then
    v_outcome := 'failed';
    if v_refund.status = 'processing' and (v_refund.provider_id is null or p_provider_id is null or v_refund.provider_id = p_provider_id) then
      update public.refunds set status = 'failed', provider_id = coalesce(p_provider_id, provider_id) where id = v_refund.id;
      perform app.payment_alert(v_order.id, 'a refund that failed', v_order.number);
    end if;
  else
    v_outcome := 'waiting';
    update public.refunds set provider_id = p_provider_id where id = v_refund.id and status = 'processing';
  end if;
  if p_event is not null then
    update public.payment_events set outcome = v_outcome where provider_event_id = p_event ->> 'id';
  end if;
  return v_outcome;
end $$;

-- What to ask Razorpay about: orders for 3 days, in case its message never came, and refunds on their way.
create function public.payments_to_check(p_limit integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('orderId', o.id, 'providerOrderId', o.provider_order_id)), '[]') from (
      select * from public.orders where status in ('pending', 'failed', 'expired') and provider_order_id is not null
        and created_at between now() - interval '3 days 1 hour' and now() - interval '5 minutes' order by checked_at nulls first, created_at limit p_limit) o),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('refundId', r.id, 'amountPaise', r.amount_paise, 'receipt', app.refund_receipt(r.id, r.attempts), 'paymentId',
        (select p.provider_id from public.payments p join public.orders o on o.payment_id = p.id where o.id = r.order_id))), '[]') from (
      select * from public.refunds where status = 'processing' and updated_at < now() - interval '5 minutes' order by updated_at limit p_limit) r))
$$;
-- Called after asking, so an order never expires while its payment is still unknown.
create function public.order_checked(p_order uuid) returns void
language sql security definer set search_path = '' as $$
  update public.orders set checked_at = now(), status = case when status = 'pending' and expires_at <= now() then 'expired' else status end where id = p_order
$$;

-- As for emails: the address and secret live in Supabase Vault, and until both are there nothing is called.
create function app.call_payment_checker() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'payment_checker_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'payment_checker_secret');
  v_time text := floor(extract(epoch from clock_timestamp()))::bigint::text;
begin
  if v_url is null or v_secret is null or public.payments_to_check(1) = '{"orders": [], "refunds": []}' then
    return false;
  end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 60000, headers := jsonb_build_object(
    'Content-Type', 'application/json', 'x-sender-timestamp', v_time,
    'x-sender-signature', encode(extensions.hmac('reconcile-payments:' || v_time, v_secret, 'sha256'), 'hex')));
  return true;
end $$;
select cron.schedule('reconcile-payments', '*/15 * * * *', 'select app.call_payment_checker()');

grant execute on function public.create_order(uuid, uuid[], bigint, jsonb, inet, uuid), public.attach_provider_order(uuid, text), public.order_to_verify(uuid, uuid),
  public.record_payment(jsonb, text, text, boolean, bigint, text, bigint, text), public.record_dispute(jsonb, text, text),
  public.request_refund(uuid, uuid, uuid, text, inet, uuid), public.decide_refund(uuid, uuid, boolean, text, inet, uuid),
  public.record_refund(jsonb, uuid, text, text, bigint), public.payments_to_check(integer), public.order_checked(uuid) to service_role;

insert into public.templates (event, channel, category, title, body, path, variables)
select e.event, c.channel, 'security', e.title, e.body, e.path, e.variables
from (values
  ('order_paid', 'Your order {number} is complete', 'We received {total}. Your courses are ready. Open Orders to see them and your invoice.', '/learn/orders', array['number', 'total']),
  ('refund_requested', 'A refund is waiting on order {number}', 'Open Refunds to decide it.', '/admin/refunds', array['number', 'total']),
  ('refund_rejected', 'Your refund request for order {number}', 'We could not accept this request. Open Orders to read why.', '/learn/orders', array['number', 'total']),
  ('refund_completed', 'Your refund for order {number} was sent', 'Razorpay has sent the money back. Your bank decides when it shows. Open Orders to see the credit note.', '/learn/orders', array['number', 'total']),
  ('payment_alert', 'A payment needs attention: {reference}', 'We found {what}. Check it in Refunds and in the Razorpay dashboard.', '/admin/refunds', array['reference', 'what'])
) as e (event, title, body, path, variables)
cross join (values ('in_app'::public.notification_channel), ('email')) as c (channel);

create function app.rupees(p_paise bigint) returns text
language sql immutable set search_path = '' as $$ select 'Rs ' || to_char(p_paise / 100.0, 'FM99G99G99G99G990D00') $$;

-- As in P21a, with the messages about orders and payments.
create or replace function app.run_notice_job(p_job public.jobs) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := coalesce(p_job.payload ->> 'eventKey', p_job.id::text);
  v_user uuid := (p_job.payload ->> 'userId')::uuid;
  v_right text := p_job.payload ->> 'permission';
  v_event text;
  v_values jsonb;
  v_address text;
begin
  case p_job.kind
    when 'notify_role_changed' then
      v_event := case p_job.payload ->> 'change' when 'assigned' then 'role_assigned' when 'revoked' then 'role_revoked' when 'rights' then 'role_rights_changed' end;
      v_values := (select jsonb_build_object('role', name) from public.roles where id = (p_job.payload ->> 'roleId')::uuid);
      if v_event = 'role_rights_changed' then
        perform app.notify(v_key, v_event, v_values, ur.user_id) from public.user_roles ur
        where ur.role_id = (p_job.payload ->> 'roleId')::uuid and (ur.expires_at is null or ur.expires_at > now());
        return;
      end if;
    when 'notify_content_report' then
      v_event := 'content_report';
      v_values := (select jsonb_build_object('reference', reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid);
    when 'notify_data_request' then
      v_event := 'data_request';
      v_values := (select jsonb_build_object('due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_incident' then
      v_event := 'incident';
      v_values := (select jsonb_build_object('due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid);
    when 'notify_legal_overdue' then
      v_event := 'legal_overdue';
      v_values := case
        when p_job.payload ? 'reportId' then (select jsonb_build_object('item', 'Report ' || reference, 'due', app.india_time(clock_due_at)) from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid)
        when p_job.payload ? 'requestId' then (select jsonb_build_object('item', 'A data request', 'due', app.india_time(due_at)) from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid)
        else (select jsonb_build_object('item', 'The CERT-In report of an incident', 'due', app.india_time(report_due_at)) from public.incidents where id = (p_job.payload ->> 'incidentId')::uuid) end;
    when 'notify_data_request_decided' then
      v_event := 'data_request_decided';
      v_values := (select jsonb_build_object('status', case status when 'in_progress' then 'being worked on' when 'completed' then 'done' else 'refused' end)
        from public.data_requests where id = (p_job.payload ->> 'requestId')::uuid);
    when 'notify_report_decided' then
      v_event := 'report_decided';
      select contact_email, jsonb_build_object('reference', reference, 'decision', case p_job.payload ->> 'status'
        when 'removed' then 'The content was removed.' when 'rejected' then 'The content stays, because we found no reason to remove it.' when 'appealed' then 'It is being looked at again.' end)
      into v_address, v_values from public.takedown_reports where id = (p_job.payload ->> 'reportId')::uuid;
    when 'notify_course_decided' then
      -- The decision saved together with this job, even if there has been another one since.
      select case r.decision when 'approved' then 'course_approved' else 'course_changes' end, jsonb_build_object('course', v.title) into v_event, v_values
      from public.course_reviews_admin r join public.course_versions v on v.id = r.version_id
      where r.version_id = (p_job.payload ->> 'versionId')::uuid and r.created_at = p_job.created_at;
    when 'notify_course_unpublished' then
      v_event := 'course_unpublished';
      v_values := (select jsonb_build_object('course', title) from public.course_versions where id = (p_job.payload ->> 'versionId')::uuid);
    when 'notify_ticket' then
      v_event := p_job.payload ->> 'event';
      -- With nobody named it goes to the person who wrote the ticket, by email only if they have no account.
      if v_right is null and v_user is null then
        select user_id, contact_email into v_user, v_address from public.tickets where id = (p_job.payload ->> 'ticketId')::uuid;
        v_event := v_event || case when v_user is null then '_visitor' else '' end;
      end if;
      v_values := (select jsonb_build_object('number', t.number,
          'due', app.india_time(case when p_job.payload ->> 'clock' = 'acknowledge' then t.ack_due_at else t.resolve_due_at end),
          'message', (select m.body from public.ticket_messages m where m.id = (p_job.payload ->> 'messageId')::uuid and not m.is_internal))
        from public.tickets t where t.id = (p_job.payload ->> 'ticketId')::uuid);
    when 'notify_order' then
      v_event := p_job.payload ->> 'event';
      v_values := (select jsonb_build_object('number', number, 'total', app.rupees(total_paise)) from public.orders where id = (p_job.payload ->> 'orderId')::uuid);
    when 'notify_payment_alert' then
      v_event := 'payment_alert';
      v_values := jsonb_build_object('reference', p_job.payload ->> 'reference', 'what', p_job.payload ->> 'what');
    else
      raise exception 'Nothing handles the job %', p_job.kind;
  end case;

  if v_event is null or v_values is null then
    raise exception 'The record for % was not found', p_job.kind;
  elsif v_right is not null then
    perform app.notify(v_key, v_event, v_values, person) from app.people_with(v_right) person;
  elsif v_user is not null or v_address is not null then
    perform app.notify(v_key, v_event, v_values, v_user, v_address);
  else
    raise exception 'The job % names nobody', p_job.kind;
  end if;
end $$;

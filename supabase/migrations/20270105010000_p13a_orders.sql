-- P13a part 1: settings, orders, payments, enrolments, invoices, refunds and the ledger. See docs/design/P13a.md.

insert into public.feature_flags (key, enabled) values ('payments', false);

create function app.valid_gstin(p_value text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v_letters constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_sum integer := 0;
  v_part integer;
begin
  if p_value is null or p_value !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' then
    return false;
  end if;
  for i in 1..14 loop
    v_part := (strpos(v_letters, substr(p_value, i, 1)) - 1) * case when i % 2 = 0 then 2 else 1 end;
    v_sum := v_sum + v_part / 36 + v_part % 36;
  end loop;
  return substr(v_letters, (36 - v_sum % 36) % 36 + 1, 1) = substr(p_value, 15, 1);
end $$;

-- The state codes used on GST invoices.
create function app.valid_state(p_code text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_code ~ '^[0-9]{2}$' and (p_code::integer between 1 and 24 or p_code::integer in (26, 27, 97) or p_code::integer between 29 and 38), false)
$$;

-- Wrong money settings are refused here, whoever writes them.
create function app.check_commerce_setting() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_number numeric := case when jsonb_typeof(new.value) = 'number' then (new.value #>> '{}')::numeric end;
  v_ok boolean;
begin
  v_ok := case new.key
    when 'commerce.refund_days' then v_number between 0 and 365 and v_number % 1 = 0
    when 'commerce.refund_max_watched_percent' then v_number between 0 and 100 and v_number % 1 = 0
    when 'commerce.order_hours' then v_number between 1 and 72 and v_number % 1 = 0
    when 'commerce.tax_rate_bps' then new.value = 'null' or (v_number between 0 and 2800 and v_number % 1 = 0)
    when 'commerce.invoice_prefix' then new.value #>> '{}' ~ '^[A-Z]{1,3}$'
    when 'commerce.credit_note_prefix' then new.value #>> '{}' ~ '^[A-Z]{1,3}$'
    when 'commerce.seller' then new.value = 'null' or (
      char_length(btrim(new.value ->> 'name')) between 2 and 200 and char_length(btrim(new.value ->> 'address')) between 10 and 300
      and app.valid_state(new.value ->> 'state')
      and (new.value ->> 'gstin' is null or (app.valid_gstin(new.value ->> 'gstin') and left(new.value ->> 'gstin', 2) = new.value ->> 'state'
        and new.value ->> 'sac' ~ '^[0-9]{6}$')))
    else false end;
  if not coalesce(v_ok, false) then
    raise exception 'VALIDATION_FAILED: This value does not fit the setting %.', new.key using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger settings_commerce before insert or update on public.settings for each row when (new.key like 'commerce.%') execute function app.check_commerce_setting();

-- Seller and tax rate stay empty until the owner gives them. Paid orders are refused until then.
insert into public.settings (key, value) values
  ('commerce.refund_days', '30'), ('commerce.refund_max_watched_percent', '30'), ('commerce.order_hours', '24'),
  ('commerce.seller', 'null'), ('commerce.tax_rate_bps', 'null'), ('commerce.invoice_prefix', '"OLA"'), ('commerce.credit_note_prefix', '"OLC"');

create function app.commerce(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select s.value from public.settings s where s.key = 'commerce.' || p_key $$;

create function app.payments_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.flag_on('payments') and coalesce(app.commerce('seller') <> 'null' and app.commerce('tax_rate_bps') <> 'null'
    and (app.commerce('tax_rate_bps') = '0' or app.commerce('seller') ->> 'gstin' is not null), false)
$$;
-- What a buyer may know before paying.
create function public.commerce_details() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('open', app.payments_open(), 'refundDays', app.commerce('refund_days'), 'refundMaxWatched', app.commerce('refund_max_watched_percent'))
$$;
grant execute on function public.commerce_details() to anon, authenticated;

create type public.order_status as enum ('created', 'pending', 'paid', 'failed', 'expired', 'part_refunded', 'refunded', 'disputed');
create type public.payment_status as enum ('captured', 'failed');
create type public.refund_status as enum ('requested', 'approved', 'rejected', 'processing', 'completed', 'failed');
create type public.enrollment_status as enum ('active', 'ended', 'refunded');

create sequence app.order_numbers;
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'OLA-O-' || lpad(nextval('app.order_numbers')::text, 6, '0'),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  status public.order_status not null default 'created',
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise between 0 and subtotal_paise),
  tax_paise bigint not null check (tax_paise >= 0),
  total_paise bigint not null check (total_paise = subtotal_paise - discount_paise),
  tax_rate_bps integer not null check (tax_rate_bps between 0 and 2800),
  seller jsonb,
  buyer_name text check (char_length(buyer_name) between 2 and 100),
  buyer_state text check (buyer_state is null or app.valid_state(buyer_state)),
  buyer_address text check (char_length(buyer_address) between 10 and 300),
  buyer_gstin text check (buyer_gstin is null or (app.valid_gstin(buyer_gstin) and left(buyer_gstin, 2) = buyer_state and buyer_address is not null)),
  provider_order_id text unique check (char_length(provider_order_id) between 5 and 100),
  expires_at timestamptz not null,
  checked_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_tax_inside_total check (tax_paise <= total_paise),
  constraint orders_paid_has_buyer check (total_paise = 0 or (seller is not null and buyer_name is not null and buyer_state is not null))
);
comment on column public.orders.subtotal_paise is 'Prices include tax. tax_paise is the part of total_paise that is tax';
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_to_check_idx on public.orders (checked_at nulls first) where status in ('pending', 'failed', 'expired');

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  course_id uuid not null references public.courses (id) on delete restrict,
  version_id uuid not null references public.course_versions (id) on delete restrict,
  title text not null,
  price_paise bigint not null check (price_paise >= 0),
  tax_paise bigint not null check (tax_paise between 0 and price_paise),
  validity_days integer check (validity_days between 1 and 3650),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, course_id)
);
create index order_items_course_idx on public.order_items (course_id);
create index order_items_version_idx on public.order_items (version_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider_id text not null unique check (char_length(provider_id) between 5 and 100),
  status public.payment_status not null,
  amount_paise bigint not null check (amount_paise > 0),
  fee_paise bigint check (fee_paise between 0 and amount_paise),
  error_code text check (char_length(error_code) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
-- The payment that paid the order. Refunds go back to this one.
alter table public.orders add column payment_id uuid references public.payments (id) on delete restrict;
create index orders_payment_idx on public.orders (payment_id);

-- Every event from Razorpay, once. Names, emails and card details in the event are not kept.
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique check (char_length(provider_event_id) between 5 and 100),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  event text not null check (char_length(event) <= 100),
  order_id uuid references public.orders (id) on delete restrict,
  outcome text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_events_order_idx on public.payment_events (order_id);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete restrict,
  course_id uuid not null references public.courses (id) on delete restrict,
  version_id uuid not null references public.course_versions (id) on delete restrict,
  source_order_item_id uuid not null unique references public.order_items (id) on delete restrict,
  status public.enrollment_status not null default 'active',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.enrollments.expires_at is 'Empty means lifetime access';
create unique index enrollments_one_active on public.enrollments (user_id, course_id) where status = 'active';
create index enrollments_course_idx on public.enrollments (course_id);
create index enrollments_version_idx on public.enrollments (version_id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  status public.refund_status not null default 'requested',
  reason text not null check (char_length(reason) between 10 and 500),
  requested_by uuid references public.profiles (user_id) on delete restrict,
  approver_id uuid references public.profiles (user_id) on delete restrict,
  decision_reason text check (char_length(decision_reason) between 10 and 500),
  decided_at timestamptz,
  provider_id text unique check (char_length(provider_id) between 5 and 100),
  attempts integer not null default 0 check (attempts >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint refunds_not_own check (approver_id <> requested_by)
);
comment on column public.refunds.requested_by is 'Empty when the system asked, for example after a second payment for the same course';
create unique index refunds_one_for_item on public.refunds (order_item_id) where status <> 'rejected';
create index refunds_item_idx on public.refunds (order_item_id);
create index refunds_order_idx on public.refunds (order_id);
create index refunds_requested_by_idx on public.refunds (requested_by);
create index refunds_approver_idx on public.refunds (approver_id);
create index refunds_status_idx on public.refunds (status, created_at);

-- Numbers without gaps. The row stays locked until the invoice is saved, so a failure gives the number back.
create table public.number_series (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  last_number integer not null check (last_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create function app.next_number(p_prefix text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_start integer := extract(year from (now() at time zone 'Asia/Kolkata') - interval '3 months')::integer;
  v_key text := p_prefix || '/' || lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');
  v_number integer;
begin
  insert into public.number_series as s (key, last_number) values (v_key, 1)
  on conflict (key) do update set last_number = s.last_number + 1 returning last_number into v_number;
  return v_key || '/' || lpad(v_number::text, greatest(6, length(v_number::text)), '0');
end $$;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  number text not null unique,
  seller jsonb not null,
  buyer jsonb not null,
  lines jsonb not null,
  tax_rate_bps integer not null,
  taxable_paise bigint not null,
  cgst_paise bigint not null default 0,
  sgst_paise bigint not null default 0,
  igst_paise bigint not null default 0,
  total_paise bigint not null check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  refund_id uuid not null unique references public.refunds (id) on delete restrict,
  number text not null unique,
  title text not null,
  taxable_paise bigint not null,
  cgst_paise bigint not null default 0,
  sgst_paise bigint not null default 0,
  igst_paise bigint not null default 0,
  total_paise bigint not null check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index credit_notes_invoice_idx on public.credit_notes (invoice_id);

create type public.ledger_kind as enum ('asset', 'liability', 'income', 'expense');
create table public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]{3,50}$'),
  kind public.ledger_kind not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.ledger_accounts (code, kind) values ('gateway', 'asset'), ('course_sales', 'income'), ('gst_payable', 'liability'), ('gateway_fees', 'expense');
create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  ref_type text not null check (ref_type in ('sale', 'gateway_fee', 'refund')),
  ref_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ref_type, ref_id)
);
create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.ledger_transactions (id) on delete restrict,
  account_id uuid not null references public.ledger_accounts (id) on delete restrict,
  debit_paise bigint not null default 0 check (debit_paise >= 0),
  credit_paise bigint not null default 0 check (credit_paise >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ledger_entries_one_side check ((debit_paise > 0) <> (credit_paise > 0))
);
create index ledger_entries_transaction_idx on public.ledger_entries (transaction_id);
create index ledger_entries_account_idx on public.ledger_entries (account_id);

create function app.check_ledger_balance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_transaction uuid := case tg_table_name when 'ledger_entries' then (to_jsonb(new) ->> 'transaction_id')::uuid else new.id end;
begin
  if (select count(*) < 2 or sum(debit_paise) <> sum(credit_paise) from public.ledger_entries where transaction_id = v_transaction) then
    raise exception 'Ledger transaction % does not balance', v_transaction;
  end if;
  return null;
end $$;
create constraint trigger ledger_entries_balance after insert on public.ledger_entries deferrable initially deferred for each row execute function app.check_ledger_balance();
create constraint trigger ledger_transactions_balance after insert on public.ledger_transactions deferrable initially deferred for each row execute function app.check_ledger_balance();

do $$
declare
  v_table text;
begin
  foreach v_table in array array['orders', 'order_items', 'payments', 'payment_events', 'enrollments', 'refunds', 'number_series', 'ledger_accounts'] loop
    execute format('create trigger %1$s_updated_at before update on public.%1$s for each row execute function app.set_updated_at()', v_table);
  end loop;
  -- Written once. A mistake is corrected with a new record, never by changing an old one.
  foreach v_table in array array['invoices', 'credit_notes', 'ledger_transactions', 'ledger_entries'] loop
    execute format('create trigger %1$s_insert_only before update or delete on public.%1$s for each row execute function app.reject_change()', v_table);
    execute format('create trigger %1$s_no_truncate before truncate on public.%1$s for each statement execute function app.reject_change()', v_table);
  end loop;
  foreach v_table in array array['orders', 'order_items', 'payments', 'payment_events', 'enrollments', 'refunds', 'number_series', 'invoices', 'credit_notes',
    'ledger_accounts', 'ledger_transactions', 'ledger_entries'] loop
    execute format('alter table public.%s enable row level security', v_table);
    -- Only the functions of this task write here, so the server key alone cannot make or change a payment.
    execute format('revoke all on public.%s from anon, authenticated, service_role', v_table);
    if v_table <> 'number_series' then
      execute format('grant select on public.%s to authenticated', v_table);
    end if;
  end loop;
end $$;

create trigger orders_status before insert or update of status on public.orders for each row execute function app.enforce_transition('status', 'created', '{
  "created": ["pending"],
  "pending": ["paid", "failed", "expired"],
  "failed": ["pending"],
  "expired": ["paid"],
  "paid": ["part_refunded", "refunded", "disputed"],
  "part_refunded": ["refunded"],
  "disputed": ["paid", "refunded"]
}');
create trigger refunds_status before insert or update of status on public.refunds for each row execute function app.enforce_transition('status', 'requested', '{
  "requested": ["approved", "rejected"],
  "approved": ["processing"],
  "processing": ["completed", "failed"],
  "failed": ["processing"]
}');
create trigger enrollments_status before insert or update of status on public.enrollments for each row execute function app.enforce_transition('status', 'active', '{
  "active": ["ended", "refunded"]
}');

create function app.can_read_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.user_id = (select auth.uid())) or app.i_can('order.view')
$$;
grant execute on function app.can_read_order(uuid) to authenticated;
create policy orders_read on public.orders for select to authenticated using (user_id = (select auth.uid()) or (select app.i_can('order.view')));
create policy order_items_read on public.order_items for select to authenticated using (app.can_read_order(order_id));
create policy refunds_read on public.refunds for select to authenticated using (app.can_read_order(order_id));
create policy invoices_read on public.invoices for select to authenticated using (app.can_read_order(order_id));
create policy credit_notes_read on public.credit_notes for select to authenticated using (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy enrollments_read on public.enrollments for select to authenticated using (user_id = (select auth.uid()) or (select app.i_can('order.view')));
create policy payments_read on public.payments for select to authenticated using ((select app.i_can('order.view')));
create policy payment_events_read on public.payment_events for select to authenticated using ((select app.i_can('order.view')));
create policy ledger_accounts_read on public.ledger_accounts for select to authenticated using ((select app.i_can('order.view')));
create policy ledger_transactions_read on public.ledger_transactions for select to authenticated using ((select app.i_can('order.view')));
create policy ledger_entries_read on public.ledger_entries for select to authenticated using ((select app.i_can('order.view')));

-- As in P7, and now also what was bought, until it ends or is refunded.
create or replace function public.can_access(p_user uuid, p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    join public.sections s on s.id = l.section_id
    join public.courses c on c.published_version_id = s.version_id
    where l.id = p_lesson and c.status = 'published' and c.deleted_at is null
      and (l.is_preview or exists (
        select 1 from public.enrollments e
        where e.user_id = p_user and e.course_id = c.id and e.status = 'active' and (e.expires_at is null or e.expires_at > now())))
  ) and (p_user is null or exists (
    select 1 from public.profiles p
    where p.user_id = p_user and p.state in ('pending', 'active', 'deletion_requested') and p.deleted_at is null))
$$;

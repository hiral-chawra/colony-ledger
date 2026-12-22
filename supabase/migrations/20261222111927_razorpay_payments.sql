-- Razorpay records extend the existing invoices, payments and ledger tables.
-- No parallel invoice or ledger tables are created.

create unique index if not exists payments_razorpay_payment_id_uidx
  on public.payments (razorpay_payment_id)
  where razorpay_payment_id is not null;

create unique index if not exists invoices_razorpay_payment_id_uidx
  on public.invoices (razorpay_payment_id)
  where razorpay_payment_id is not null;

create unique index if not exists ledger_transactions_payment_id_uidx
  on public.ledger_transactions (payment_id)
  where payment_id is not null;

create table if not exists public.razorpay_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.razorpay_webhook_events enable row level security;
revoke all on public.razorpay_webhook_events from anon, authenticated;
grant select, insert, update, delete on public.razorpay_webhook_events to service_role;

create or replace function public.record_razorpay_payment(
  p_invoice_id bigint,
  p_order_id text,
  p_payment_id text,
  p_signature text,
  p_amount_paise bigint
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices%rowtype;
  v_payment_id bigint;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  if p_amount_paise <= 0 or p_payment_id = '' or p_order_id = '' then
    raise exception 'invalid payment details' using errcode = '22023';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found or v_invoice.razorpay_order_id is distinct from p_order_id then
    raise exception 'invoice/order mismatch' using errcode = '22023';
  end if;
  if round(v_invoice.amount * 100)::bigint <> p_amount_paise then
    raise exception 'payment amount mismatch' using errcode = '22023';
  end if;

  select id into v_payment_id
  from public.payments
  where razorpay_payment_id = p_payment_id;
  if v_payment_id is not null then
    return v_payment_id;
  end if;
  if v_invoice.status = 'paid' then
    raise exception 'invoice already paid' using errcode = '23505';
  end if;

  insert into public.payments (
    colony_id, invoice_id, resident_id, flat_no, month, amount, method,
    reference_no, razorpay_order_id, razorpay_payment_id, verified
  ) values (
    v_invoice.colony_id, v_invoice.id, v_invoice.resident_id,
    v_invoice.flat_no, v_invoice.month, v_invoice.amount, 'razorpay',
    p_payment_id, p_order_id, p_payment_id, true
  ) returning id into v_payment_id;

  update public.invoices
  set status = 'paid', paid_date = current_date, payment_method = 'razorpay',
      reference_no = p_payment_id, razorpay_payment_id = p_payment_id,
      razorpay_signature = p_signature
  where id = v_invoice.id;

  insert into public.ledger_transactions (
    colony_id, transaction_date, type, description, amount, category,
    verified, payment_id
  ) values (
    v_invoice.colony_id, current_date, 'income',
    'Maintenance payment for flat ' || v_invoice.flat_no || ' (' || v_invoice.month || ')',
    v_invoice.amount, 'maintenance', true, v_payment_id
  );

  return v_payment_id;
end;
$$;

revoke all on function public.record_razorpay_payment(bigint, text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.record_razorpay_payment(bigint, text, text, text, bigint) to service_role;

-- Minimal Supabase schema changes for secure Razorpay maintenance invoice payments.
-- Preserves existing tables (colonies, colony_members) and existing localStorage domain data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Maintenance Invoices (minimal server-side anchor for online checkout verification & status sync)
CREATE TABLE IF NOT EXISTS public.maintenance_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colony_id uuid NOT NULL REFERENCES public.colonies(id) ON DELETE CASCADE,
  local_invoice_id bigint NOT NULL,
  flat_no text NOT NULL,
  resident_name text NOT NULL,
  month text NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise >= 100),
  due_date text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue')),
  paid_at timestamptz,
  payment_method text,
  reference_no text,
  razorpay_order_id text,
  razorpay_payment_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT maintenance_invoices_unique_colony_local UNIQUE (colony_id, local_invoice_id, flat_no, month)
);

CREATE INDEX IF NOT EXISTS idx_maintenance_invoices_colony_status
  ON public.maintenance_invoices (colony_id, status);

-- 2. Payments (stores Razorpay order IDs, payment IDs, amounts, timestamps, user/flat/invoice linkage)
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colony_id uuid NOT NULL REFERENCES public.colonies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.maintenance_invoices(id) ON DELETE CASCADE,
  local_invoice_id bigint NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  flat_no text NOT NULL,
  month text NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise >= 100),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text UNIQUE,
  razorpay_signature text,
  method text,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  verified boolean NOT NULL DEFAULT false,
  verified_via text CHECK (verified_via IN ('checkout_verify', 'webhook')),
  failure_reason text,
  paid_at timestamptz,
  notes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_colony_created
  ON public.payments (colony_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_one_paid_per_invoice
  ON public.payments (invoice_id)
  WHERE status = 'paid';

-- 3. Verified Ledger Entries (prevents duplicate ledger posting on duplicate verification/webhook)
CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colony_id uuid NOT NULL REFERENCES public.colonies(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL UNIQUE REFERENCES public.payments(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL UNIQUE REFERENCES public.maintenance_invoices(id) ON DELETE CASCADE,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  type text NOT NULL DEFAULT 'income' CHECK (type IN ('income', 'expense')),
  description text NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  category text NOT NULL DEFAULT 'maintenance',
  verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_colony_date
  ON public.ledger_entries (colony_id, entry_date DESC);

-- 4. Webhook Event Deduplication Log (service-role only)
CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  payload jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row-Level Security
ALTER TABLE public.maintenance_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies: read-only for authorized active colony members; all writes go through Edge Functions (service_role)
DROP POLICY IF EXISTS "Committee and flat resident can read maintenance invoices" ON public.maintenance_invoices;
CREATE POLICY "Committee and flat resident can read maintenance invoices"
  ON public.maintenance_invoices
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.colony_members cm
      WHERE cm.colony_id = maintenance_invoices.colony_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND (
          lower(cm.role) IN ('committee', 'president', 'secretary', 'treasurer')
          OR (
            lower(cm.role) = 'resident'
            AND upper(trim(coalesce(cm.flat_no, ''))) = upper(trim(maintenance_invoices.flat_no))
          )
        )
    )
  );

DROP POLICY IF EXISTS "Committee and owning resident can read payments" ON public.payments;
CREATE POLICY "Committee and owning resident can read payments"
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.colony_members cm
      WHERE cm.colony_id = payments.colony_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND (
          lower(cm.role) IN ('committee', 'president', 'secretary', 'treasurer')
          OR (
            lower(cm.role) = 'resident'
            AND (
              payments.user_id = auth.uid()
              OR upper(trim(coalesce(cm.flat_no, ''))) = upper(trim(payments.flat_no))
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "Non-guard active members can read ledger entries" ON public.ledger_entries;
CREATE POLICY "Non-guard active members can read ledger entries"
  ON public.ledger_entries
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.colony_members cm
      WHERE cm.colony_id = ledger_entries.colony_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND lower(cm.role) IN ('committee', 'president', 'secretary', 'treasurer', 'resident')
    )
  );

-- Atomic, idempotent settlement RPC (callable ONLY by service_role from Edge Functions)
CREATE OR REPLACE FUNCTION public.settle_razorpay_payment(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_razorpay_signature text,
  p_method text,
  p_amount_paise integer,
  p_currency text,
  p_verified_via text,
  p_paid_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_invoice public.maintenance_invoices%ROWTYPE;
  v_ledger_id uuid;
  v_method text;
BEGIN
  IF p_currency IS DISTINCT FROM 'INR' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_CURRENCY', 'error', 'Only INR payments are supported');
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND', 'error', 'Razorpay order record not found');
  END IF;

  SELECT * INTO v_invoice
  FROM public.maintenance_invoices
  WHERE id = v_payment.invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVOICE_NOT_FOUND', 'error', 'Associated invoice not found');
  END IF;

  IF p_amount_paise IS DISTINCT FROM v_payment.amount_paise OR p_amount_paise IS DISTINCT FROM v_invoice.amount_paise THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'AMOUNT_MISMATCH',
      'error', format('Payment amount (%s paise) does not match invoice amount (%s paise)', p_amount_paise, v_invoice.amount_paise)
    );
  END IF;

  -- Idempotent replay for the exact same payment
  IF v_payment.status = 'paid' AND v_payment.razorpay_payment_id = p_razorpay_payment_id THEN
    SELECT id INTO v_ledger_id FROM public.ledger_entries WHERE payment_id = v_payment.id;
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_id', v_payment.id,
      'invoice_id', v_invoice.id,
      'local_invoice_id', v_invoice.local_invoice_id,
      'ledger_entry_id', v_ledger_id,
      'razorpay_order_id', v_payment.razorpay_order_id,
      'razorpay_payment_id', v_payment.razorpay_payment_id,
      'method', v_payment.method,
      'amount_paise', v_payment.amount_paise,
      'paid_at', v_payment.paid_at
    );
  END IF;

  -- Prevent paying an invoice already settled by a different payment
  IF v_invoice.status = 'paid' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_PAID', 'error', 'Invoice is already paid');
  END IF;

  v_method := COALESCE(NULLIF(trim(p_method), ''), 'Online');

  UPDATE public.payments
  SET
    razorpay_payment_id = p_razorpay_payment_id,
    razorpay_signature = COALESCE(NULLIF(trim(p_razorpay_signature), ''), razorpay_signature),
    method = v_method,
    status = 'paid',
    verified = true,
    verified_via = p_verified_via,
    failure_reason = NULL,
    paid_at = COALESCE(p_paid_at, now()),
    updated_at = now()
  WHERE id = v_payment.id
  RETURNING * INTO v_payment;

  UPDATE public.maintenance_invoices
  SET
    status = 'paid',
    paid_at = v_payment.paid_at,
    payment_method = v_method,
    reference_no = p_razorpay_payment_id,
    razorpay_order_id = p_razorpay_order_id,
    razorpay_payment_id = p_razorpay_payment_id,
    updated_at = now()
  WHERE id = v_invoice.id
  RETURNING * INTO v_invoice;

  INSERT INTO public.ledger_entries (
    colony_id,
    payment_id,
    invoice_id,
    entry_date,
    type,
    description,
    amount_paise,
    category,
    verified
  )
  VALUES (
    v_invoice.colony_id,
    v_payment.id,
    v_invoice.id,
    (v_payment.paid_at AT TIME ZONE 'UTC')::date,
    'income',
    format('Maintenance - %s (%s)', v_invoice.flat_no, v_invoice.month),
    v_invoice.amount_paise,
    'maintenance',
    true
  )
  ON CONFLICT (payment_id) DO NOTHING
  RETURNING id INTO v_ledger_id;

  IF v_ledger_id IS NULL THEN
    SELECT id INTO v_ledger_id FROM public.ledger_entries WHERE payment_id = v_payment.id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_id', v_payment.id,
    'invoice_id', v_invoice.id,
    'local_invoice_id', v_invoice.local_invoice_id,
    'ledger_entry_id', v_ledger_id,
    'razorpay_order_id', v_payment.razorpay_order_id,
    'razorpay_payment_id', v_payment.razorpay_payment_id,
    'method', v_payment.method,
    'amount_paise', v_payment.amount_paise,
    'paid_at', v_payment.paid_at
  );
END;
$$;

-- Safe failure recorder (never downgrades an already-paid payment/invoice)
CREATE OR REPLACE FUNCTION public.record_razorpay_payment_failure(
  p_razorpay_order_id text,
  p_razorpay_payment_id text DEFAULT NULL,
  p_failure_reason text DEFAULT 'Payment failed'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
BEGIN
  SELECT * INTO v_payment
  FROM public.payments
  WHERE razorpay_order_id = p_razorpay_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND', 'error', 'Razorpay order record not found');
  END IF;

  IF v_payment.status = 'paid' THEN
    RETURN jsonb_build_object('ok', true, 'ignored_already_paid', true, 'payment_id', v_payment.id);
  END IF;

  UPDATE public.payments
  SET
    razorpay_payment_id = COALESCE(NULLIF(trim(p_razorpay_payment_id), ''), razorpay_payment_id),
    status = 'failed',
    failure_reason = COALESCE(NULLIF(trim(p_failure_reason), ''), 'Payment failed'),
    updated_at = now()
  WHERE id = v_payment.id
  RETURNING * INTO v_payment;

  RETURN jsonb_build_object('ok', true, 'ignored_already_paid', false, 'payment_id', v_payment.id, 'status', v_payment.status);
END;
$$;

REVOKE ALL ON FUNCTION public.settle_razorpay_payment(text, text, text, text, integer, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_razorpay_payment(text, text, text, text, integer, text, text, timestamptz) TO service_role;

REVOKE ALL ON FUNCTION public.record_razorpay_payment_failure(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_payment_failure(text, text, text) TO service_role;

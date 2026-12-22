-- Colony Ledger: Supabase Storage Security Migration
-- Configures private buckets, MIME/size limits, and role-based RLS on storage.objects.

-- 1. Create private buckets with 5 MB limit and strict MIME allowlists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'expense-receipts',
    'expense-receipts',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'colony-documents',
    'colony-documents',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain']
  ),
  (
    'payment-proofs',
    'payment-proofs',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'complaint-media',
    'complaint-media',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'visitor-media',
    'visitor-media',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Helper to resolve normalized application role from JWT metadata
CREATE OR REPLACE FUNCTION public.colony_user_role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    NULLIF(auth.jwt() -> 'user_metadata' ->> 'role', ''),
    'resident'
  );
$$;

-- 3. Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- EXPENSE RECEIPTS (Committee & Treasurer only; Guard & Resident denied)
-- ============================================================================
CREATE POLICY "Committee and Treasurer manage expense-receipts"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'expense-receipts'
  AND public.colony_user_role() IN ('committee', 'treasurer')
)
WITH CHECK (
  bucket_id = 'expense-receipts'
  AND public.colony_user_role() IN ('committee', 'treasurer')
);

-- ============================================================================
-- COLONY DOCUMENTS (Committee & Treasurer write; Residents read-only; Guard denied)
-- ============================================================================
CREATE POLICY "Committee and Treasurer manage colony-documents"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'colony-documents'
  AND public.colony_user_role() IN ('committee', 'treasurer')
)
WITH CHECK (
  bucket_id = 'colony-documents'
  AND public.colony_user_role() IN ('committee', 'treasurer')
);

CREATE POLICY "Residents read colony-documents"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'colony-documents'
  AND public.colony_user_role() = 'resident'
);

-- ============================================================================
-- PAYMENT PROOFS (Residents own-prefix INSERT/SELECT; Committee/Treasurer reconcile; Guard denied)
-- ============================================================================
CREATE POLICY "Residents upload own payment-proofs"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'payment-proofs'
  AND public.colony_user_role() = 'resident'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Residents view own payment-proofs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.colony_user_role() = 'resident'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Committee and Treasurer reconcile payment-proofs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.colony_user_role() IN ('committee', 'treasurer')
);

CREATE POLICY "Committee and Treasurer update payment-proofs"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.colony_user_role() IN ('committee', 'treasurer')
);

-- ============================================================================
-- COMPLAINT MEDIA (Residents own-prefix INSERT/SELECT; Committee/Treasurer view; Guard denied)
-- ============================================================================
CREATE POLICY "Residents upload own complaint-media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'complaint-media'
  AND public.colony_user_role() = 'resident'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Residents view own complaint-media"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'complaint-media'
  AND public.colony_user_role() = 'resident'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Committee and Treasurer view complaint-media"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'complaint-media'
  AND public.colony_user_role() IN ('committee', 'treasurer')
);

-- ============================================================================
-- VISITOR MEDIA (Isolated gate bucket: Guard & Committee only; no access to financial buckets)
-- ============================================================================
CREATE POLICY "Guard and Committee manage visitor-media"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'visitor-media'
  AND public.colony_user_role() IN ('guard', 'committee')
)
WITH CHECK (
  bucket_id = 'visitor-media'
  AND public.colony_user_role() IN ('guard', 'committee')
);

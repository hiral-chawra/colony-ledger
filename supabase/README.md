# Razorpay backend on Supabase

The migration extends the existing `invoices`, `payments`, and `ledger_transactions` tables. It adds webhook event deduplication and the service-role-only `record_razorpay_payment` RPC, which records a captured payment, marks its invoice paid, and creates the matching ledger entry in one transaction.

## Resident signup and exit review

New resident signups submit a pending residency request with a required flat number. Only active committee, president, or secretary memberships can approve or reject it. Rejections count against five attempts per account. The secretary queue appears on `/secretary`, refreshes every 15 seconds, and includes account exit requests.

When an exit request is approved, the former resident's colony membership is suspended and the resident directory entry becomes **Awaiting new owner**. Historical invoices and payment rows remain intact. This removes Colony Ledger access; it does not delete the Supabase Auth identity.

## Edge Functions

- `razorpay-create-order` — requires a signed-in user with an active colony membership matching the invoice flat.
- `razorpay-verify-payment` — checks the Razorpay checkout signature and confirms the captured payment with Razorpay before recording it.
- `razorpay-webhook` — checks the Razorpay webhook signature and handles `payment.captured` events. Configure this URL in the Razorpay dashboard:
  `https://thzdaaonwtumudhupdpo.supabase.co/functions/v1/razorpay-webhook`

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Add the following values in **Supabase Dashboard → Project Settings → Edge Functions → Secrets**. Use Razorpay credentials from the same mode (test or live) as the Razorpay webhook configuration.

```text
RAZORPAY_KEY_ID=<Razorpay key ID>
RAZORPAY_KEY_SECRET=<Razorpay key secret>
RAZORPAY_WEBHOOK_SECRET=<Razorpay webhook secret>
```

Keep all three values server-side. The functions are deployed, but payment requests will return a configuration error until these secrets are set. The app's browser checkout also needs to call `razorpay-create-order` and `razorpay-verify-payment`; that client integration is outside this Supabase backend change.

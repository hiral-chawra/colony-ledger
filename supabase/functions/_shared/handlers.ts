import { canMemberPayInvoice, normalizeFlatNo } from "./auth.ts";
import type { ColonyMembershipRow } from "./auth.ts";
import { handleCors, jsonResponse } from "./cors.ts";
import {
  formatPaymentMethod,
  sha256Hex,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./crypto.ts";

export interface SupabaseLikeError {
  message: string;
  code?: string;
}

export interface SupabaseLikeResult<T = unknown> {
  data: T | null;
  error: SupabaseLikeError | null;
}

export interface SupabaseSelectQuery {
  eq(column: string, value: unknown): SupabaseSelectQuery;
  limit(count: number): SupabaseSelectQuery;
  maybeSingle(): Promise<SupabaseLikeResult<Record<string, unknown> | null>>;
  single(): Promise<SupabaseLikeResult<Record<string, unknown> | null>>;
}

export interface SupabaseInsertResult extends PromiseLike<SupabaseLikeResult<Record<string, unknown>[]>> {
  select(columns: string): {
    single(): Promise<SupabaseLikeResult<Record<string, unknown> | null>>;
  };
}

// Minimal structural interface compatible with @supabase/supabase-js and local test fakes.
export interface SupabaseAdminClient {
  auth: {
    getUser(jwt: string): Promise<{ data: { user: { id: string; email?: string | null } | null }; error: SupabaseLikeError | null }>;
  };
  from(table: string): {
    select(columns: string): SupabaseSelectQuery;
    insert(values: Record<string, unknown> | Record<string, unknown>[]): SupabaseInsertResult;
  };
  rpc(fn: string, params: Record<string, unknown>): Promise<SupabaseLikeResult<Record<string, unknown> | null>>;
}

export interface PaymentEnv {
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
}

export interface HandlerDeps {
  env: PaymentEnv;
  supabaseAdmin: SupabaseAdminClient;
  fetchImpl?: typeof fetch;
}

function buildBasicAuth(keyId: string, keySecret: string): string {
  return `Basic ${btoa(`${keyId}:${keySecret}`)}`;
}

function buildReceipt(localInvoiceId: number, flatNo: string): string {
  const cleanFlat = flatNo.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12) || "FLAT";
  const prefix = `inv_${localInvoiceId}_${cleanFlat}`.slice(0, 28);
  const suffix = Date.now().toString(36).slice(-8);
  return `${prefix}_${suffix}`.slice(0, 40);
}

async function authenticateMember(
  req: Request,
  supabaseAdmin: SupabaseAdminClient,
): Promise<{ user: { id: string; email?: string | null }; membership: ColonyMembershipRow } | Response> {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return jsonResponse({ error: "Authentication required. Please sign in first." }, 401);
  }

  const token = match[1].trim();
  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  if (userError || !userData?.user) {
    return jsonResponse({ error: "Invalid or expired session. Please sign in again." }, 401);
  }

  const { data: membership, error: memberError } = await supabaseAdmin
    .from("colony_members")
    .select("colony_id, role, flat_no, status")
    .eq("user_id", userData.user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (memberError) {
    return jsonResponse({ error: `Membership lookup failed: ${memberError.message}` }, 500);
  }

  if (!membership) {
    return jsonResponse({ error: "No active colony membership found for this account." }, 403);
  }

  return { user: userData.user, membership: membership as ColonyMembershipRow };
}

export async function handleCreateOrderRequest(req: Request, deps: HandlerDeps): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const { razorpayKeyId, razorpayKeySecret } = deps.env;
  if (!razorpayKeyId || !razorpayKeySecret) {
    return jsonResponse({ error: "Razorpay server credentials are not configured." }, 500);
  }

  const authResult = await authenticateMember(req, deps.supabaseAdmin);
  if (authResult instanceof Response) return authResult;
  const { user, membership } = authResult;

  let body: {
    localInvoiceId?: number;
    flatNo?: string;
    residentName?: string;
    month?: string;
    amountInRupees?: number;
    dueDate?: string;
    breakdown?: { item: string; amount: number }[];
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const localInvoiceId = Number(body.localInvoiceId);
  const flatNo = normalizeFlatNo(body.flatNo);
  const residentName = (body.residentName ?? "").trim() || "Resident";
  const month = (body.month ?? "").trim();
  const amountInRupees = Number(body.amountInRupees);

  if (!Number.isInteger(localInvoiceId) || localInvoiceId <= 0) {
    return jsonResponse({ error: "Valid invoice ID is required." }, 400);
  }
  if (!flatNo || !month) {
    return jsonResponse({ error: "Invoice flat number and billing month are required." }, 400);
  }
  if (!Number.isFinite(amountInRupees) || amountInRupees < 1) {
    return jsonResponse({ error: "Invoice amount must be at least ₹1." }, 400);
  }

  const authz = canMemberPayInvoice(membership, flatNo);
  if (!authz.allowed) {
    return jsonResponse({ error: authz.reason ?? "Unauthorized payment attempt." }, 403);
  }

  const requestedAmountPaise = Math.round(amountInRupees * 100);
  if (Array.isArray(body.breakdown) && body.breakdown.length > 0) {
    const breakdownSum = body.breakdown.reduce((sum, item) => sum + Number(item?.amount ?? 0), 0);
    if (Math.round(breakdownSum * 100) !== requestedAmountPaise) {
      return jsonResponse({ error: "Invoice breakdown total does not match payable amount." }, 400);
    }
  }

  // Lookup or create the authoritative invoice anchor in Supabase
  const { data: existingInvoice, error: invoiceLookupError } = await deps.supabaseAdmin
    .from("maintenance_invoices")
    .select("*")
    .eq("colony_id", membership.colony_id)
    .eq("local_invoice_id", localInvoiceId)
    .eq("flat_no", flatNo)
    .eq("month", month)
    .maybeSingle();

  if (invoiceLookupError) {
    return jsonResponse({ error: `Failed to verify invoice record: ${invoiceLookupError.message}` }, 500);
  }

  let invoiceRecord = existingInvoice as {
    id: string;
    amount_paise: number;
    status: string;
  } | null;

  if (invoiceRecord) {
    if (invoiceRecord.status === "paid") {
      return jsonResponse({ error: "This invoice has already been paid." }, 409);
    }
    if (invoiceRecord.amount_paise !== requestedAmountPaise) {
      return jsonResponse(
        {
          error: `Requested amount (₹${(requestedAmountPaise / 100).toFixed(2)}) does not match invoice amount (₹${(invoiceRecord.amount_paise / 100).toFixed(2)}).`,
        },
        400,
      );
    }
  } else {
    const { data: insertedInvoice, error: insertError } = await deps.supabaseAdmin
      .from("maintenance_invoices")
      .insert({
        colony_id: membership.colony_id,
        local_invoice_id: localInvoiceId,
        flat_no: flatNo,
        resident_name: residentName,
        month,
        amount_paise: requestedAmountPaise,
        due_date: body.dueDate ?? null,
        status: "pending",
      })
      .select("*")
      .single();

    if (insertError) {
      // Handle race condition if created concurrently
      if (insertError.code === "23505") {
        const { data: raced } = await deps.supabaseAdmin
          .from("maintenance_invoices")
          .select("*")
          .eq("colony_id", membership.colony_id)
          .eq("local_invoice_id", localInvoiceId)
          .eq("flat_no", flatNo)
          .eq("month", month)
          .maybeSingle();
        invoiceRecord = raced as { id: string; amount_paise: number; status: string } | null;
        if (!invoiceRecord) {
          return jsonResponse({ error: "Could not load invoice record." }, 500);
        }
        if (invoiceRecord.status === "paid") {
          return jsonResponse({ error: "This invoice has already been paid." }, 409);
        }
        if (invoiceRecord.amount_paise !== requestedAmountPaise) {
          return jsonResponse({ error: "Invoice amount mismatch." }, 400);
        }
      } else {
        return jsonResponse({ error: `Could not register invoice for payment: ${insertError.message}` }, 500);
      }
    } else {
      invoiceRecord = insertedInvoice as { id: string; amount_paise: number; status: string };
    }
  }

  const receipt = buildReceipt(localInvoiceId, flatNo);
  const notes: Record<string, string> = {
    colony_id: membership.colony_id,
    invoice_id: invoiceRecord.id,
    local_invoice_id: String(localInvoiceId),
    flat_no: flatNo,
    month,
    user_id: user.id,
  };

  const fetchImpl = deps.fetchImpl ?? fetch;
  const rzpRes = await fetchImpl("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: buildBasicAuth(razorpayKeyId, razorpayKeySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: invoiceRecord.amount_paise,
      currency: "INR",
      receipt,
      payment_capture: 1,
      notes,
    }),
  });

  const rzpBody = await rzpRes.json().catch(() => ({}));
  if (!rzpRes.ok || !rzpBody?.id) {
    const errMsg = rzpBody?.error?.description || rzpBody?.error?.reason || "Failed to create Razorpay order.";
    return jsonResponse({ error: errMsg }, 502);
  }

  const { error: paymentInsertError } = await deps.supabaseAdmin
    .from("payments")
    .insert({
      colony_id: membership.colony_id,
      invoice_id: invoiceRecord.id,
      local_invoice_id: localInvoiceId,
      user_id: user.id,
      flat_no: flatNo,
      month,
      amount_paise: invoiceRecord.amount_paise,
      currency: "INR",
      razorpay_order_id: rzpBody.id,
      status: "created",
      verified: false,
      notes,
    });

  if (paymentInsertError) {
    return jsonResponse({ error: `Failed to store Razorpay order: ${paymentInsertError.message}` }, 500);
  }

  return jsonResponse({
    keyId: razorpayKeyId,
    orderId: rzpBody.id,
    invoiceDbId: invoiceRecord.id,
    amount: invoiceRecord.amount_paise,
    amountInRupees: invoiceRecord.amount_paise / 100,
    currency: "INR",
    receipt,
    description: `${month} Maintenance (${flatNo})`,
    notes,
  });
}

export async function handleVerifyPaymentRequest(req: Request, deps: HandlerDeps): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const { razorpayKeyId, razorpayKeySecret } = deps.env;
  if (!razorpayKeyId || !razorpayKeySecret) {
    return jsonResponse({ error: "Razorpay server credentials are not configured." }, 500);
  }

  const authResult = await authenticateMember(req, deps.supabaseAdmin);
  if (authResult instanceof Response) return authResult;
  const { user, membership } = authResult;

  let body: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const orderId = (body.razorpay_order_id ?? "").trim();
  const paymentId = (body.razorpay_payment_id ?? "").trim();
  const signature = (body.razorpay_signature ?? "").trim();

  if (!orderId || !paymentId || !signature) {
    return jsonResponse(
      { error: "Missing razorpay_order_id, razorpay_payment_id, or razorpay_signature." },
      400,
    );
  }

  // Look up order record before verifying signature to enforce tenant/user authorization
  const { data: paymentRow, error: lookupError } = await deps.supabaseAdmin
    .from("payments")
    .select("*")
    .eq("razorpay_order_id", orderId)
    .maybeSingle();

  if (lookupError) {
    return jsonResponse({ error: `Payment lookup failed: ${lookupError.message}` }, 500);
  }
  if (!paymentRow) {
    return jsonResponse({ error: "Razorpay order was not created by this server." }, 404);
  }

  const payment = paymentRow as {
    id: string;
    colony_id: string;
    user_id: string;
    flat_no: string;
    amount_paise: number;
    status: string;
  };

  if (payment.colony_id !== membership.colony_id) {
    return jsonResponse({ error: "Unauthorized payment verification attempt." }, 403);
  }

  const authz = canMemberPayInvoice(membership, payment.flat_no);
  if (!authz.allowed) {
    return jsonResponse({ error: authz.reason ?? "Unauthorized payment verification attempt." }, 403);
  }

  const signatureValid = await verifyRazorpayPaymentSignature({
    orderId,
    paymentId,
    signature,
    keySecret: razorpayKeySecret,
  });

  if (!signatureValid) {
    return jsonResponse({ error: "Invalid Razorpay payment signature." }, 400);
  }

  // Cross-verify the payment directly with Razorpay Payments API (never trust client fields alone)
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rzpPaymentRes = await fetchImpl(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: "GET",
      headers: {
        Authorization: buildBasicAuth(razorpayKeyId, razorpayKeySecret),
      },
    },
  );

  let rzpPayment = await rzpPaymentRes.json().catch(() => ({}));
  if (!rzpPaymentRes.ok || !rzpPayment?.id) {
    return jsonResponse({ error: "Could not verify payment details with Razorpay." }, 502);
  }

  if (rzpPayment.order_id !== orderId) {
    return jsonResponse({ error: "Payment order_id does not match the created Razorpay order." }, 400);
  }
  if (rzpPayment.currency !== "INR") {
    return jsonResponse({ error: "Unsupported payment currency." }, 400);
  }
  if (Number(rzpPayment.amount) !== payment.amount_paise) {
    return jsonResponse(
      {
        error: `Payment amount (${rzpPayment.amount} paise) does not match order amount (${payment.amount_paise} paise).`,
      },
      400,
    );
  }

  if (rzpPayment.status === "failed") {
    await deps.supabaseAdmin.rpc("record_razorpay_payment_failure", {
      p_razorpay_order_id: orderId,
      p_razorpay_payment_id: paymentId,
      p_failure_reason: rzpPayment.error_description || rzpPayment.error_reason || "Payment failed",
    });
    return jsonResponse({ error: rzpPayment.error_description || "Payment failed on Razorpay." }, 400);
  }

  // Capture authorized payments if auto-capture did not finalize immediately
  if (rzpPayment.status === "authorized") {
    const captureRes = await fetchImpl(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
      {
        method: "POST",
        headers: {
          Authorization: buildBasicAuth(razorpayKeyId, razorpayKeySecret),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: payment.amount_paise,
          currency: "INR",
        }),
      },
    );
    const capturedBody = await captureRes.json().catch(() => ({}));
    if (captureRes.ok && capturedBody?.status) {
      rzpPayment = capturedBody;
    }
  }

  if (rzpPayment.status !== "captured") {
    return jsonResponse(
      { error: `Payment is not captured yet (status: ${rzpPayment.status ?? "unknown"}).` },
      400,
    );
  }

  const paidAtIso = rzpPayment.created_at
    ? new Date(Number(rzpPayment.created_at) * 1000).toISOString()
    : new Date().toISOString();

  const { data: settleResult, error: settleError } = await deps.supabaseAdmin.rpc(
    "settle_razorpay_payment",
    {
      p_razorpay_order_id: orderId,
      p_razorpay_payment_id: paymentId,
      p_razorpay_signature: signature,
      p_method: formatPaymentMethod(rzpPayment.method),
      p_amount_paise: Number(rzpPayment.amount),
      p_currency: String(rzpPayment.currency),
      p_verified_via: "checkout_verify",
      p_paid_at: paidAtIso,
    },
  );

  if (settleError) {
    return jsonResponse({ error: `Failed to settle verified payment: ${settleError.message}` }, 500);
  }

  if (!settleResult?.ok) {
    const status = settleResult?.code === "ALREADY_PAID" ? 409 : 400;
    return jsonResponse({ error: settleResult?.error || "Payment verification failed." }, status);
  }

  return jsonResponse({
    verified: true,
    alreadyProcessed: Boolean(settleResult.already_processed),
    payment: {
      id: settleResult.payment_id,
      invoiceId: settleResult.invoice_id,
      localInvoiceId: settleResult.local_invoice_id,
      ledgerEntryId: settleResult.ledger_entry_id,
      razorpayOrderId: settleResult.razorpay_order_id,
      razorpayPaymentId: settleResult.razorpay_payment_id,
      method: settleResult.method,
      amountPaise: settleResult.amount_paise,
      amountInRupees: Number(settleResult.amount_paise) / 100,
      paidAt: settleResult.paid_at,
    },
  });
}

export async function handleWebhookRequest(req: Request, deps: HandlerDeps): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const { razorpayWebhookSecret } = deps.env;
  if (!razorpayWebhookSecret) {
    return jsonResponse({ error: "Razorpay webhook secret is not configured." }, 500);
  }

  const signature =
    req.headers.get("x-razorpay-signature") ?? req.headers.get("X-Razorpay-Signature") ?? "";
  const rawBody = await req.text();

  const signatureValid = await verifyRazorpayWebhookSignature({
    rawBody,
    signature,
    webhookSecret: razorpayWebhookSecret,
  });

  if (!signatureValid) {
    return jsonResponse({ error: "Invalid Razorpay webhook signature." }, 401);
  }

  let event: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          method?: string;
          status?: string;
          created_at?: number;
          error_description?: string;
          error_reason?: string;
        };
      };
      order?: {
        entity?: {
          id?: string;
          amount?: number;
          currency?: string;
        };
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Invalid JSON webhook payload." }, 400);
  }

  const eventType = (event.event ?? "").trim();
  const headerEventId =
    req.headers.get("x-razorpay-event-id") ?? req.headers.get("X-Razorpay-Event-Id") ?? "";
  const eventKey = headerEventId.trim() || (await sha256Hex(rawBody));

  // Deduplicate already-processed webhook events
  const { data: existingEvent, error: dedupError } = await deps.supabaseAdmin
    .from("razorpay_webhook_events")
    .select("id")
    .eq("event_key", eventKey)
    .maybeSingle();

  if (dedupError) {
    return jsonResponse({ error: `Webhook deduplication lookup failed: ${dedupError.message}` }, 500);
  }

  if (existingEvent) {
    return jsonResponse({ received: true, duplicate: true, eventType });
  }

  const paymentEntity = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const orderId = (paymentEntity?.order_id ?? orderEntity?.id ?? "").trim();
  const paymentId = (paymentEntity?.id ?? "").trim();

  let responsePayload: Record<string, unknown> = { received: true, eventType };

  if (eventType === "payment.captured" || eventType === "order.paid") {
    if (!orderId || !paymentId) {
      return jsonResponse({ error: "Webhook payload missing order_id or payment id." }, 400);
    }

    const { data: paymentRow } = await deps.supabaseAdmin
      .from("payments")
      .select("id")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

    if (!paymentRow) {
      responsePayload = {
        received: true,
        ignored: true,
        eventType,
        reason: "Order not associated with Colony Ledger",
      };
    } else {
      const paidAtIso = paymentEntity?.created_at
        ? new Date(Number(paymentEntity.created_at) * 1000).toISOString()
        : new Date().toISOString();

      const { data: settleResult, error: settleError } = await deps.supabaseAdmin.rpc(
        "settle_razorpay_payment",
        {
          p_razorpay_order_id: orderId,
          p_razorpay_payment_id: paymentId,
          p_razorpay_signature: "",
          p_method: formatPaymentMethod(paymentEntity?.method),
          p_amount_paise: Number(paymentEntity?.amount ?? orderEntity?.amount ?? 0),
          p_currency: String(paymentEntity?.currency ?? orderEntity?.currency ?? "INR"),
          p_verified_via: "webhook",
          p_paid_at: paidAtIso,
        },
      );

      if (settleError) {
        return jsonResponse({ error: `Webhook settlement failed: ${settleError.message}` }, 500);
      }

      if (!settleResult?.ok) {
        if (settleResult?.code === "ALREADY_PAID") {
          responsePayload = {
            received: true,
            eventType,
            conflict: "ALREADY_PAID",
          };
        } else {
          return jsonResponse({ error: settleResult?.error || "Webhook payment validation failed." }, 400);
        }
      } else {
        responsePayload = {
          received: true,
          eventType,
          alreadyProcessed: Boolean(settleResult.already_processed),
          paymentId: settleResult.payment_id,
          invoiceId: settleResult.invoice_id,
        };
      }
    }
  } else if (eventType === "payment.failed") {
    if (orderId) {
      const failureReason =
        paymentEntity?.error_description || paymentEntity?.error_reason || "Payment failed";
      const { data: failResult, error: failError } = await deps.supabaseAdmin.rpc(
        "record_razorpay_payment_failure",
        {
          p_razorpay_order_id: orderId,
          p_razorpay_payment_id: paymentId || null,
          p_failure_reason: failureReason,
        },
      );
      if (failError) {
        return jsonResponse({ error: `Failed to record payment failure: ${failError.message}` }, 500);
      }
      responsePayload = {
        received: true,
        eventType,
        ignoredAlreadyPaid: Boolean(failResult?.ignored_already_paid),
      };
    } else {
      responsePayload = { received: true, ignored: true, eventType };
    }
  } else {
    responsePayload = { received: true, ignored: true, eventType };
  }

  const { error: eventLogError } = await deps.supabaseAdmin
    .from("razorpay_webhook_events")
    .insert({
      event_key: eventKey,
      event_type: eventType || "unknown",
      razorpay_order_id: orderId || null,
      razorpay_payment_id: paymentId || null,
      payload: event,
    });

  if (eventLogError && eventLogError.code !== "23505") {
    return jsonResponse({ error: `Failed to log webhook event: ${eventLogError.message}` }, 500);
  }

  return jsonResponse(responsePayload);
}

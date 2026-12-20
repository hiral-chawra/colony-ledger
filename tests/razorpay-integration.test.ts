import test from "node:test";
import assert from "node:assert/strict";
import { computeHmacSha256Hex } from "../supabase/functions/_shared/crypto.ts";
import {
  handleCreateOrderRequest,
  handleVerifyPaymentRequest,
  handleWebhookRequest,
} from "../supabase/functions/_shared/handlers.ts";
import type {
  SupabaseAdminClient,
  SupabaseSelectQuery,
} from "../supabase/functions/_shared/handlers.ts";

interface InvoiceRow {
  id: string;
  colony_id: string;
  local_invoice_id: number;
  flat_no: string;
  resident_name: string;
  month: string;
  amount_paise: number;
  due_date: string | null;
  status: "pending" | "paid" | "overdue";
  paid_at: string | null;
  payment_method: string | null;
  reference_no: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
}

interface PaymentRow {
  id: string;
  colony_id: string;
  invoice_id: string;
  local_invoice_id: number;
  user_id: string;
  flat_no: string;
  month: string;
  amount_paise: number;
  currency: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  method: string | null;
  status: "created" | "paid" | "failed";
  verified: boolean;
  verified_via: string | null;
  failure_reason: string | null;
  paid_at: string | null;
  notes: Record<string, string>;
}

interface LedgerRow {
  id: string;
  colony_id: string;
  payment_id: string;
  invoice_id: string;
  entry_date: string;
  type: "income" | "expense";
  description: string;
  amount_paise: number;
  category: string;
  verified: boolean;
}

interface WebhookEventRow {
  id: string;
  event_key: string;
  event_type: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payload: unknown;
}

interface MemberRow {
  user_id: string;
  colony_id: string;
  role: string;
  flat_no: string | null;
  status: string;
}

/**
 * In-memory Supabase admin double mirroring the PostgreSQL constraints, RPCs, and membership checks
 * defined in supabase/migrations/202612200001_razorpay_payments.sql.
 */
class InMemorySupabaseAdmin implements SupabaseAdminClient {
  public usersByToken = new Map<string, { id: string; email: string }>();
  public members: MemberRow[] = [];
  public invoices: InvoiceRow[] = [];
  public payments: PaymentRow[] = [];
  public ledgerEntries: LedgerRow[] = [];
  public webhookEvents: WebhookEventRow[] = [];
  private seq = 1;

  private nextUuid(prefix: string): string {
    return `${prefix}-${String(this.seq++).padStart(4, "0")}`;
  }

  auth = {
    getUser: async (jwt: string) => {
      const user = this.usersByToken.get(jwt) ?? null;
      if (!user) {
        return { data: { user: null }, error: { message: "Invalid token" } };
      }
      return { data: { user }, error: null };
    },
  };

  private getTable(name: string): Array<Record<string, unknown>> {
    switch (name) {
      case "colony_members":
        return this.members as unknown as Array<Record<string, unknown>>;
      case "maintenance_invoices":
        return this.invoices as unknown as Array<Record<string, unknown>>;
      case "payments":
        return this.payments as unknown as Array<Record<string, unknown>>;
      case "ledger_entries":
        return this.ledgerEntries as unknown as Array<Record<string, unknown>>;
      case "razorpay_webhook_events":
        return this.webhookEvents as unknown as Array<Record<string, unknown>>;
      default:
        throw new Error(`Unknown table: ${name}`);
    }
  }

  from(table: string) {
    const store = this.getTable(table);

    return {
      select: (_columns: string): SupabaseSelectQuery => {
        const filters: Array<(row: Record<string, unknown>) => boolean> = [];
        let limitCount: number | null = null;

        const runSelect = () => {
          let rows = store.filter((row) => filters.every((fn) => fn(row)));
          if (limitCount !== null) {
            rows = rows.slice(0, limitCount);
          }
          return rows.map((r) => structuredClone(r));
        };

        const query: SupabaseSelectQuery = {
          eq(col: string, val: unknown) {
            filters.push((row) => row[col] === val);
            return query;
          },
          limit(n: number) {
            limitCount = n;
            return query;
          },
          maybeSingle: async () => {
            const rows = runSelect();
            return { data: rows[0] ?? null, error: null };
          },
          single: async () => {
            const rows = runSelect();
            if (rows.length !== 1) {
              return { data: null, error: { message: "Expected single row" } };
            }
            return { data: rows[0], error: null };
          },
        };

        return query;
      },
      insert: (values: Record<string, unknown> | Record<string, unknown>[]) => {
        const rowsToInsert = Array.isArray(values) ? values : [values];
        const inserted: Array<Record<string, unknown>> = [];
        let insertError: { message: string; code?: string } | null = null;

        for (const raw of rowsToInsert) {
          if (table === "maintenance_invoices") {
            const dup = this.invoices.find(
              (inv) =>
                inv.colony_id === raw.colony_id &&
                inv.local_invoice_id === raw.local_invoice_id &&
                inv.flat_no === raw.flat_no &&
                inv.month === raw.month,
            );
            if (dup) {
              insertError = { message: "duplicate key value violates unique constraint", code: "23505" };
              break;
            }
            const record: InvoiceRow = {
              id: this.nextUuid("inv"),
              colony_id: String(raw.colony_id),
              local_invoice_id: Number(raw.local_invoice_id),
              flat_no: String(raw.flat_no),
              resident_name: String(raw.resident_name),
              month: String(raw.month),
              amount_paise: Number(raw.amount_paise),
              due_date: (raw.due_date as string | null) ?? null,
              status: (raw.status as InvoiceRow["status"]) ?? "pending",
              paid_at: null,
              payment_method: null,
              reference_no: null,
              razorpay_order_id: null,
              razorpay_payment_id: null,
            };
            this.invoices.push(record);
            inserted.push(record as unknown as Record<string, unknown>);
          } else if (table === "payments") {
            const dupOrder = this.payments.find((p) => p.razorpay_order_id === raw.razorpay_order_id);
            if (dupOrder) {
              insertError = { message: "duplicate order id", code: "23505" };
              break;
            }
            const record: PaymentRow = {
              id: this.nextUuid("pmt"),
              colony_id: String(raw.colony_id),
              invoice_id: String(raw.invoice_id),
              local_invoice_id: Number(raw.local_invoice_id),
              user_id: String(raw.user_id),
              flat_no: String(raw.flat_no),
              month: String(raw.month),
              amount_paise: Number(raw.amount_paise),
              currency: String(raw.currency ?? "INR"),
              razorpay_order_id: String(raw.razorpay_order_id),
              razorpay_payment_id: null,
              razorpay_signature: null,
              method: null,
              status: "created",
              verified: false,
              verified_via: null,
              failure_reason: null,
              paid_at: null,
              notes: (raw.notes as Record<string, string>) ?? {},
            };
            this.payments.push(record);
            inserted.push(record as unknown as Record<string, unknown>);
          } else if (table === "razorpay_webhook_events") {
            const dupEvent = this.webhookEvents.find((e) => e.event_key === raw.event_key);
            if (dupEvent) {
              insertError = { message: "duplicate event key", code: "23505" };
              break;
            }
            const record: WebhookEventRow = {
              id: this.nextUuid("whk"),
              event_key: String(raw.event_key),
              event_type: String(raw.event_type),
              razorpay_order_id: (raw.razorpay_order_id as string | null) ?? null,
              razorpay_payment_id: (raw.razorpay_payment_id as string | null) ?? null,
              payload: raw.payload,
            };
            this.webhookEvents.push(record);
            inserted.push(record as unknown as Record<string, unknown>);
          }
        }

        const result = {
          data: insertError ? null : structuredClone(inserted),
          error: insertError,
        };

        return {
          then(onFulfilled: (v: typeof result) => unknown, onRejected?: (e: unknown) => unknown) {
            return Promise.resolve(result).then(onFulfilled, onRejected);
          },
          select: (_cols: string) => ({
            single: async () => {
              if (insertError) return { data: null, error: insertError };
              return { data: structuredClone(inserted[0] ?? null), error: null };
            },
          }),
        };
      },
    };
  }

  rpc = async (fn: string, params: Record<string, unknown>) => {
    if (fn === "settle_razorpay_payment") {
      if (params.p_currency !== "INR") {
        return { data: { ok: false, code: "INVALID_CURRENCY", error: "Only INR payments are supported" }, error: null };
      }

      const payment = this.payments.find((p) => p.razorpay_order_id === params.p_razorpay_order_id);
      if (!payment) {
        return { data: { ok: false, code: "ORDER_NOT_FOUND", error: "Razorpay order record not found" }, error: null };
      }

      const invoice = this.invoices.find((inv) => inv.id === payment.invoice_id);
      if (!invoice) {
        return { data: { ok: false, code: "INVOICE_NOT_FOUND", error: "Associated invoice not found" }, error: null };
      }

      const amountPaise = Number(params.p_amount_paise);
      if (amountPaise !== payment.amount_paise || amountPaise !== invoice.amount_paise) {
        return {
          data: {
            ok: false,
            code: "AMOUNT_MISMATCH",
            error: `Payment amount (${amountPaise} paise) does not match invoice amount (${invoice.amount_paise} paise)`,
          },
          error: null,
        };
      }

      if (payment.status === "paid" && payment.razorpay_payment_id === params.p_razorpay_payment_id) {
        const existingLedger = this.ledgerEntries.find((l) => l.payment_id === payment.id);
        return {
          data: {
            ok: true,
            already_processed: true,
            payment_id: payment.id,
            invoice_id: invoice.id,
            local_invoice_id: invoice.local_invoice_id,
            ledger_entry_id: existingLedger?.id ?? null,
            razorpay_order_id: payment.razorpay_order_id,
            razorpay_payment_id: payment.razorpay_payment_id,
            method: payment.method,
            amount_paise: payment.amount_paise,
            paid_at: payment.paid_at,
          },
          error: null,
        };
      }

      if (invoice.status === "paid") {
        return { data: { ok: false, code: "ALREADY_PAID", error: "Invoice is already paid" }, error: null };
      }

      const method = String(params.p_method || "Online").trim() || "Online";
      const paidAt = String(params.p_paid_at || new Date().toISOString());

      payment.razorpay_payment_id = String(params.p_razorpay_payment_id);
      if (params.p_razorpay_signature) {
        payment.razorpay_signature = String(params.p_razorpay_signature);
      }
      payment.method = method;
      payment.status = "paid";
      payment.verified = true;
      payment.verified_via = String(params.p_verified_via);
      payment.failure_reason = null;
      payment.paid_at = paidAt;

      invoice.status = "paid";
      invoice.paid_at = paidAt;
      invoice.payment_method = method;
      invoice.reference_no = payment.razorpay_payment_id;
      invoice.razorpay_order_id = payment.razorpay_order_id;
      invoice.razorpay_payment_id = payment.razorpay_payment_id;

      let ledger = this.ledgerEntries.find((l) => l.payment_id === payment.id || l.invoice_id === invoice.id);
      if (!ledger) {
        ledger = {
          id: this.nextUuid("led"),
          colony_id: invoice.colony_id,
          payment_id: payment.id,
          invoice_id: invoice.id,
          entry_date: paidAt.slice(0, 10),
          type: "income",
          description: `Maintenance - ${invoice.flat_no} (${invoice.month})`,
          amount_paise: invoice.amount_paise,
          category: "maintenance",
          verified: true,
        };
        this.ledgerEntries.push(ledger);
      }

      return {
        data: {
          ok: true,
          already_processed: false,
          payment_id: payment.id,
          invoice_id: invoice.id,
          local_invoice_id: invoice.local_invoice_id,
          ledger_entry_id: ledger.id,
          razorpay_order_id: payment.razorpay_order_id,
          razorpay_payment_id: payment.razorpay_payment_id,
          method: payment.method,
          amount_paise: payment.amount_paise,
          paid_at: payment.paid_at,
        },
        error: null,
      };
    }

    if (fn === "record_razorpay_payment_failure") {
      const payment = this.payments.find((p) => p.razorpay_order_id === params.p_razorpay_order_id);
      if (!payment) {
        return { data: { ok: false, code: "ORDER_NOT_FOUND", error: "Order not found" }, error: null };
      }
      if (payment.status === "paid") {
        return { data: { ok: true, ignored_already_paid: true, payment_id: payment.id }, error: null };
      }
      payment.status = "failed";
      if (params.p_razorpay_payment_id) {
        payment.razorpay_payment_id = String(params.p_razorpay_payment_id);
      }
      payment.failure_reason = String(params.p_failure_reason || "Payment failed");
      return { data: { ok: true, ignored_already_paid: false, payment_id: payment.id }, error: null };
    }

    throw new Error(`Unknown RPC: ${fn}`);
  };
}

const TEST_KEY_ID = "rzp_test_1DP5mmOlF5G5ag";
const TEST_KEY_SECRET = "test_secret_not_real_123456";
const TEST_WEBHOOK_SECRET = "test_webhook_secret_123456";
const COLONY_ID = "colony-0001";

function createTestHarness() {
  const db = new InMemorySupabaseAdmin();
  db.usersByToken.set("token-resident-a101", { id: "user-a101", email: "a101@colony.test" });
  db.usersByToken.set("token-resident-b202", { id: "user-b202", email: "b202@colony.test" });
  db.usersByToken.set("token-guard", { id: "user-guard", email: "guard@colony.test" });
  db.usersByToken.set("token-committee", { id: "user-committee", email: "committee@colony.test" });
  db.usersByToken.set("token-treasurer", { id: "user-treasurer", email: "treasurer@colony.test" });

  db.members.push(
    { user_id: "user-a101", colony_id: COLONY_ID, role: "resident", flat_no: "A-101", status: "active" },
    { user_id: "user-b202", colony_id: COLONY_ID, role: "resident", flat_no: "B-202", status: "active" },
    { user_id: "user-guard", colony_id: COLONY_ID, role: "guard", flat_no: "Main Gate", status: "active" },
    { user_id: "user-committee", colony_id: COLONY_ID, role: "committee", flat_no: "C-301", status: "active" },
    { user_id: "user-treasurer", colony_id: COLONY_ID, role: "treasurer", flat_no: "C-302", status: "active" },
  );

  const mockPayments = new Map<string, Record<string, unknown>>();
  let orderCounter = 1;

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();

    if (url === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      const orderId = `order_test_${String(orderCounter++).padStart(4, "0")}`;
      return new Response(
        JSON.stringify({
          id: orderId,
          entity: "order",
          amount: body.amount,
          currency: body.currency,
          receipt: body.receipt,
          status: "created",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.startsWith("https://api.razorpay.com/v1/payments/") && url.endsWith("/capture") && init?.method === "POST") {
      const parts = url.split("/");
      const paymentId = decodeURIComponent(parts[parts.length - 2] ?? "");
      const existing = mockPayments.get(paymentId);
      if (!existing) {
        return new Response(JSON.stringify({ error: { description: "Payment not found" } }), { status: 404 });
      }
      const captured = { ...existing, status: "captured" };
      mockPayments.set(paymentId, captured);
      return new Response(JSON.stringify(captured), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (url.startsWith("https://api.razorpay.com/v1/payments/") && init?.method === "GET") {
      const paymentId = decodeURIComponent(url.split("/").pop() ?? "");
      const payment = mockPayments.get(paymentId);
      if (!payment) {
        return new Response(JSON.stringify({ error: { description: "Payment not found" } }), { status: 404 });
      }
      return new Response(JSON.stringify(payment), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    throw new Error(`Unexpected fetch call in test: ${url}`);
  };

  const env = {
    razorpayKeyId: TEST_KEY_ID,
    razorpayKeySecret: TEST_KEY_SECRET,
    razorpayWebhookSecret: TEST_WEBHOOK_SECRET,
  };

  return { db, mockPayments, fetchImpl, env };
}

test("Scenarios 1, 7, 8, 9: Successful test payment creates payment record, marks invoice paid, and updates ledger", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        localInvoiceId: 1,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "January 2026",
        amountInRupees: 3500,
        dueDate: "2026-01-10",
        breakdown: [
          { item: "Maintenance Fee", amount: 2500 },
          { item: "Water Charges", amount: 500 },
          { item: "Security Charges", amount: 500 },
        ],
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );

  assert.equal(createRes.status, 200);
  const orderBody = await createRes.json();
  assert.equal(orderBody.keyId, TEST_KEY_ID);
  assert.equal(orderBody.amount, 350000);
  assert.equal(orderBody.currency, "INR");
  assert.equal(JSON.stringify(orderBody).includes(TEST_KEY_SECRET), false);

  const paymentId = "pay_test_success_001";
  mockPayments.set(paymentId, {
    id: paymentId,
    order_id: orderBody.orderId,
    amount: 350000,
    currency: "INR",
    status: "captured",
    method: "upi",
    created_at: 1767225600,
  });

  const validSignature = await computeHmacSha256Hex(TEST_KEY_SECRET, `${orderBody.orderId}|${paymentId}`);

  const verifyRes = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );

  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.verified, true);
  assert.equal(verifyBody.alreadyProcessed, false);
  assert.equal(verifyBody.payment.method, "UPI");
  assert.equal(verifyBody.payment.razorpayOrderId, orderBody.orderId);
  assert.equal(verifyBody.payment.razorpayPaymentId, paymentId);

  // Scenario 7: Invoice status updated
  assert.equal(db.invoices.length, 1);
  assert.equal(db.invoices[0].status, "paid");
  assert.equal(db.invoices[0].razorpay_order_id, orderBody.orderId);
  assert.equal(db.invoices[0].razorpay_payment_id, paymentId);

  // Scenario 8: Supabase payment record updated & verified
  assert.equal(db.payments.length, 1);
  assert.equal(db.payments[0].status, "paid");
  assert.equal(db.payments[0].verified, true);
  assert.equal(db.payments[0].user_id, "user-a101");
  assert.equal(db.payments[0].amount_paise, 350000);

  // Scenario 9: Ledger updated once
  assert.equal(db.ledgerEntries.length, 1);
  assert.equal(db.ledgerEntries[0].type, "income");
  assert.equal(db.ledgerEntries[0].amount_paise, 350000);
  assert.equal(db.ledgerEntries[0].description, "Maintenance - A-101 (January 2026)");
});

test("Scenario 2: Failed payment records failure without marking invoice paid or updating ledger", async () => {
  const { db, fetchImpl, env } = createTestHarness();

  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        localInvoiceId: 2,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "February 2026",
        amountInRupees: 2000,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const orderBody = await createRes.json();

  const webhookPayload = JSON.stringify({
    event: "payment.failed",
    payload: {
      payment: {
        entity: {
          id: "pay_test_fail_001",
          order_id: orderBody.orderId,
          amount: 200000,
          currency: "INR",
          status: "failed",
          error_description: "Insufficient balance in UPI account",
        },
      },
    },
  });
  const webhookSig = await computeHmacSha256Hex(TEST_WEBHOOK_SECRET, webhookPayload);

  const whRes = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": webhookSig,
        "x-razorpay-event-id": "evt_fail_001",
      },
      body: webhookPayload,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );

  assert.equal(whRes.status, 200);
  assert.equal(db.payments[0].status, "failed");
  assert.equal(db.payments[0].failure_reason, "Insufficient balance in UPI account");
  assert.equal(db.invoices[0].status, "pending");
  assert.equal(db.ledgerEntries.length, 0);
});

test("Scenario 3: Invalid checkout signature and invalid webhook signature are rejected", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        localInvoiceId: 3,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "March 2026",
        amountInRupees: 2500,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const orderBody = await createRes.json();

  const paymentId = "pay_test_bad_sig";
  mockPayments.set(paymentId, {
    id: paymentId,
    order_id: orderBody.orderId,
    amount: 250000,
    currency: "INR",
    status: "captured",
    method: "card",
  });

  const badVerifyRes = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: "0".repeat(64),
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );

  assert.equal(badVerifyRes.status, 400);
  assert.equal(db.invoices[0].status, "pending");
  assert.equal(db.payments[0].status, "created");
  assert.equal(db.ledgerEntries.length, 0);

  const badWebhookRes = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "deadbeef",
        "x-razorpay-event-id": "evt_bad_sig",
      },
      body: JSON.stringify({ event: "payment.captured" }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );

  assert.equal(badWebhookRes.status, 401);
  assert.equal(db.webhookEvents.length, 0);
});

test("Scenario 4: Duplicate payment verification & duplicate/delayed webhooks never duplicate ledger entries", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-resident-a101",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        localInvoiceId: 4,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "April 2026",
        amountInRupees: 4000,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const orderBody = await createRes.json();

  const paymentId = "pay_test_dup_001";
  mockPayments.set(paymentId, {
    id: paymentId,
    order_id: orderBody.orderId,
    amount: 400000,
    currency: "INR",
    status: "captured",
    method: "netbanking",
    created_at: 1767225600,
  });

  const validSig = await computeHmacSha256Hex(TEST_KEY_SECRET, `${orderBody.orderId}|${paymentId}`);

  // 1st verification
  const v1 = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(v1.status, 200);

  // 2nd duplicate verification
  const v2 = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(v2.status, 200);
  assert.equal((await v2.json()).alreadyProcessed, true);

  // Delayed webhook arrives after checkout verification
  const capturedBody = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderBody.orderId,
          amount: 400000,
          currency: "INR",
          method: "netbanking",
          status: "captured",
          created_at: 1767225600,
        },
      },
    },
  });
  const capturedSig = await computeHmacSha256Hex(TEST_WEBHOOK_SECRET, capturedBody);

  const w1 = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": capturedSig,
        "x-razorpay-event-id": "evt_dup_001",
      },
      body: capturedBody,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(w1.status, 200);
  assert.equal((await w1.json()).alreadyProcessed, true);

  // Exact same webhook redelivered
  const w2 = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": capturedSig,
        "x-razorpay-event-id": "evt_dup_001",
      },
      body: capturedBody,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(w2.status, 200);
  assert.equal((await w2.json()).duplicate, true);

  // Delayed failure webhook arriving after already paid must NOT revert status
  const lateFailBody = JSON.stringify({
    event: "payment.failed",
    payload: { payment: { entity: { id: paymentId, order_id: orderBody.orderId, error_description: "Timeout" } } },
  });
  const lateFailSig = await computeHmacSha256Hex(TEST_WEBHOOK_SECRET, lateFailBody);
  const w3 = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": lateFailSig,
        "x-razorpay-event-id": "evt_late_fail",
      },
      body: lateFailBody,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(w3.status, 200);
  assert.equal((await w3.json()).ignoredAlreadyPaid, true);

  // Re-creating order for paid invoice is rejected
  const dupOrderRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 4,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "April 2026",
        amountInRupees: 4000,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(dupOrderRes.status, 409);

  // Exactly 1 payment and 1 ledger entry
  assert.equal(db.payments.length, 1);
  assert.equal(db.payments[0].status, "paid");
  assert.equal(db.invoices[0].status, "paid");
  assert.equal(db.ledgerEntries.length, 1);
});

test("Scenario 5: Incorrect payment amount is rejected at order creation, verification, and webhook", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  // Create order for ₹3000
  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 5,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "May 2026",
        amountInRupees: 3000,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const orderBody = await createRes.json();

  // Subsequent tampered create-order with lower amount for same invoice is rejected
  const tamperedCreate = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 5,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "May 2026",
        amountInRupees: 1,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(tamperedCreate.status, 400);

  // Verification fails if Razorpay reports wrong amount (100 paise instead of 300000)
  const paymentId = "pay_test_wrong_amt";
  mockPayments.set(paymentId, {
    id: paymentId,
    order_id: orderBody.orderId,
    amount: 100,
    currency: "INR",
    status: "captured",
    method: "upi",
  });
  const sig = await computeHmacSha256Hex(TEST_KEY_SECRET, `${orderBody.orderId}|${paymentId}`);

  const verifyWrong = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(verifyWrong.status, 400);

  // Webhook with mismatched amount also rejected
  const whBody = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderBody.orderId,
          amount: 100,
          currency: "INR",
          status: "captured",
          method: "upi",
        },
      },
    },
  });
  const whSig = await computeHmacSha256Hex(TEST_WEBHOOK_SECRET, whBody);
  const whRes = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": whSig,
        "x-razorpay-event-id": "evt_wrong_amt",
      },
      body: whBody,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(whRes.status, 400);
  assert.equal(db.invoices[0].status, "pending");
  assert.equal(db.ledgerEntries.length, 0);
});

test("Scenario 6: Unauthorized payment attempts (unauthenticated, guard, wrong flat resident) are blocked", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  // Unauthenticated
  const unauthRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 6,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "June 2026",
        amountInRupees: 1500,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(unauthRes.status, 401);

  // Guard role blocked
  const guardRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-guard", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 6,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "June 2026",
        amountInRupees: 1500,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(guardRes.status, 403);

  // Resident B-202 cannot create order for Flat A-101
  const wrongResidentCreate = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-b202", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 6,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "June 2026",
        amountInRupees: 1500,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(wrongResidentCreate.status, 403);

  // Resident A-101 creates order; Resident B-202 cannot verify A-101's order
  const okCreate = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-a101", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 6,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "June 2026",
        amountInRupees: 1500,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const orderBody = await okCreate.json();
  const paymentId = "pay_test_unauth_verify";
  mockPayments.set(paymentId, {
    id: paymentId,
    order_id: orderBody.orderId,
    amount: 150000,
    currency: "INR",
    status: "captured",
    method: "wallet",
  });
  const sig = await computeHmacSha256Hex(TEST_KEY_SECRET, `${orderBody.orderId}|${paymentId}`);

  const wrongVerify = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-b202", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(wrongVerify.status, 403);
  assert.equal(db.invoices[0].status, "pending");
});

test("Delayed webhook settles invoice & ledger even when checkout verification never ran", async () => {
  const { db, fetchImpl, env } = createTestHarness();

  // Committee member pays an invoice, then browser closes before verify-razorpay-payment
  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-committee", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 7,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "July 2026",
        amountInRupees: 2200,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(createRes.status, 200);
  const orderBody = await createRes.json();

  const whBody = JSON.stringify({
    event: "order.paid",
    payload: {
      order: { entity: { id: orderBody.orderId, amount: 220000, currency: "INR" } },
      payment: {
        entity: {
          id: "pay_test_delayed_wh_001",
          order_id: orderBody.orderId,
          amount: 220000,
          currency: "INR",
          method: "card",
          status: "captured",
          created_at: 1767225600,
        },
      },
    },
  });
  const whSig = await computeHmacSha256Hex(TEST_WEBHOOK_SECRET, whBody);

  const whRes = await handleWebhookRequest(
    new Request("https://edge.local/razorpay-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": whSig,
        "x-razorpay-event-id": "evt_delayed_order_paid",
      },
      body: whBody,
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(whRes.status, 200);
  assert.equal(db.invoices[0].status, "paid");
  assert.equal(db.payments[0].status, "paid");
  assert.equal(db.payments[0].verified_via, "webhook");
  assert.equal(db.ledgerEntries.length, 1);
});

test("Treasurer role authorized payment with auto-capture & direct Razorpay failed-status verification", async () => {
  const { db, mockPayments, fetchImpl, env } = createTestHarness();

  // 1) Treasurer creates order for A-101 and payment is initially 'authorized' -> backend captures and settles
  const createRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-treasurer", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 8,
        flatNo: "A-101",
        residentName: "Aarav Sharma",
        month: "August 2026",
        amountInRupees: 1800,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(createRes.status, 200);
  const orderBody = await createRes.json();

  const authPaymentId = "pay_test_authorized_001";
  mockPayments.set(authPaymentId, {
    id: authPaymentId,
    order_id: orderBody.orderId,
    amount: 180000,
    currency: "INR",
    status: "authorized",
    method: "wallet",
    created_at: 1767225600,
  });
  const sig = await computeHmacSha256Hex(TEST_KEY_SECRET, `${orderBody.orderId}|${authPaymentId}`);

  const verifyRes = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-treasurer", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderBody.orderId,
        razorpay_payment_id: authPaymentId,
        razorpay_signature: sig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.payment.method, "Wallet");
  assert.equal(db.invoices[0].status, "paid");

  // 2) Direct verify when Razorpay API reports status === 'failed'
  const createFailRes = await handleCreateOrderRequest(
    new Request("https://edge.local/create-razorpay-order", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-b202", "Content-Type": "application/json" },
      body: JSON.stringify({
        localInvoiceId: 9,
        flatNo: "B-202",
        residentName: "Neha Verma",
        month: "August 2026",
        amountInRupees: 1900,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  const failOrder = await createFailRes.json();
  const failedPayId = "pay_test_direct_fail_001";
  mockPayments.set(failedPayId, {
    id: failedPayId,
    order_id: failOrder.orderId,
    amount: 190000,
    currency: "INR",
    status: "failed",
    method: "card",
    error_description: "3DS authentication failed",
  });
  const failSig = await computeHmacSha256Hex(TEST_KEY_SECRET, `${failOrder.orderId}|${failedPayId}`);

  const failVerifyRes = await handleVerifyPaymentRequest(
    new Request("https://edge.local/verify-razorpay-payment", {
      method: "POST",
      headers: { Authorization: "Bearer token-resident-b202", "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: failOrder.orderId,
        razorpay_payment_id: failedPayId,
        razorpay_signature: failSig,
      }),
    }),
    { env, supabaseAdmin: db, fetchImpl },
  );
  assert.equal(failVerifyRes.status, 400);
  assert.equal(db.payments[1].status, "failed");
  assert.equal(db.payments[1].failure_reason, "3DS authentication failed");
  assert.equal(db.invoices[1].status, "pending");
  assert.equal(db.ledgerEntries.length, 1);
});

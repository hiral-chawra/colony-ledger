import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const eventId = req.headers.get("x-razorpay-event-id");
  const signature = req.headers.get("x-razorpay-signature");
  const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
  if (!eventId || !signature || !secret) return json({ error: "Webhook configuration or headers missing" }, 400);
  const rawBody = await req.text();
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
    const a = new TextEncoder().encode(expected);
    const b = new TextEncoder().encode(signature);
    let mismatch = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) mismatch |= (a[i] ?? 0) ^ (b[i] ?? 0);
    if (mismatch !== 0) return json({ error: "Invalid webhook signature" }, 401);

    const payload = JSON.parse(rawBody);
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const headers = { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json" };
    const eventType = String(payload.event ?? "unknown");
    const claim = await fetch(`${url}/rest/v1/razorpay_webhook_events?on_conflict=event_id`, {
      method: "POST", headers: { ...headers, prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ event_id: eventId, event_type: eventType }),
    });
    if (!claim.ok) throw new Error("Could not claim webhook event");
    if ((await claim.json()).length === 0) return json({ received: true, duplicate: true });

    if (eventType === "payment.captured") {
      const payment = payload.payload?.payment?.entity;
      if (!payment?.id || !payment?.order_id || payment.status !== "captured" || payment.currency !== "INR") throw new Error("Captured event is missing valid payment details");
      const invoiceResponse = await fetch(`${url}/rest/v1/invoices?razorpay_order_id=eq.${encodeURIComponent(payment.order_id)}&select=id`, { headers });
      const invoice = (await invoiceResponse.json())?.[0];
      if (!invoice) throw new Error("No invoice is associated with the Razorpay order");
      const record = await fetch(`${url}/rest/v1/rpc/record_razorpay_payment`, {
        method: "POST", headers,
        body: JSON.stringify({ p_invoice_id: Number(invoice.id), p_order_id: payment.order_id, p_payment_id: payment.id, p_signature: "", p_amount_paise: Number(payment.amount) }),
      });
      if (!record.ok) throw new Error("Could not record captured payment");
    }
    return json({ received: true });
  } catch (error) {
    console.error("razorpay-webhook failed", error);
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    await fetch(`${url}/rest/v1/razorpay_webhook_events?event_id=eq.${encodeURIComponent(eventId)}`, { method: "DELETE", headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` } });
    return json({ error: "Webhook processing failed" }, 500);
  }
});

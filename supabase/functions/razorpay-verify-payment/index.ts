import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type" },
});
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authResponse = await fetch(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, authorization: req.headers.get("authorization") ?? "" } });
    if (!authResponse.ok) return json({ error: "Sign in required" }, 401);
    const user = await authResponse.json();
    const { invoiceId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = await req.json();
    if (!invoiceId || !orderId || !paymentId || !signature) return json({ error: "Payment verification fields are required" }, 400);
    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!keyId || !keySecret) return json({ error: "Razorpay is not configured on the server" }, 503);
    const headers = { apikey: serviceKey, authorization: `Bearer ${serviceKey}` };
    const invoiceResponse = await fetch(`${url}/rest/v1/invoices?id=eq.${Number(invoiceId)}&select=id,colony_id,flat_no,amount,status,razorpay_order_id`, { headers });
    const invoice = (await invoiceResponse.json())?.[0];
    if (!invoice || invoice.razorpay_order_id !== orderId) return json({ error: "Invoice/order mismatch" }, 400);
    const memberResponse = await fetch(`${url}/rest/v1/colony_members?colony_id=eq.${invoice.colony_id}&user_id=eq.${user.id}&status=eq.active&select=flat_no`, { headers });
    const members = await memberResponse.json();
    if (!members?.some((member: { flat_no: string }) => member.flat_no === invoice.flat_no)) return json({ error: "No active membership for this invoice" }, 403);

    const cryptoKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(keySecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const expected = hex(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(`${orderId}|${paymentId}`)));
    const expectedBytes = new TextEncoder().encode(expected);
    const signatureBytes = new TextEncoder().encode(signature);
    let mismatch = expectedBytes.length ^ signatureBytes.length;
    for (let i = 0; i < Math.max(expectedBytes.length, signatureBytes.length); i++) mismatch |= (expectedBytes[i] ?? 0) ^ (signatureBytes[i] ?? 0);
    if (mismatch !== 0) return json({ error: "Invalid payment signature" }, 400);

    const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` } });
    const payment = await paymentResponse.json();
    if (!paymentResponse.ok || payment.order_id !== orderId || payment.status !== "captured" || payment.currency !== "INR" || Number(payment.amount) !== Math.round(Number(invoice.amount) * 100)) return json({ error: "Razorpay payment is not captured or does not match the invoice" }, 400);

    const result = await fetch(`${url}/rest/v1/rpc/record_razorpay_payment`, {
      method: "POST", headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ p_invoice_id: Number(invoice.id), p_order_id: orderId, p_payment_id: paymentId, p_signature: signature, p_amount_paise: Number(payment.amount) }),
    });
    if (!result.ok) {
      console.error("record_razorpay_payment rejected", await result.text());
      return json({ error: "Payment verification could not be recorded" }, 409);
    }
    return json({ verified: true, invoiceId: invoice.id, paymentId });
  } catch (error) {
    console.error("razorpay-verify-payment failed", error);
    return json({ error: "Could not verify payment" }, 500);
  }
});

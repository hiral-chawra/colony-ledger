import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("authorization") ?? "";
    const authResponse = await fetch(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, authorization: authHeader } });
    if (!authResponse.ok) return json({ error: "Sign in required" }, 401);
    const user = await authResponse.json();
    const { invoiceId } = await req.json();
    if (!Number.isInteger(Number(invoiceId))) return json({ error: "A valid invoiceId is required" }, 400);

    const headers = { apikey: serviceKey, authorization: `Bearer ${serviceKey}` };
    const invoiceResponse = await fetch(`${url}/rest/v1/invoices?id=eq.${Number(invoiceId)}&select=id,colony_id,resident_id,flat_no,month,amount,status`, { headers });
    const invoices = await invoiceResponse.json();
    const invoice = invoices?.[0];
    if (!invoice) return json({ error: "Invoice not found" }, 404);
    if (invoice.status === "paid") return json({ error: "Invoice is already paid" }, 409);

    const memberResponse = await fetch(`${url}/rest/v1/colony_members?colony_id=eq.${invoice.colony_id}&user_id=eq.${user.id}&status=eq.active&select=id,flat_no`, { headers });
    const members = await memberResponse.json();
    if (!members?.some((member: { flat_no: string }) => member.flat_no === invoice.flat_no)) return json({ error: "No active membership for this invoice" }, 403);

    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!keyId || !keySecret) return json({ error: "Razorpay is not configured on the server" }, 503);
    const amount = Math.round(Number(invoice.amount) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) return json({ error: "Invoice amount is invalid" }, 400);
    const orderResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, "content-type": "application/json" },
      body: JSON.stringify({ amount, currency: "INR", receipt: `invoice-${invoice.id}`, notes: { invoice_id: String(invoice.id), colony_id: invoice.colony_id } }),
    });
    const order = await orderResponse.json();
    if (!orderResponse.ok) return json({ error: "Razorpay could not create the order", detail: order?.error?.description }, 502);
    const save = await fetch(`${url}/rest/v1/invoices?id=eq.${invoice.id}&status=neq.paid`, {
      method: "PATCH", headers: { ...headers, "content-type": "application/json", prefer: "return=minimal" },
      body: JSON.stringify({ razorpay_order_id: order.id }),
    });
    if (!save.ok) return json({ error: "Could not save the Razorpay order" }, 502);
    return json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId, invoiceId: invoice.id });
  } catch (error) {
    console.error("razorpay-create-order failed", error);
    return json({ error: "Could not create payment order" }, 500);
  }
});

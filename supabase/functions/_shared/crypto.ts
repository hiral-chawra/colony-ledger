const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(sig);
}

export async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(message));
  return toHex(digest);
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA.length === 0 || normA.length !== normB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): Promise<boolean> {
  if (!params.orderId || !params.paymentId || !params.signature || !params.keySecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(
    params.keySecret,
    `${params.orderId}|${params.paymentId}`,
  );
  return timingSafeEqualHex(expected, params.signature);
}

export async function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): Promise<boolean> {
  if (!params.rawBody || !params.signature || !params.webhookSecret) {
    return false;
  }
  const expected = await computeHmacSha256Hex(params.webhookSecret, params.rawBody);
  return timingSafeEqualHex(expected, params.signature);
}

export function formatPaymentMethod(rawMethod?: string | null): string {
  const m = (rawMethod ?? "").trim().toLowerCase();
  switch (m) {
    case "upi":
      return "UPI";
    case "card":
      return "Card";
    case "netbanking":
      return "NetBanking";
    case "wallet":
      return "Wallet";
    case "emi":
      return "EMI";
    case "paylater":
      return "PayLater";
    case "":
      return "Online";
    default:
      return m.charAt(0).toUpperCase() + m.slice(1);
  }
}

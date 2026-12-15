export interface RazorpayOrder {
  id: string;
  amount: number; // in paise (INR * 100)
  amountInRupees: number;
  currency: "INR";
  receipt: string;
  description: string;
  notes?: Record<string, string>;
}

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  method: "UPI" | "Card" | "NetBanking" | "Wallet";
}

function randomToken(length = 14): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Creates a demo Razorpay order mirroring the backend `/api/payments/create-order` response.
 * When moving to production, replace this with a fetch() to your server endpoint.
 */
export function createDemoRazorpayOrder(params: {
  amountInRupees: number;
  receipt: string;
  description: string;
  notes?: Record<string, string>;
}): RazorpayOrder {
  return {
    id: `order_${randomToken(14)}`,
    amount: Math.round(params.amountInRupees * 100),
    amountInRupees: params.amountInRupees,
    currency: "INR",
    receipt: params.receipt,
    description: params.description,
    notes: params.notes,
  };
}

export function createDemoPaymentPayload(
  order: RazorpayOrder,
  method: RazorpaySuccessPayload["method"],
): RazorpaySuccessPayload {
  return {
    razorpay_order_id: order.id,
    razorpay_payment_id: `pay_${randomToken(14)}`,
    razorpay_signature: `sig_demo_${randomToken(24)}`,
    method,
  };
}

export function isLiveRazorpayConfigured(): boolean {
  const key = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
  return Boolean(key && typeof window !== "undefined" && (window as unknown as { Razorpay?: unknown }).Razorpay);
}

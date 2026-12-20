import { supabase } from "@/lib/supabase";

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

export interface CreateMaintenanceOrderParams {
  localInvoiceId: number;
  flatNo: string;
  residentName: string;
  month: string;
  amountInRupees: number;
  dueDate?: string;
  breakdown?: { item: string; amount: number }[];
}

export interface MaintenanceRazorpayOrderResponse {
  keyId: string;
  orderId: string;
  invoiceDbId: string;
  amount: number; // paise
  amountInRupees: number;
  currency: "INR";
  receipt: string;
  description: string;
  notes: Record<string, string>;
}

export interface RazorpayCheckoutCallbackPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifiedMaintenancePaymentResponse {
  verified: boolean;
  alreadyProcessed: boolean;
  payment: {
    id: string;
    invoiceId: string;
    localInvoiceId: number;
    ledgerEntryId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    method: string;
    amountPaise: number;
    amountInRupees: number;
    paidAt: string;
  };
}

export interface PaidServerInvoice {
  local_invoice_id: number;
  flat_no: string;
  month: string;
  paid_at: string | null;
  payment_method: string | null;
  reference_no: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (
    event: "payment.failed",
    handler: (response: { error?: { description?: string; reason?: string; code?: string } }) => void,
  ) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

function randomToken(length = 14): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Demo helper kept for Donations.tsx until fundraising is migrated.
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

export function getConfiguredRazorpayKeyId(): string | undefined {
  const raw = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
  const trimmed = raw?.trim();
  return trimmed || undefined;
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout can only run in a browser."));
  }

  if ((window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay) {
    return Promise.resolve();
  }

  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );

    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => {
          razorpayScriptPromise = null;
          reject(new Error("Failed to load Razorpay Checkout script."));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      if ((window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay) {
        resolve();
      } else {
        razorpayScriptPromise = null;
        reject(new Error("Razorpay Checkout loaded without initializing window.Razorpay."));
      }
    };
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error("Could not load Razorpay Checkout. Check your internet connection."));
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

async function invokePaymentEdgeFunction<T>(functionName: string, body: unknown): Promise<T> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error("Supabase environment variables are not configured.");
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(sessionError.message);
  }

  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error("Please sign in with your colony account before paying an invoice.");
  }

  const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/${functionName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabasePublishableKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Payment service request failed (${res.status}).`);
  }

  return payload as T;
}

export function createMaintenanceRazorpayOrder(
  params: CreateMaintenanceOrderParams,
): Promise<MaintenanceRazorpayOrderResponse> {
  return invokePaymentEdgeFunction<MaintenanceRazorpayOrderResponse>("create-razorpay-order", params);
}

export function verifyMaintenanceRazorpayPayment(
  payload: RazorpayCheckoutCallbackPayload,
): Promise<VerifiedMaintenancePaymentResponse> {
  return invokePaymentEdgeFunction<VerifiedMaintenancePaymentResponse>("verify-razorpay-payment", payload);
}

export async function openRazorpayCheckout(params: {
  order: MaintenanceRazorpayOrderResponse;
  merchantName: string;
  customerName: string;
  customerEmail?: string;
  onSuccess: (payload: RazorpayCheckoutCallbackPayload) => void;
  onFailure: (reason: string) => void;
  onDismiss?: () => void;
}): Promise<void> {
  await loadRazorpayCheckoutScript();

  const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (!RazorpayCtor) {
    throw new Error("Razorpay Checkout SDK is unavailable.");
  }

  const key = params.order.keyId || getConfiguredRazorpayKeyId();
  if (!key) {
    throw new Error("Razorpay Key ID is missing. Configure RAZORPAY_KEY_ID in Supabase secrets.");
  }

  let settled = false;

  const rzp = new RazorpayCtor({
    key,
    amount: params.order.amount,
    currency: params.order.currency,
    name: params.merchantName,
    description: params.order.description,
    order_id: params.order.orderId,
    prefill: {
      name: params.customerName,
      email: params.customerEmail?.trim() || undefined,
    },
    notes: params.order.notes,
    method: {
      upi: true,
      card: true,
      netbanking: true,
      wallet: true,
    },
    theme: {
      color: "#2563eb",
    },
    handler: (response: RazorpayCheckoutCallbackPayload) => {
      settled = true;
      params.onSuccess(response);
    },
    modal: {
      ondismiss: () => {
        if (!settled) {
          params.onDismiss?.();
        }
      },
    },
  });

  rzp.on("payment.failed", (response) => {
    settled = true;
    const message =
      response?.error?.description ||
      response?.error?.reason ||
      "Payment failed in Razorpay Checkout.";
    params.onFailure(message);
  });

  rzp.open();
}

export async function fetchPaidMaintenanceInvoicesFromSupabase(): Promise<PaidServerInvoice[]> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return [];

    const { data, error } = await supabase
      .from("maintenance_invoices")
      .select(
        "local_invoice_id, flat_no, month, paid_at, payment_method, reference_no, razorpay_order_id, razorpay_payment_id",
      )
      .eq("status", "paid");

    if (error || !Array.isArray(data)) return [];
    return data as PaidServerInvoice[];
  } catch {
    return [];
  }
}

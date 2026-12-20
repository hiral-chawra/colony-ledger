import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { handleVerifyPaymentRequest } from "../_shared/handlers.ts";
import type { SupabaseAdminClient } from "../_shared/handlers.ts";

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  }) as unknown as SupabaseAdminClient;

  return handleVerifyPaymentRequest(req, {
    env: {
      razorpayKeyId: Deno.env.get("RAZORPAY_KEY_ID"),
      razorpayKeySecret: Deno.env.get("RAZORPAY_KEY_SECRET"),
    },
    supabaseAdmin,
  });
});

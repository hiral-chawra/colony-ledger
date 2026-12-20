import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CheckCircle2, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import {
  createMaintenanceRazorpayOrder,
  fetchPaidMaintenanceInvoicesFromSupabase,
  getConfiguredRazorpayKeyId,
  openRazorpayCheckout,
  RazorpayCheckoutCallbackPayload,
  verifyMaintenanceRazorpayPayment,
} from "@/lib/razorpay";
import { useToast } from "@/hooks/use-toast";

type CheckoutStage = "idle" | "creating-order" | "checkout-open" | "verifying";

const PaymentCheckout = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser, invoices, colonyConfig, syncVerifiedInvoicePayment } = useColony();
  const [stage, setStage] = useState<CheckoutStage>("idle");

  const invoiceId = Number(id);
  const invoice = invoices.find((inv) => inv.id === invoiceId);
  const configuredKey = getConfiguredRazorpayKeyId();
  const isTestMode = configuredKey ? configuredKey.startsWith("rzp_test_") : true;

  // Reconcile if a delayed webhook already settled this invoice on the server
  useEffect(() => {
    if (!invoice || invoice.status === "paid") return;
    let active = true;

    fetchPaidMaintenanceInvoicesFromSupabase().then((paidRows) => {
      if (!active) return;
      const match = paidRows.find(
        (row) =>
          Number(row.local_invoice_id) === invoice.id &&
          row.flat_no.trim().toUpperCase() === invoice.flatNo.trim().toUpperCase() &&
          row.month.trim() === invoice.month.trim(),
      );
      if (match?.razorpay_order_id && match?.razorpay_payment_id) {
        syncVerifiedInvoicePayment({
          invoiceId: invoice.id,
          method: match.payment_method || "Online",
          razorpayOrderId: match.razorpay_order_id,
          razorpayPaymentId: match.razorpay_payment_id,
          paidAt: match.paid_at ?? undefined,
          flatNo: match.flat_no,
          month: match.month,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [invoice, syncVerifiedInvoicePayment]);

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="payment checkout" />;
  }

  if (!invoice) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader title="Invoice Not Found" backPath="/invoices" />
        <main className="max-w-xl mx-auto px-4 py-16">
          <Card>
            <CardHeader>
              <CardTitle>Could not find invoice #{id}</CardTitle>
              <CardDescription>It may have been removed or the link is invalid.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/invoices")}>Back to Invoices</Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const handleVerifiedSuccess = async (payload: RazorpayCheckoutCallbackPayload) => {
    setStage("verifying");
    try {
      const verification = await verifyMaintenanceRazorpayPayment(payload);
      if (!verification.verified || !verification.payment) {
        throw new Error("Server payment verification did not succeed.");
      }

      syncVerifiedInvoicePayment({
        invoiceId: invoice.id,
        method: verification.payment.method,
        razorpayOrderId: verification.payment.razorpayOrderId,
        razorpayPaymentId: verification.payment.razorpayPaymentId,
        razorpaySignature: payload.razorpay_signature,
        paidAt: verification.payment.paidAt,
        flatNo: invoice.flatNo,
        month: invoice.month,
      });

      toast({
        title: "Razorpay Payment Verified",
        description: `Paid ₹${invoice.amount.toLocaleString()} via ${verification.payment.method} (${verification.payment.razorpayPaymentId}).`,
      });
      navigate(`/invoice/${invoice.id}`);
    } catch (err) {
      toast({
        title: "Payment Verification Failed",
        description: err instanceof Error ? err.message : "Could not verify Razorpay signature.",
        variant: "destructive",
      });
    } finally {
      setStage("idle");
    }
  };

  const handleOpenRazorpay = async () => {
    if (stage !== "idle") return;
    setStage("creating-order");

    try {
      const order = await createMaintenanceRazorpayOrder({
        localInvoiceId: invoice.id,
        flatNo: invoice.flatNo,
        residentName: invoice.residentName,
        month: invoice.month,
        amountInRupees: invoice.amount,
        dueDate: invoice.dueDate,
        breakdown: invoice.breakdown,
      });

      setStage("checkout-open");
      await openRazorpayCheckout({
        order,
        merchantName: colonyConfig.colonyName,
        customerName: invoice.residentName,
        customerEmail: currentUser.email,
        onSuccess: (payload) => {
          void handleVerifiedSuccess(payload);
        },
        onFailure: (reason) => {
          setStage("idle");
          toast({
            title: "Payment Failed",
            description: reason,
            variant: "destructive",
          });
        },
        onDismiss: () => {
          setStage("idle");
          toast({
            title: "Payment Cancelled",
            description: "Razorpay checkout was closed before completing payment.",
          });
        },
      });
    } catch (err) {
      setStage("idle");
      toast({
        title: "Could Not Start Payment",
        description: err instanceof Error ? err.message : "Unable to initialize Razorpay checkout.",
        variant: "destructive",
      });
    }
  };

  const buttonLabel = (() => {
    switch (stage) {
      case "creating-order":
        return "Creating Secure Order...";
      case "checkout-open":
        return "Complete Payment in Razorpay...";
      case "verifying":
        return "Verifying Payment Signature...";
      default:
        return `Pay ₹${invoice.amount.toLocaleString()} with Razorpay`;
    }
  })();

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Pay Maintenance Invoice"
        subtitle={`${invoice.month} • Flat ${invoice.flatNo}`}
        backPath="/invoices"
      />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{invoice.month} Maintenance</CardTitle>
              <CardDescription>
                Resident: {invoice.residentName} • Due {invoice.dueDate}
              </CardDescription>
            </div>
            <Badge variant={invoice.status === "paid" ? "default" : "secondary"}>
              {invoice.status.toUpperCase()}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {invoice.breakdown.map((item, idx) => (
              <div key={idx} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{item.item}</span>
                <span className="font-medium">₹{item.amount.toLocaleString()}</span>
              </div>
            ))}
            <Separator />
            <div className="flex justify-between text-lg font-bold">
              <span>Total Payable</span>
              <span className="text-primary">₹{invoice.amount.toLocaleString()}</span>
            </div>
          </CardContent>
        </Card>

        {invoice.status === "paid" ? (
          <Card className="border-success/30 bg-success/5">
            <CardContent className="pt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-success" />
                <div>
                  <p className="font-semibold">This invoice is already paid</p>
                  <p className="text-sm text-muted-foreground">
                    Paid on {invoice.paidDate} via {invoice.paymentMethod ?? "Online"} ({invoice.referenceNo ?? "Recorded"})
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={() => navigate(`/invoice/${invoice.id}`)}>
                View Receipt Details
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Razorpay Checkout</CardTitle>
                  <CardDescription>
                    Pay securely via UPI, Cards, NetBanking, or Wallets
                    {colonyConfig.upiId ? ` • Official UPI: ${colonyConfig.upiId}` : ""}
                  </CardDescription>
                </div>
                <Badge variant="outline">{isTestMode ? "Test Mode" : "Razorpay Verified"}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted/40 border border-border text-sm">
                <ShieldCheck className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Server-Verified Razorpay Checkout</p>
                  <p className="text-xs text-muted-foreground">
                    Creates a signed Razorpay Order on Supabase, opens Razorpay Checkout (UPI, Debit/Credit Cards,
                    NetBanking, Wallets), and verifies payment signature and amount server-side before marking your
                    invoice paid.
                  </p>
                </div>
              </div>

              <Button
                onClick={handleOpenRazorpay}
                disabled={stage !== "idle"}
                className="w-full h-12 text-base font-semibold"
              >
                {stage !== "idle" ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4 mr-2" />
                )}
                {buttonLabel}
              </Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default PaymentCheckout;

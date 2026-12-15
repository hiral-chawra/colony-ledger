import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { RazorpayDemoModal } from "@/components/RazorpayDemoModal";
import { useColony } from "@/context/ColonyContext";
import { createDemoRazorpayOrder, RazorpayOrder, RazorpaySuccessPayload } from "@/lib/razorpay";
import { useToast } from "@/hooks/use-toast";

const PaymentCheckout = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser, invoices, colonyConfig, payInvoice } = useColony();
  const [activeOrder, setActiveOrder] = useState<RazorpayOrder | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="payment checkout" />;
  }

  const invoiceId = Number(id);
  const invoice = invoices.find((inv) => inv.id === invoiceId);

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

  const handleOpenRazorpay = () => {
    const order = createDemoRazorpayOrder({
      amountInRupees: invoice.amount,
      receipt: `inv_${invoice.id}_${invoice.flatNo}`,
      description: `${invoice.month} Maintenance (${invoice.flatNo})`,
      notes: { invoiceId: String(invoice.id), flatNo: invoice.flatNo },
    });
    setActiveOrder(order);
    setCheckoutOpen(true);
  };

  const handlePaymentSuccess = (payload: RazorpaySuccessPayload) => {
    payInvoice(invoice.id, payload.method, payload);
    toast({
      title: "Razorpay Payment Verified",
      description: `Paid ₹${invoice.amount.toLocaleString()} via ${payload.method} (${payload.razorpay_payment_id}).`,
    });
    navigate(`/invoice/${invoice.id}`);
  };

  const handlePaymentFailure = (reason: string) => {
    toast({
      title: "Payment Failed",
      description: reason,
      variant: "destructive",
    });
  };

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
                  <CardTitle>Razorpay Checkout (Demo)</CardTitle>
                  <CardDescription>
                    Pay securely via UPI, Cards, NetBanking, or Wallets • Official UPI: {colonyConfig.upiId}
                  </CardDescription>
                </div>
                <Badge variant="outline">Razorpay Ready</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-lg bg-muted/40 border border-border text-sm">
                <ShieldCheck className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Order → Checkout → Signature Verification Flow</p>
                  <p className="text-xs text-muted-foreground">
                    Generates a Razorpay Order ID, opens Demo Razorpay Checkout, and records{" "}
                    <code>razorpay_order_id</code> and <code>razorpay_payment_id</code> on your invoice and colony ledger.
                  </p>
                </div>
              </div>

              <Button onClick={handleOpenRazorpay} className="w-full h-12 text-base font-semibold">
                <CreditCard className="w-4 h-4 mr-2" />
                Pay ₹{invoice.amount.toLocaleString()} with Razorpay
              </Button>
            </CardContent>
          </Card>
        )}
      </main>

      <RazorpayDemoModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        order={activeOrder}
        merchantName={colonyConfig.colonyName}
        customerName={invoice.residentName}
        customerEmail={currentUser.email}
        upiId={colonyConfig.upiId}
        onSuccess={handlePaymentSuccess}
        onFailure={handlePaymentFailure}
      />
    </div>
  );
};

export default PaymentCheckout;

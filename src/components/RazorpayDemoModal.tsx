import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Building2, CreditCard, Landmark, ShieldCheck, Smartphone, Wallet, XCircle } from "lucide-react";
import {
  createDemoPaymentPayload,
  RazorpayOrder,
  RazorpaySuccessPayload,
} from "@/lib/razorpay";

interface RazorpayDemoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: RazorpayOrder | null;
  merchantName: string;
  customerName: string;
  customerEmail: string;
  upiId?: string;
  defaultMethod?: RazorpaySuccessPayload["method"];
  onSuccess: (payload: RazorpaySuccessPayload) => void;
  onFailure?: (reason: string) => void;
}

export const RazorpayDemoModal = ({
  open,
  onOpenChange,
  order,
  merchantName,
  customerName,
  customerEmail,
  upiId,
  defaultMethod = "UPI",
  onSuccess,
  onFailure,
}: RazorpayDemoModalProps) => {
  const [method, setMethod] = useState<RazorpaySuccessPayload["method"]>(defaultMethod);
  const [processing, setProcessing] = useState(false);

  if (!order) return null;

  const handleSimulateSuccess = () => {
    setProcessing(true);
    setTimeout(() => {
      setProcessing(false);
      const payload = createDemoPaymentPayload(order, method);
      onSuccess(payload);
      onOpenChange(false);
    }, 450);
  };

  const handleSimulateFailure = () => {
    onOpenChange(false);
    onFailure?.("Payment cancelled or declined in Razorpay demo checkout.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden">
        {/* Razorpay-style merchant header */}
        <div className="bg-primary text-primary-foreground p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-foreground/15 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <DialogHeader className="text-left space-y-0">
                  <DialogTitle className="text-lg text-primary-foreground">{merchantName}</DialogTitle>
                  <DialogDescription className="text-xs text-primary-foreground/80">
                    {order.description}
                  </DialogDescription>
                </DialogHeader>
              </div>
            </div>
            <Badge className="bg-primary-foreground/20 text-primary-foreground border-0 text-[10px]">
              Razorpay Demo
            </Badge>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <div>
              <p className="text-xs text-primary-foreground/80">Total Payable</p>
              <p className="text-2xl font-bold">₹{order.amountInRupees.toLocaleString()}</p>
            </div>
            <div className="text-right text-[11px] text-primary-foreground/80">
              <p>Order: {order.id}</p>
              <p>{customerName} • {customerEmail}</p>
            </div>
          </div>
        </div>

        {/* Method & simulation controls */}
        <div className="p-5 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Choose Payment Option
          </p>

          <RadioGroup
            value={method}
            onValueChange={(v) => setMethod(v as RazorpaySuccessPayload["method"])}
            className="space-y-2"
          >
            <label className="flex items-center gap-3 p-3 rounded-lg border border-border cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="UPI" id="rzp-upi" />
              <Smartphone className="w-4 h-4 text-primary" />
              <div className="flex-1">
                <Label htmlFor="rzp-upi" className="font-medium cursor-pointer">UPI / QR</Label>
                <p className="text-xs text-muted-foreground">GPay, PhonePe, Paytm {upiId ? `• ${upiId}` : ""}</p>
              </div>
            </label>
            <label className="flex items-center gap-3 p-3 rounded-lg border border-border cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="Card" id="rzp-card" />
              <CreditCard className="w-4 h-4 text-primary" />
              <div className="flex-1">
                <Label htmlFor="rzp-card" className="font-medium cursor-pointer">Card</Label>
                <p className="text-xs text-muted-foreground">Visa, Mastercard, RuPay</p>
              </div>
            </label>
            <label className="flex items-center gap-3 p-3 rounded-lg border border-border cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="NetBanking" id="rzp-nb" />
              <Landmark className="w-4 h-4 text-primary" />
              <div className="flex-1">
                <Label htmlFor="rzp-nb" className="font-medium cursor-pointer">NetBanking</Label>
                <p className="text-xs text-muted-foreground">HDFC, ICICI, SBI, Axis & more</p>
              </div>
            </label>
            <label className="flex items-center gap-3 p-3 rounded-lg border border-border cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="Wallet" id="rzp-wallet" />
              <Wallet className="w-4 h-4 text-primary" />
              <div className="flex-1">
                <Label htmlFor="rzp-wallet" className="font-medium cursor-pointer">Wallets</Label>
                <p className="text-xs text-muted-foreground">Amazon Pay, Mobikwik, Freecharge</p>
              </div>
            </label>
          </RadioGroup>

          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-md">
            <ShieldCheck className="w-4 h-4 text-success flex-shrink-0" />
            <span>
              Demo Gateway: returns <code>razorpay_order_id</code>, <code>razorpay_payment_id</code>, and <code>razorpay_signature</code> ready for backend verification.
            </span>
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={handleSimulateFailure}
              disabled={processing}
            >
              <XCircle className="w-4 h-4 mr-1.5 text-destructive" />
              Simulate Failure
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={handleSimulateSuccess}
              disabled={processing}
            >
              {processing ? "Verifying..." : `Pay ₹${order.amountInRupees.toLocaleString()}`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

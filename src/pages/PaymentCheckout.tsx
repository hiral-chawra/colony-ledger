import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle2, Clock, CreditCard, Eye, ShieldCheck, Upload } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { FileUploadField } from "@/components/FileUploadField";
import { FilePreviewDialog, PreviewableFile } from "@/components/FilePreviewDialog";
import { GuardRestricted } from "@/components/GuardRestricted";
import { RazorpayDemoModal } from "@/components/RazorpayDemoModal";
import { useColony } from "@/context/ColonyContext";
import { createDemoRazorpayOrder, RazorpayOrder, RazorpaySuccessPayload } from "@/lib/razorpay";
import { uploadColonyFile } from "@/lib/storage";
import { useToast } from "@/hooks/use-toast";

const PaymentCheckout = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser, invoices, colonyConfig, offlinePaymentProofs, payInvoice, submitOfflinePaymentProof } = useColony();
  const [activeOrder, setActiveOrder] = useState<RazorpayOrder | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [offlineMethod, setOfflineMethod] = useState("UPI");
  const [offlineRef, setOfflineRef] = useState("");
  const [offlineNotes, setOfflineNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null);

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

  if (currentUser.role === "resident" && currentUser.flatNo && invoice.flatNo !== currentUser.flatNo) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader title="Access Restricted" backPath="/invoices" />
        <main className="max-w-xl mx-auto px-4 py-16">
          <Card>
            <CardHeader>
              <CardTitle>Not Authorized for Flat {invoice.flatNo}</CardTitle>
              <CardDescription>
                Residents can only pay or upload proofs for their own flat ({currentUser.flatNo}).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/invoices")}>Back to My Invoices</Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const handleOpenRazorpay = () => {
    if (invoice.status === "paid") {
      toast({
        title: "Invoice Already Paid",
        description: `Invoice for ${invoice.month} (${invoice.flatNo}) is already settled.`,
      });
      return;
    }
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

  const invoiceProofs = offlinePaymentProofs.filter((p) => p.invoiceId === invoice.id);
  const hasPendingProof = invoiceProofs.some((p) => p.status === "pending");

  const handleSubmitOfflineProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile) {
      toast({
        title: "Screenshot Required",
        description: "Please attach your UPI or bank transfer screenshot before submitting.",
        variant: "destructive",
      });
      return;
    }

    setUploadingProof(true);
    try {
      const stored = await uploadColonyFile(proofFile, "payment-proofs", invoice.flatNo);
      submitOfflinePaymentProof({
        invoiceId: invoice.id,
        method: offlineMethod,
        referenceNo: offlineRef.trim(),
        notes: offlineNotes.trim() || undefined,
        proofAttachment: stored,
      });
      toast({
        title: "Payment Proof Submitted",
        description: "Sent to the Treasurer for offline payment reconciliation.",
      });
      setProofFile(null);
      setOfflineRef("");
      setOfflineNotes("");
    } catch (err) {
      toast({
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Could not upload payment proof.",
        variant: "destructive",
      });
    } finally {
      setUploadingProof(false);
    }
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
          <Tabs defaultValue="online" className="space-y-4">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="online">Pay Online (Razorpay)</TabsTrigger>
              <TabsTrigger value="offline">Upload Offline Payment Proof</TabsTrigger>
            </TabsList>

            <TabsContent value="online">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Razorpay Checkout (Demo)</CardTitle>
                      <CardDescription>
                        Pay securely via UPI, Cards, NetBanking, or Wallets • Official UPI: {colonyConfig.upiId || "Not set"}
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
            </TabsContent>

            <TabsContent value="offline">
              <Card>
                <CardHeader>
                  <CardTitle>Log Direct UPI / Bank Transfer</CardTitle>
                  <CardDescription>
                    Upload your UPI or bank transfer screenshot for Treasurer verification
                    {colonyConfig.upiId ? ` • Society UPI: ${colonyConfig.upiId}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {invoiceProofs.length > 0 && (
                    <div className="space-y-2">
                      {invoiceProofs.map((proof) => (
                        <div
                          key={proof.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/30 text-sm"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-primary" />
                            <div>
                              <p className="font-medium">
                                {proof.method} • Ref: {proof.referenceNo}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Submitted {proof.submittedAt} • {proof.proofAttachment.fileName}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={proof.status === "rejected" ? "destructive" : "secondary"}>
                              {proof.status.toUpperCase()}
                            </Badge>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPreviewFile({
                                  fileName: proof.proofAttachment.fileName,
                                  subtitle: `${proof.method} • Ref: ${proof.referenceNo}`,
                                  storageProvider: proof.proofAttachment.storageProvider,
                                  bucket: proof.proofAttachment.bucket,
                                  storagePath: proof.proofAttachment.storagePath,
                                  fileUrl: proof.proofAttachment.fileUrl,
                                  mimeType: proof.proofAttachment.mimeType,
                                })
                              }
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              View
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!hasPendingProof && (
                    <form onSubmit={handleSubmitOfflineProof} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label>Payment Method</Label>
                          <Select value={offlineMethod} onValueChange={setOfflineMethod}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="UPI">Direct UPI</SelectItem>
                              <SelectItem value="Bank Transfer">NEFT / IMPS / RTGS</SelectItem>
                              <SelectItem value="Cheque">Cheque</SelectItem>
                              <SelectItem value="Cash">Cash Receipt</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label>UTR / Transaction / Cheque No.</Label>
                          <Input
                            value={offlineRef}
                            onChange={(e) => setOfflineRef(e.target.value)}
                            placeholder="e.g., UTR40291837465"
                            required
                          />
                        </div>
                      </div>

                      <FileUploadField
                        label="Payment Screenshot / Slip"
                        value={proofFile}
                        onChange={setProofFile}
                        accept=".jpg,.jpeg,.png,.pdf"
                        hint="Drag and drop UPI or bank transfer screenshot (JPG, PNG, PDF · max 5 MB)"
                        disabled={uploadingProof}
                      />

                      <div className="space-y-1.5">
                        <Label>Notes (optional)</Label>
                        <Textarea
                          value={offlineNotes}
                          onChange={(e) => setOfflineNotes(e.target.value)}
                          placeholder="Paid from HDFC account / GPay..."
                        />
                      </div>

                      <Button type="submit" className="w-full h-11" disabled={uploadingProof}>
                        <Upload className="w-4 h-4 mr-2" />
                        {uploadingProof ? "Uploading Proof..." : "Submit Proof for Verification"}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </main>

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />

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

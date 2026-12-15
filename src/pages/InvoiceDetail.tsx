import { useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, CreditCard, CheckCircle2 } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import { openPrintableReceipt } from "@/lib/downloads";

const InvoiceDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { currentUser, invoices, colonyConfig } = useColony();

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="invoice details" />;
  }

  const invoice = invoices.find((inv) => inv.id === Number(id)) ?? invoices[0];
  if (!invoice) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader title="Invoice Details" backPath="/invoices" />
        <main className="max-w-4xl mx-auto px-4 py-12">
          <Button onClick={() => navigate("/invoices")}>Back to Invoices</Button>
        </main>
      </div>
    );
  }

  const isPaid = invoice.status === "paid";

  const handleDownloadReceipt = () => {
    openPrintableReceipt({
      title: `${colonyConfig.colonyName} - Maintenance Receipt`,
      subtitle: `Invoice #${invoice.id} • ${invoice.month}`,
      rows: [
        { label: "Resident", value: invoice.residentName },
        { label: "Flat Number", value: invoice.flatNo },
        { label: "Status", value: invoice.status.toUpperCase() },
        ...(invoice.paidDate ? [{ label: "Paid On", value: invoice.paidDate }] : []),
        ...(invoice.paymentMethod ? [{ label: "Payment Method", value: invoice.paymentMethod }] : []),
        ...(invoice.referenceNo ? [{ label: "Reference No", value: invoice.referenceNo }] : []),
        ...invoice.breakdown.map((b) => ({ label: b.item, value: `₹${b.amount.toLocaleString()}` })),
        { label: "Total Amount", value: `₹${invoice.amount.toLocaleString()}` },
      ],
      footer: `Official receipt issued by ${colonyConfig.colonyName}`,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Invoice Details"
        subtitle={`${invoice.month} • Flat ${invoice.flatNo}`}
        backPath="/invoices"
        rightSlot={
          <Badge className={isPaid ? "bg-success/10 text-success border-success/20" : "bg-yellow-500/10 text-yellow-700 border-yellow-500/20"}>
            {invoice.status.toUpperCase()}
          </Badge>
        }
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Invoice Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Invoice Period</p>
                  <p className="font-semibold">{invoice.month}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Flat Number</p>
                  <p className="font-semibold">{invoice.flatNo} ({invoice.residentName})</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Due Date</p>
                  <p className="font-semibold">{invoice.dueDate}</p>
                </div>
                {isPaid && (
                  <div>
                    <p className="text-sm text-muted-foreground">Paid On</p>
                    <p className="font-semibold text-success">{invoice.paidDate}</p>
                  </div>
                )}
              </div>
              {isPaid && invoice.referenceNo && (
                <div className="p-3 rounded-lg bg-success/5 border border-success/20 text-sm space-y-1">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" />
                    <span>
                      Paid via <strong>{invoice.paymentMethod ?? "Online"}</strong> • Reference: <code>{invoice.referenceNo}</code>
                    </span>
                  </div>
                  {(invoice.razorpayOrderId || invoice.razorpayPaymentId) && (
                    <p className="text-xs text-muted-foreground pl-6">
                      {invoice.razorpayOrderId ? `Order: ${invoice.razorpayOrderId}` : ""}
                      {invoice.razorpayOrderId && invoice.razorpayPaymentId ? " • " : ""}
                      {invoice.razorpayPaymentId ? `Payment ID: ${invoice.razorpayPaymentId}` : ""}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {invoice.breakdown.map((item, index) => (
                  <div key={index}>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-foreground">{item.item}</span>
                      <span className="font-semibold">₹{item.amount.toLocaleString()}</span>
                    </div>
                    {index < invoice.breakdown.length - 1 && <Separator />}
                  </div>
                ))}
                <Separator className="my-4" />
                <div className="flex justify-between items-center text-lg font-bold">
                  <span>Total Amount</span>
                  <span className="text-primary">₹{invoice.amount.toLocaleString()}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-4">
            {isPaid ? (
              <>
                <Button variant="outline" className="flex-1" onClick={handleDownloadReceipt}>
                  <Download className="w-4 h-4 mr-2" />
                  Download Receipt
                </Button>
                <Button variant="outline" className="flex-1" onClick={() => navigate("/payments")}>
                  View All Payments
                </Button>
              </>
            ) : (
              <Button className="w-full h-12" onClick={() => navigate(`/payment/${invoice.id}`)}>
                <CreditCard className="w-4 h-4 mr-2" />
                Pay ₹{invoice.amount.toLocaleString()} Now
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default InvoiceDetail;

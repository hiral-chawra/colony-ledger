import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Shield } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import { openPrintableReceipt } from "@/lib/downloads";

const Payments = () => {
  const navigate = useNavigate();
  const { currentUser, payments, colonyConfig } = useColony();

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="payment history" />;
  }

  const visiblePayments =
    currentUser.role === "resident"
      ? payments.filter((p) => p.flatNo === currentUser.flatNo)
      : payments;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Payment History"
        subtitle={
          currentUser.role === "resident"
            ? `All maintenance payments for Flat ${currentUser.flatNo}`
            : "All society maintenance payments"
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Past Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            {visiblePayments.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No payments recorded yet.</p>
            ) : (
            <div className="space-y-4">
              {visiblePayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <p className="font-semibold text-foreground">
                        {payment.month} • {payment.flatNo}
                      </p>
                      {payment.verified && (
                        <Badge variant="secondary" className="bg-success/10 text-success border-success/20">
                          <Shield className="w-3 h-3 mr-1" />
                          Verified
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                      <span>{payment.date}</span>
                      <span>Method: {payment.method}</span>
                      <span>Ref: {payment.referenceNo}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-lg font-semibold text-success">₹{payment.amount.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">Paid</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        openPrintableReceipt({
                          title: `${colonyConfig.colonyName} - Payment Receipt`,
                          subtitle: `${payment.month} • Flat ${payment.flatNo}`,
                          rows: [
                            { label: "Flat Number", value: payment.flatNo },
                            { label: "Billing Month", value: payment.month },
                            { label: "Payment Date", value: payment.date },
                            { label: "Payment Method", value: payment.method },
                            { label: "Reference Number", value: payment.referenceNo },
                            { label: "Amount Paid", value: `₹${payment.amount.toLocaleString()}` },
                          ],
                        })
                      }
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Receipt
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            )}
          </CardContent>
        </Card>

        <div className="mt-6 text-center">
          <Button variant="outline" onClick={() => navigate("/invoices")}>
            View All Invoices
          </Button>
        </div>
      </main>
    </div>
  );
};

export default Payments;

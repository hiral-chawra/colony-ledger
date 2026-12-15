import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileText, Filter } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";

const Invoices = () => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("all");
  const { currentUser, invoices } = useColony();

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="maintenance invoices" />;
  }

  const visibleInvoices =
    currentUser.role === "resident"
      ? invoices.filter((inv) => inv.flatNo === currentUser.flatNo)
      : invoices;

  const filteredInvoices = visibleInvoices.filter((inv) => {
    if (filter === "all") return true;
    return inv.status === filter;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "paid":
        return "bg-success/10 text-success border-success/20";
      case "pending":
        return "bg-yellow-500/10 text-yellow-700 border-yellow-500/20";
      case "overdue":
        return "bg-destructive/10 text-destructive border-destructive/20";
      default:
        return "bg-muted";
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Maintenance Invoices"
        subtitle={
          currentUser.role === "resident"
            ? `Bills for Flat ${currentUser.flatNo}`
            : "All society maintenance bills"
        }
        rightSlot={
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {filteredInvoices.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-2">
              <FileText className="w-10 h-10 text-muted-foreground mx-auto" />
              <p className="font-semibold text-foreground">No maintenance invoices found</p>
              <p className="text-sm text-muted-foreground">
                Committee members can configure billing rules and generate monthly invoices from the Admin Panel.
              </p>
            </CardContent>
          </Card>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredInvoices.map((invoice) => (
            <Card key={invoice.id} className="hover:shadow-lg transition-all">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">{invoice.month}</CardTitle>
                  <Badge className={getStatusColor(invoice.status)}>
                    {invoice.status.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Flat No:</span>
                    <span className="font-medium">
                      {invoice.flatNo} ({invoice.residentName})
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Amount:</span>
                    <span className="font-semibold text-lg">₹{invoice.amount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Due Date:</span>
                    <span className="font-medium">{invoice.dueDate}</span>
                  </div>
                  {invoice.paidDate && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Paid On:</span>
                      <span className="font-medium text-success">{invoice.paidDate}</span>
                    </div>
                  )}
                  <div className="pt-4 flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => navigate(`/invoice/${invoice.id}`)}
                    >
                      <FileText className="w-4 h-4 mr-2" />
                      View Details
                    </Button>
                    {invoice.status !== "paid" && (
                      <Button
                        className="flex-1"
                        onClick={() => navigate(`/payment/${invoice.id}`)}
                      >
                        Pay Now
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        )}
      </main>
    </div>
  );
};

export default Invoices;

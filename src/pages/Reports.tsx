import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Calculator, Download, FileText, TrendingDown, TrendingUp, AlertCircle, CheckCircle2 } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { DashboardCharts, ExpenseCategoryPoint, MonthlySummaryPoint } from "@/components/DashboardCharts";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import { downloadCsv } from "@/lib/downloads";
import { downloadMonthlyStatementPdf, downloadPaymentReceiptPdf } from "@/lib/pdf";
import { useToast } from "@/hooks/use-toast";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function toMonthLabel(isoDate: string): string {
  const [y, m] = isoDate.split("-");
  const monthIdx = Number(m) - 1;
  if (!y || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${MONTH_NAMES[monthIdx]} ${y}`;
}

const Reports = () => {
  const navigate = useNavigate();
  const { currentUser, invoices, payments, ledgerTransactions, colonyConfig } = useColony();
  const { toast } = useToast();

  const currentMonthLabel = `${MONTH_NAMES[new Date().getMonth()]} ${new Date().getFullYear()}`;

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    invoices.forEach((inv) => set.add(inv.month));
    ledgerTransactions.forEach((t) => set.add(toMonthLabel(t.date)));
    if (set.size === 0) set.add(currentMonthLabel);
    return Array.from(set);
  }, [invoices, ledgerTransactions, currentMonthLabel]);

  const [selectedMonth, setSelectedMonth] = useState<string>(availableMonths[0] ?? currentMonthLabel);

  const monthlyChartData: MonthlySummaryPoint[] = useMemo(() => {
    return availableMonths.slice(-12).map((m) => {
      const mInvoices = invoices.filter((inv) => inv.month === m);
      const billed = mInvoices.reduce((s, inv) => s + inv.amount, 0);
      const collected = mInvoices
        .filter((inv) => inv.status === "paid")
        .reduce((s, inv) => s + inv.amount, 0);
      const exp = ledgerTransactions
        .filter((t) => t.type === "expense" && toMonthLabel(t.date) === m)
        .reduce((s, t) => s + t.amount, 0);
      return { month: m, billed, collected, expenses: exp };
    });
  }, [availableMonths, invoices, ledgerTransactions]);

  const expenseBreakdownData: ExpenseCategoryPoint[] = useMemo(() => {
    const totals = ledgerTransactions
      .filter((t) => t.type === "expense" && toMonthLabel(t.date) === selectedMonth)
      .reduce<Record<string, number>>((acc, t) => {
        const cat = t.category || "other";
        acc[cat] = (acc[cat] ?? 0) + t.amount;
        return acc;
      }, {});
    return Object.entries(totals).map(([category, amount]) => ({
      category: category.charAt(0).toUpperCase() + category.slice(1),
      amount,
    }));
  }, [ledgerTransactions, selectedMonth]);

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="financial reports and monthly accounts" />;
  }

  const monthInvoices = invoices.filter((inv) => inv.month === selectedMonth);
  const billedTotal = monthInvoices.reduce((s, inv) => s + inv.amount, 0);
  const collectedMaintenance = monthInvoices
    .filter((inv) => inv.status === "paid")
    .reduce((s, inv) => s + inv.amount, 0);
  const pendingMaintenance = monthInvoices
    .filter((inv) => inv.status !== "paid")
    .reduce((s, inv) => s + inv.amount, 0);
  const paidFlatsCount = monthInvoices.filter((inv) => inv.status === "paid").length;
  const unpaidFlatsCount = monthInvoices.length - paidFlatsCount;
  const collectionPct = billedTotal > 0 ? Math.round((collectedMaintenance / billedTotal) * 100) : 0;

  const monthLedger = ledgerTransactions.filter((t) => toMonthLabel(t.date) === selectedMonth);
  const monthLedgerIncome = monthLedger.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const monthLedgerExpense = monthLedger.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  // Combine collected maintenance + non-maintenance ledger income if ledger doesn't already mirror invoice
  const otherMonthIncome = monthLedger
    .filter((t) => t.type === "income" && !t.description.startsWith("Maintenance - "))
    .reduce((s, t) => s + t.amount, 0);
  const totalCountedIncome = Math.max(monthLedgerIncome, collectedMaintenance + otherMonthIncome);
  const netMonthlyBalance = totalCountedIncome - monthLedgerExpense;

  const expenseByCategory = monthLedger
    .filter((t) => t.type === "expense")
    .reduce<Record<string, number>>((acc, t) => {
      const cat = t.category || "other";
      acc[cat] = (acc[cat] ?? 0) + t.amount;
      return acc;
    }, {});

  const allTimeIncome = ledgerTransactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const allTimeExpense = ledgerTransactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  const visiblePayments =
    currentUser.role === "resident"
      ? payments.filter((p) => p.flatNo === currentUser.flatNo)
      : payments;

  const handleDownloadMonthlyStatement = () => {
    downloadMonthlyStatementPdf({
      colonyName: colonyConfig.colonyName,
      monthLabel: selectedMonth,
      billedTotal,
      collectedTotal: collectedMaintenance,
      pendingTotal: pendingMaintenance,
      collectionPct,
      countedIncome: totalCountedIncome,
      approvedExpense: monthLedgerExpense,
      netBalance: netMonthlyBalance,
      invoices: monthInvoices.map((inv) => ({
        flatNo: inv.flatNo,
        residentName: inv.residentName,
        amount: inv.amount,
        status: inv.status,
        paidDate: inv.paidDate,
        method: inv.paymentMethod,
      })),
      expenseCategories: Object.entries(expenseByCategory).map(([category, amount]) => ({
        category,
        amount,
      })),
    });
    toast({ title: "PDF Statement Downloaded", description: `Saved monthly statement for ${selectedMonth}.` });
  };

  const handleExportMonthlyCsv = () => {
    downloadCsv(
      `monthly-accounts-${selectedMonth.toLowerCase().replace(/\s+/g, "-")}.csv`,
      ["FlatNo", "Resident", "Month", "Amount", "Status", "PaidDate", "Method", "Reference"],
      monthInvoices.map((inv) => [
        inv.flatNo,
        inv.residentName,
        inv.month,
        inv.amount,
        inv.status,
        inv.paidDate ?? "",
        inv.paymentMethod ?? "",
        inv.referenceNo ?? "",
      ]),
    );
    toast({ title: "Monthly Tally Exported", description: `Downloaded CSV for ${selectedMonth}.` });
  };

  const handleExportAllLedgerCsv = () => {
    downloadCsv(
      "colony-financial-report.csv",
      ["Date", "Type", "Description", "Category", "Amount"],
      ledgerTransactions.map((t) => [t.date, t.type, t.description, t.category ?? "", t.amount]),
    );
    toast({ title: "Report Downloaded", description: "Exported colony-financial-report.csv" });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Auto Monthly Accounts & Reports"
        subtitle="Monthly maintenance money counting, collection rate, expenses, and receipts"
        rightSlot={
          <Button variant="outline" size="sm" onClick={handleExportAllLedgerCsv}>
            <Download className="w-4 h-4 mr-2" />
            Export Full Ledger CSV
          </Button>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Tabs defaultValue="monthly" className="space-y-6">
          <TabsList>
            <TabsTrigger value="monthly">Auto Monthly Accounts</TabsTrigger>
            <TabsTrigger value="receipts">Payment Receipts ({visiblePayments.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="monthly" className="space-y-6">
            {/* Month Picker & Statement Export */}
            <Card>
              <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Calculator className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <CardTitle>Monthly Maintenance Counting — {selectedMonth}</CardTitle>
                    <CardDescription>
                      Automated tally of maintenance billed, collected, pending dues, and colony expenses
                    </CardDescription>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableMonths.map((m) => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={handleExportMonthlyCsv}>
                    <Download className="w-4 h-4 mr-1" />
                    CSV
                  </Button>
                  <Button size="sm" onClick={handleDownloadMonthlyStatement}>
                    <FileText className="w-4 h-4 mr-1" />
                    Download PDF Statement
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-lg border border-border bg-card">
                    <p className="text-xs text-muted-foreground">Total Billed ({monthInvoices.length} flats)</p>
                    <p className="text-2xl font-bold mt-1">₹{billedTotal.toLocaleString()}</p>
                  </div>
                  <div className="p-4 rounded-lg border border-success/20 bg-success/5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">Collected ({paidFlatsCount} flats)</p>
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    </div>
                    <p className="text-2xl font-bold text-success mt-1">₹{collectedMaintenance.toLocaleString()}</p>
                  </div>
                  <div className="p-4 rounded-lg border border-destructive/20 bg-destructive/5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">Pending / Overdue ({unpaidFlatsCount} flats)</p>
                      <AlertCircle className="w-4 h-4 text-destructive" />
                    </div>
                    <p className="text-2xl font-bold text-destructive mt-1">₹{pendingMaintenance.toLocaleString()}</p>
                  </div>
                  <div className="p-4 rounded-lg border border-primary/20 bg-primary/5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground">Net Monthly Surplus</p>
                      {netMonthlyBalance >= 0 ? (
                        <TrendingUp className="w-4 h-4 text-success" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-destructive" />
                      )}
                    </div>
                    <p className="text-2xl font-bold text-primary mt-1">₹{netMonthlyBalance.toLocaleString()}</p>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-muted-foreground">Maintenance Collection Progress</span>
                    <span className="font-semibold">{collectionPct}% collected</span>
                  </div>
                  <Progress value={collectionPct} className="h-3" />
                </div>
              </CardContent>
            </Card>

            <DashboardCharts
              monthlyData={monthlyChartData}
              expenseBreakdown={expenseBreakdownData}
            />

            {/* Flat-by-Flat Maintenance Tally + Category Expenses */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Flat-by-Flat Collection Count ({selectedMonth})</CardTitle>
                  <CardDescription>Live payment status for every billed flat</CardDescription>
                </CardHeader>
                <CardContent>
                  {monthInvoices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No maintenance invoices generated for {selectedMonth} yet.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Flat</TableHead>
                          <TableHead>Resident</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {monthInvoices.map((inv) => (
                          <TableRow key={inv.id}>
                            <TableCell className="font-medium">{inv.flatNo}</TableCell>
                            <TableCell>{inv.residentName}</TableCell>
                            <TableCell>₹{inv.amount.toLocaleString()}</TableCell>
                            <TableCell>
                              <Badge
                                variant={inv.status === "paid" ? "default" : inv.status === "overdue" ? "destructive" : "secondary"}
                              >
                                {inv.status.toUpperCase()}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {inv.status === "paid" ? (
                                <Button size="sm" variant="ghost" onClick={() => navigate(`/invoice/${inv.id}`)}>
                                  Receipt
                                </Button>
                              ) : (
                                <Button size="sm" variant="outline" onClick={() => navigate(`/payment/${inv.id}`)}>
                                  Pay
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Monthly Income & Expense Summary</CardTitle>
                  <CardDescription>{selectedMonth} accounting breakdown</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Counted Income</span>
                      <span className="font-semibold text-success">+₹{totalCountedIncome.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Approved Expenses</span>
                      <span className="font-semibold text-destructive">-₹{monthLedgerExpense.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border space-y-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">Expenses by Category</p>
                    {Object.keys(expenseByCategory).length === 0 ? (
                      <p className="text-xs text-muted-foreground">No expenses recorded in {selectedMonth}.</p>
                    ) : (
                      Object.entries(expenseByCategory).map(([cat, amt]) => (
                        <div key={cat} className="flex justify-between text-sm">
                          <span className="capitalize text-muted-foreground">{cat}</span>
                          <span className="font-medium">₹{amt.toLocaleString()}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-3 border-t border-border text-xs text-muted-foreground space-y-1">
                    <p>All-time Colony Income: <strong>₹{allTimeIncome.toLocaleString()}</strong></p>
                    <p>All-time Colony Expense: <strong>₹{allTimeExpense.toLocaleString()}</strong></p>
                    <p>Current Colony Reserve: <strong>₹{(allTimeIncome - allTimeExpense).toLocaleString()}</strong></p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="receipts">
            {visiblePayments.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No payment receipts recorded yet.
                </CardContent>
              </Card>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visiblePayments.map((payment) => (
                <Card key={payment.id} className="hover:shadow-lg transition-all">
                  <CardHeader>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                        <FileText className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <CardTitle className="text-lg">
                          {payment.month} Payment Receipt ({payment.flatNo})
                        </CardTitle>
                        <CardDescription className="text-sm">
                          {payment.date} • ₹{payment.amount.toLocaleString()} ({payment.method})
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={() => downloadPaymentReceiptPdf(colonyConfig.colonyName, payment)}
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Download PDF Receipt
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Reports;

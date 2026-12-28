import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Filter,
  MessageSquare,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Upload,
  Wallet,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileUploadField } from "@/components/FileUploadField";
import { RazorpayDemoModal } from "@/components/RazorpayDemoModal";
import { useColony } from "@/context/ColonyContext";
import { downloadPaymentReceiptPdf, downloadReceiptPdf } from "@/lib/pdf";
import { createDemoRazorpayOrder, RazorpayOrder, RazorpaySuccessPayload } from "@/lib/razorpay";
import { uploadColonyFile } from "@/lib/storage";
import { useToast } from "@/hooks/use-toast";

export type TimeframeOption = "6m" | "fy" | "custom";

export interface DashboardFilters {
  timeframe: TimeframeOption;
  customMonth: string; // YYYY-MM
  wing: string; // "all" or block name
  category: string; // "all" or expense category
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseMonthLabelDate(label: string): Date {
  const iso = /^(\d{4})-(\d{2})/.exec(label.trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, 1);
  }
  const parts = label.trim().split(/\s+/);
  const mIdx = MONTH_INDEX[parts[0]?.toLowerCase() ?? ""];
  const yr = Number(parts[1]) || new Date().getFullYear();
  if (mIdx !== undefined) return new Date(yr, mIdx, 1);
  return new Date();
}

function matchesTimeframe(dateValue: Date, filters: DashboardFilters): boolean {
  const now = new Date();
  if (filters.timeframe === "custom" && filters.customMonth) {
    const [y, m] = filters.customMonth.split("-").map(Number);
    return dateValue.getFullYear() === y && dateValue.getMonth() === m - 1;
  }
  if (filters.timeframe === "fy") {
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const fyStart = new Date(fyStartYear, 3, 1);
    const fyEnd = new Date(fyStartYear + 1, 2, 31, 23, 59, 59);
    return dateValue >= fyStart && dateValue <= fyEnd;
  }
  // Default: Last 6 months
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  return dateValue >= sixMonthsAgo;
}

function extractWing(flatNo: string): string {
  return flatNo.trim().toUpperCase().split("-")[0] || "A";
}

export function useFilteredDashboardData(filters: DashboardFilters) {
  const {
    invoices,
    expenses,
    ledgerTransactions,
    complaints,
    visitors,
    payments,
    offlinePaymentProofs,
  } = useColony();

  const query = useQuery({
    queryKey: [
      "colony-dashboard",
      filters.timeframe,
      filters.customMonth,
      filters.wing,
      filters.category,
      invoices.length,
      expenses.length,
      ledgerTransactions.length,
      complaints.length,
      visitors.length,
      payments.length,
      offlinePaymentProofs.length,
    ],
    queryFn: () => {
      const filteredInvoices = invoices.filter((inv) => {
        const d = parseMonthLabelDate(inv.month);
        const wingMatch = filters.wing === "all" || extractWing(inv.flatNo) === filters.wing;
        return matchesTimeframe(d, filters) && wingMatch;
      });

      const filteredExpenses = expenses.filter((exp) => {
        const d = new Date(exp.date);
        const catMatch =
          filters.category === "all" || (exp.category || "other") === filters.category;
        return matchesTimeframe(d, filters) && catMatch;
      });

      const filteredLedger = ledgerTransactions.filter((tx) => {
        const d = new Date(tx.date);
        const catMatch =
          filters.category === "all" ||
          tx.type === "income" ||
          (tx.category || "other") === filters.category;
        return matchesTimeframe(d, filters) && catMatch;
      });

      const filteredComplaints = complaints.filter((c) => {
        const d = new Date(c.date);
        const wingMatch =
          filters.wing === "all" ||
          c.submittedBy === "Anonymous" ||
          extractWing(c.submittedBy) === filters.wing;
        return matchesTimeframe(d, filters) && wingMatch;
      });

      const filteredVisitors = visitors.filter(
        (v) => filters.wing === "all" || extractWing(v.flat) === filters.wing,
      );

      // KPIs
      const pendingDues = filteredInvoices
        .filter((i) => i.status !== "paid")
        .reduce((s, i) => s + i.amount, 0);
      const totalBilled = filteredInvoices.reduce((s, i) => s + i.amount, 0);
      const totalCollected = filteredInvoices
        .filter((i) => i.status === "paid")
        .reduce((s, i) => s + i.amount, 0);
      const collectionRate =
        totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

      const totalIncome = filteredLedger
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
      const totalExpense = filteredLedger
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      const colonyReserve = totalIncome - totalExpense;
      const openComplaints = filteredComplaints.filter((c) => c.status !== "resolved").length;

      // Month-over-month deltas
      const now = new Date();
      const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

      const thisMonthInvoices = invoices.filter((i) => {
        const d = parseMonthLabelDate(i.month);
        return d.getFullYear() === thisMonthStart.getFullYear() && d.getMonth() === thisMonthStart.getMonth();
      });
      const prevMonthInvoices = invoices.filter((i) => {
        const d = parseMonthLabelDate(i.month);
        return d.getFullYear() === prevMonthStart.getFullYear() && d.getMonth() === prevMonthStart.getMonth();
      });

      const pctDelta = (curr: number, prev: number) => {
        if (prev === 0) return curr > 0 ? 100 : 0;
        return Number((((curr - prev) / prev) * 100).toFixed(1));
      };

      const currRate =
        thisMonthInvoices.length > 0
          ? (thisMonthInvoices.filter((i) => i.status === "paid").length / thisMonthInvoices.length) * 100
          : 0;
      const prevRate =
        prevMonthInvoices.length > 0
          ? (prevMonthInvoices.filter((i) => i.status === "paid").length / prevMonthInvoices.length) * 100
          : 0;

      const currPending = thisMonthInvoices
        .filter((i) => i.status !== "paid")
        .reduce((s, i) => s + i.amount, 0);
      const prevPending = prevMonthInvoices
        .filter((i) => i.status !== "paid")
        .reduce((s, i) => s + i.amount, 0);

      return {
        filteredInvoices,
        filteredExpenses,
        filteredLedger,
        filteredComplaints,
        filteredVisitors,
        kpis: {
          pendingDues,
          pendingDuesDelta: pctDelta(currPending, prevPending),
          collectionRate,
          collectionRateDelta: Number((currRate - prevRate).toFixed(1)),
          colonyReserve,
          reserveDelta: pctDelta(totalIncome, Math.max(1, totalExpense)),
          openComplaints,
          complaintsDelta: filteredComplaints.filter((c) => c.status === "open").length,
        },
      };
    },
    staleTime: 0,
  });

  return query.data;
}

export function GlobalFilterBar({
  filters,
  onChange,
}: {
  filters: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
}) {
  const { colonyConfig, residents } = useColony();

  const wings = useMemo(() => {
    const set = new Set<string>();
    colonyConfig.blocks.forEach((b) => set.add(b.name.toUpperCase()));
    residents.forEach((r) => set.add(extractWing(r.flatNo)));
    return Array.from(set).sort();
  }, [colonyConfig.blocks, residents]);

  return (
    <Card className="mb-6 border-border/60 bg-card/80 backdrop-blur-sm">
      <CardContent className="py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Filter className="w-4 h-4 text-primary" />
          <span>Dashboard Scope</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={filters.timeframe}
            onValueChange={(v) => onChange({ ...filters, timeframe: v as TimeframeOption })}
          >
            <SelectTrigger className="h-9 w-44">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="6m">Last 6 Months</SelectItem>
              <SelectItem value="fy">Financial Year</SelectItem>
              <SelectItem value="custom">Custom Month</SelectItem>
            </SelectContent>
          </Select>

          {filters.timeframe === "custom" && (
            <Input
              type="month"
              className="h-9 w-40"
              value={filters.customMonth}
              onChange={(e) => onChange({ ...filters, customMonth: e.target.value })}
            />
          )}

          <Select
            value={filters.wing}
            onValueChange={(v) => onChange({ ...filters, wing: v })}
          >
            <SelectTrigger className="h-9 w-36">
              <Building2 className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="All Wings" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Wings</SelectItem>
              {wings.map((w) => (
                <SelectItem key={w} value={w}>
                  Block {w}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.category}
            onValueChange={(v) => onChange({ ...filters, category: v })}
          >
            <SelectTrigger className="h-9 w-40">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
              <SelectItem value="repairs">Repairs</SelectItem>
              <SelectItem value="security">Security</SelectItem>
              <SelectItem value="utilities">Utilities</SelectItem>
              <SelectItem value="cleaning">Cleaning</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}

function DeltaBadge({ delta, suffix = "% vs last month", invertPositive = false }: { delta: number; suffix?: string; invertPositive?: boolean }) {
  const isGood = invertPositive ? delta <= 0 : delta >= 0;
  const sign = delta > 0 ? "+" : "";
  return (
    <Badge
      variant="secondary"
      className={`text-[11px] font-medium ${
        isGood ? "bg-success/10 text-success border-success/20" : "bg-destructive/10 text-destructive border-destructive/20"
      }`}
    >
      {delta >= 0 ? (
        <ArrowUpRight className="w-3 h-3 mr-0.5" />
      ) : (
        <ArrowDownRight className="w-3 h-3 mr-0.5" />
      )}
      {sign}
      {delta}
      {suffix}
    </Badge>
  );
}

export function KpiSummaryStrip({ filters }: { filters: DashboardFilters }) {
  const data = useFilteredDashboardData(filters);
  const kpis = data?.kpis ?? {
    pendingDues: 0,
    pendingDuesDelta: 0,
    collectionRate: 0,
    collectionRateDelta: 0,
    colonyReserve: 0,
    reserveDelta: 0,
    openComplaints: 0,
    complaintsDelta: 0,
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Pending Dues</CardTitle>
          <Receipt className="w-4 h-4 text-destructive" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold">₹{kpis.pendingDues.toLocaleString("en-IN")}</div>
          <DeltaBadge delta={kpis.pendingDuesDelta} invertPositive />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Collection Rate</CardTitle>
          <TrendingUp className="w-4 h-4 text-success" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold">{kpis.collectionRate}%</div>
          <DeltaBadge delta={kpis.collectionRateDelta} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Colony Reserve</CardTitle>
          <Wallet className="w-4 h-4 text-primary" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold">₹{kpis.colonyReserve.toLocaleString("en-IN")}</div>
          <DeltaBadge delta={kpis.reserveDelta} suffix="% income/exp" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Open Complaints</CardTitle>
          <MessageSquare className="w-4 h-4 text-yellow-600" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold">{kpis.openComplaints}</div>
          <Badge variant="outline" className="text-[11px]">
            {kpis.complaintsDelta} unassigned / open
          </Badge>
        </CardContent>
      </Card>
    </div>
  );
}

export function DashboardAlertBanner({ mode }: { mode: "resident" | "secretary" }) {
  const navigate = useNavigate();
  const { currentUser, invoices, expenses, offlinePaymentProofs } = useColony();

  if (mode === "secretary") {
    const pendingExpenses = expenses.filter((e) => e.status === "pending").length;
    const pendingProofs = offlinePaymentProofs.filter((p) => p.status === "pending").length;
    if (pendingExpenses === 0 && pendingProofs === 0) return null;

    return (
      <Alert className="mb-6 border-primary/30 bg-primary/5">
        <ShieldAlert className="h-4 w-4 text-primary" />
        <AlertTitle className="font-semibold">Action Required in Committee Queue</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3 mt-1">
          <span>
            {pendingExpenses} pending Maker-Checker expense approval{pendingExpenses === 1 ? "" : "s"} and{" "}
            {pendingProofs} offline payment proof{pendingProofs === 1 ? "" : "s"} awaiting reconciliation.
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate("/invoices")}>
            Review Invoices
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const pendingInvoice =
    currentUser.role === "resident" && currentUser.flatNo
      ? invoices.find((inv) => inv.flatNo === currentUser.flatNo && inv.status !== "paid")
      : invoices.find((inv) => inv.flatNo === currentUser.flatNo && inv.status !== "paid") ??
        invoices.find((inv) => inv.status !== "paid");

  if (!pendingInvoice) return null;

  const dueMs = new Date(pendingInvoice.dueDate).getTime();
  const daysDiff = Number.isFinite(dueMs)
    ? Math.ceil((dueMs - Date.now()) / 86400000)
    : null;

  const countdownLabel =
    daysDiff === null
      ? `Due by ${pendingInvoice.dueDate}`
      : daysDiff < 0
      ? `Overdue by ${Math.abs(daysDiff)} day${Math.abs(daysDiff) === 1 ? "" : "s"}`
      : daysDiff === 0
      ? "Due today"
      : `${daysDiff} day${daysDiff === 1 ? "" : "s"} remaining until due date (${pendingInvoice.dueDate})`;

  return (
    <Alert className="mb-6 border-destructive/30 bg-destructive/5">
      <AlertTriangle className="h-4 w-4 text-destructive" />
      <AlertTitle className="font-semibold">
        Maintenance Due: ₹{pendingInvoice.amount.toLocaleString("en-IN")} ({pendingInvoice.month})
      </AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3 mt-1">
        <span>{countdownLabel}</span>
        <Button size="sm" onClick={() => navigate(`/payment/${pendingInvoice.id}`)}>
          Pay Now
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function QuickActionsDock() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    currentUser,
    colonyConfig,
    invoices,
    payments,
    payInvoice,
    submitOfflinePaymentProof,
  } = useColony();

  const [activeOrder, setActiveOrder] = useState<RazorpayOrder | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [proofDialogOpen, setProofDialogOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>("");
  const [offlineMethod, setOfflineMethod] = useState("UPI");
  const [offlineRef, setOfflineRef] = useState("");
  const [offlineNotes, setOfflineNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const unpaidInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status !== "paid" &&
          (!currentUser.flatNo || inv.flatNo === currentUser.flatNo),
      ),
    [invoices, currentUser.flatNo],
  );

  const targetInvoice =
    currentUser.role === "resident" && currentUser.flatNo
      ? unpaidInvoices[0]
      : unpaidInvoices[0] ?? invoices.find((inv) => inv.status !== "paid");
  const latestPayment =
    currentUser.role === "resident" && currentUser.flatNo
      ? payments.find((p) => p.flatNo === currentUser.flatNo)
      : payments.find((p) => !currentUser.flatNo || p.flatNo === currentUser.flatNo) ?? payments[0];

  const handleQuickPay = () => {
    if (!targetInvoice) {
      toast({
        title: "No Pending Invoices",
        description: "All maintenance dues are settled.",
      });
      return;
    }
    const order = createDemoRazorpayOrder({
      amountInRupees: targetInvoice.amount,
      receipt: `inv_${targetInvoice.id}_${targetInvoice.flatNo}`,
      description: `${targetInvoice.month} Maintenance (${targetInvoice.flatNo})`,
      notes: { invoiceId: String(targetInvoice.id), flatNo: targetInvoice.flatNo },
    });
    setActiveOrder(order);
    setCheckoutOpen(true);
  };

  const handlePaymentSuccess = (payload: RazorpaySuccessPayload) => {
    if (!targetInvoice) return;
    payInvoice(targetInvoice.id, payload.method, payload);
    toast({
      title: "Payment Verified",
      description: `Paid ₹${targetInvoice.amount.toLocaleString("en-IN")} via ${payload.method}.`,
    });
  };

  const handleOpenProofDialog = () => {
    const firstUnpaid = unpaidInvoices[0] ?? invoices.find((inv) => inv.status !== "paid");
    if (!firstUnpaid) {
      toast({
        title: "No Pending Invoices",
        description: "There are no unpaid invoices to upload a proof for.",
      });
      return;
    }
    setSelectedInvoiceId(String(firstUnpaid.id));
    setProofDialogOpen(true);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    const invId = Number(selectedInvoiceId);
    const inv = invoices.find((i) => i.id === invId);
    if (!inv || !proofFile) {
      toast({
        title: "Proof File Required",
        description: "Attach your UPI or bank transfer screenshot.",
        variant: "destructive",
      });
      return;
    }

    setUploadingProof(true);
    try {
      const stored = await uploadColonyFile(proofFile, "payment-proofs", inv.flatNo);
      submitOfflinePaymentProof({
        invoiceId: inv.id,
        method: offlineMethod,
        referenceNo: offlineRef.trim(),
        notes: offlineNotes.trim() || undefined,
        proofAttachment: stored,
      });
      toast({
        title: "Payment Proof Uploaded",
        description: `Submitted ${offlineMethod} proof (${offlineRef}) for Treasurer verification.`,
      });
      setProofFile(null);
      setOfflineRef("");
      setOfflineNotes("");
      setProofDialogOpen(false);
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

  const handleDownloadReceipt = () => {
    if (latestPayment) {
      downloadPaymentReceiptPdf(colonyConfig.colonyName, latestPayment);
      toast({
        title: "Receipt Downloaded",
        description: `Saved PDF receipt for ${latestPayment.month} (${latestPayment.flatNo}).`,
      });
      return;
    }

    downloadReceiptPdf({
      colonyName: colonyConfig.colonyName,
      title: "Account Status Summary",
      subtitle: currentUser.flatNo ? `Flat ${currentUser.flatNo}` : currentUser.name,
      rows: [
        { label: "Resident", value: currentUser.name },
        { label: "Flat No", value: currentUser.flatNo || "N/A" },
        { label: "Status", value: targetInvoice ? "Dues Pending" : "All Settled", bold: true },
      ],
    });
    toast({
      title: "Summary PDF Downloaded",
      description: "Saved account status summary PDF.",
    });
  };

  return (
    <>
      <Card className="mb-6 border-border/60 bg-card/80">
        <CardContent className="py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span>Quick Actions</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleQuickPay}>
              <CreditCard className="w-4 h-4 mr-1.5" />
              Pay Maintenance
            </Button>
            <Button size="sm" variant="outline" onClick={handleOpenProofDialog}>
              <Upload className="w-4 h-4 mr-1.5" />
              Upload Payment Proof
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate("/complaints")}>
              <MessageSquare className="w-4 h-4 mr-1.5" />
              Raise Complaint
            </Button>
            <Button size="sm" variant="outline" onClick={handleDownloadReceipt}>
              <Download className="w-4 h-4 mr-1.5" />
              Download Receipt PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {targetInvoice && (
        <RazorpayDemoModal
          open={checkoutOpen}
          onOpenChange={setCheckoutOpen}
          order={activeOrder}
          merchantName={colonyConfig.colonyName}
          customerName={targetInvoice.residentName}
          customerEmail={currentUser.email}
          upiId={colonyConfig.upiId}
          onSuccess={handlePaymentSuccess}
          onFailure={(reason) =>
            toast({ title: "Payment Failed", description: reason, variant: "destructive" })
          }
        />
      )}

      <Dialog open={proofDialogOpen} onOpenChange={setProofDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Offline Payment Proof</DialogTitle>
            <DialogDescription>
              Attach your UPI or bank transfer screenshot for Treasurer verification
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitProof} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Invoice</Label>
              <Select value={selectedInvoiceId} onValueChange={setSelectedInvoiceId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select unpaid invoice" />
                </SelectTrigger>
                <SelectContent>
                  {(currentUser.role === "resident" && currentUser.flatNo
                    ? unpaidInvoices
                    : unpaidInvoices.length > 0
                    ? unpaidInvoices
                    : invoices.filter((i) => i.status !== "paid")
                  ).map(
                    (inv) => (
                      <SelectItem key={inv.id} value={String(inv.id)}>
                        {inv.flatNo} • {inv.month} (₹{inv.amount.toLocaleString("en-IN")})
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Method</Label>
                <Select value={offlineMethod} onValueChange={setOfflineMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UPI">Direct UPI</SelectItem>
                    <SelectItem value="Bank Transfer">NEFT / IMPS</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                    <SelectItem value="Cash">Cash Receipt</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>UTR / Reference No.</Label>
                <Input
                  value={offlineRef}
                  onChange={(e) => setOfflineRef(e.target.value)}
                  placeholder="UTR402918374"
                  required
                />
              </div>
            </div>

            <FileUploadField
              label="Payment Screenshot / Slip"
              value={proofFile}
              onChange={setProofFile}
              accept=".jpg,.jpeg,.png,.pdf"
              disabled={uploadingProof}
            />

            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Textarea
                value={offlineNotes}
                onChange={(e) => setOfflineNotes(e.target.value)}
                placeholder="Paid via GPay / HDFC..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setProofDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={uploadingProof}>
                {uploadingProof ? "Uploading..." : "Submit Proof"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

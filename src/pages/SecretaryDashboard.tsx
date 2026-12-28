import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  Receipt,
  FileText,
  Users,
  Bell,
  Calendar,
  Vote,
  FolderOpen,
  Lock,
  Crown,
  CheckCircle2,
  XCircle,
  TrendingUp,
  MessageSquare,
  ShieldCheck,
  Settings,
  History,
  Download,
  UserCheck,
  Video,
  Check,
  Eye,
} from "lucide-react";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { BulkCsvImportCard } from "@/components/BulkCsvImportCard";
import { SecretaryAnalyticsSection } from "@/components/DashboardCharts";
import {
  DashboardAlertBanner,
  DashboardFilters,
  GlobalFilterBar,
  KpiSummaryStrip,
  QuickActionsDock,
} from "@/components/DashboardEnhancements";
import { FilePreviewDialog, PreviewableFile } from "@/components/FilePreviewDialog";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony, ColonyConfig } from "@/context/ColonyContext";
import { ROLE_META, isCommitteeRole } from "@/lib/permissions";
import { downloadCsv } from "@/lib/downloads";
import { downloadStoredFile } from "@/lib/storage";
import { useToast } from "@/hooks/use-toast";
import { SecretaryApprovalQueue } from "@/components/SecretaryApprovalQueue";

const SecretaryDashboard = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [invoiceMonth, setInvoiceMonth] = useState("January 2026");
  const [reconcileInvoiceId, setReconcileInvoiceId] = useState<number | null>(null);
  const [offlineMethod, setOfflineMethod] = useState("Cash");
  const [offlineRef, setOfflineRef] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>({
    timeframe: "6m",
    customMonth: new Date().toISOString().slice(0, 7),
    wing: "all",
    category: "all",
  });
  const navigate = useNavigate();
  const { toast } = useToast();

  const {
    currentUser,
    isPremium,
    authMode,
    can,
    colonyConfig,
    residents,
    supabaseMembers,
    pendingRegistrations,
    refreshSupabaseDirectory,
    invoices,
    offlinePaymentProofs,
    expenses,
    ledgerTransactions,
    complaints,
    auditLogs,
    generateMonthlyInvoices,
    reconcileOfflinePayment,
    reviewOfflinePaymentProof,
    reviewExpense,
    approveRegistration,
    rejectRegistration,
    updateColonyConfig,
  } = useColony();

  const [configDraft, setConfigDraft] = useState<ColonyConfig>(colonyConfig);
  useEffect(() => {
    setConfigDraft(colonyConfig);
  }, [colonyConfig]);
  const [newBlockName, setNewBlockName] = useState("");
  const [newBlockFloors, setNewBlockFloors] = useState("4");
  const [newBlockFlats, setNewBlockFlats] = useState("4");

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="Committee Admin Panel" />;
  }

  if (!isCommitteeRole(currentUser.role)) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader title="Committee Admin Panel" subtitle="Restricted to committee office bearers" showBack={false} />
        <main className="max-w-xl mx-auto px-4 py-16">
          <Card>
            <CardHeader className="text-center">
              <CardTitle>Committee Access Required</CardTitle>
              <CardDescription>
                Switch your role in the top bar to Society Committee or Society Treasurer to access society administration tools.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center">
              <Button onClick={() => navigate("/dashboard")}>Go to Resident Dashboard</Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const totalIncome = ledgerTransactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = ledgerTransactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const pendingExpensesCount = expenses.filter((e) => e.status === "pending").length;
  const pendingProofsCount = offlinePaymentProofs.filter((p) => p.status === "pending").length;
  const openComplaintsCount = complaints.filter((c) => c.status !== "resolved").length;
  const unpaidInvoices = invoices.filter((i) => i.status !== "paid");

  const committeeTools = [
    { icon: Plus, title: "Invoices & Billing", description: "View & manage flat maintenance bills", path: "/invoices", show: can("view_finances") },
    { icon: Receipt, title: "Auto Monthly Accounts", description: "Monthly collection tally & PDF reports", path: "/reports", show: can("view_finances") },
    { icon: Receipt, title: "Submit Expense", description: "Record colony expenses with receipt", path: "/add-expense", show: can("add_expense") },
    { icon: FileText, title: "Transparent Ledger", description: "Monitor all income & expenses", path: "/ledger", show: can("view_finances") },
    { icon: Users, title: "Manage Residents", description: "Directory, CSV import/export & notices", path: "/residents", show: can("manage_residents") },
    { icon: TrendingUp, title: "Donations & Fundraising", description: "Manage colony fundraising campaigns", path: "/donations", show: can("view_finances") },
    { icon: Vote, title: "Voting & Polls", description: "Create and monitor community polls", path: "/polls", show: can("manage_community") || can("view_finances") },
    { icon: Bell, title: "Announcements", description: "Publish notices to all residents", path: "/announcements", show: can("manage_community") },
    { icon: MessageSquare, title: "Complaints Desk", description: "Assign vendors & resolve issues", path: "/complaints", show: can("manage_complaints") },
    { icon: UserCheck, title: "Visitor Management", description: "Live gate entries & guard desk", path: "/visitors", show: can("manage_visitors"), premium: true },
    { icon: Calendar, title: "Community Events", description: "Schedule events & track RSVPs", path: "/events", show: can("manage_community"), premium: true },
    { icon: Video, title: "Meeting Scheduler", description: "Agendas & meeting minutes", path: "/meetings", show: can("manage_community"), premium: true },
    { icon: FolderOpen, title: "Document Vault", description: "Bylaws, contracts & audit PDFs", path: "/documents", show: can("manage_community"), premium: true },
  ].filter((t) => t.show);

  const handleBulkGenerate = () => {
    const label = invoiceMonth.trim();
    if (!label) return;
    if (residents.length === 0) {
      toast({
        title: "No Residents in Directory",
        description: "Approve residents in the Society Approval Queue or add flats in Manage Residents first.",
        variant: "destructive",
      });
      return;
    }
    const baseAmount =
      colonyConfig.billingMode === "fixed"
        ? colonyConfig.fixedMonthlyAmount
        : Math.round(1100 * colonyConfig.ratePerSqFt);
    const totalPerFlat =
      baseAmount +
      colonyConfig.waterCharges +
      colonyConfig.sinkingFund +
      colonyConfig.securityCharges;
    if (totalPerFlat <= 0) {
      toast({
        title: "Configure Maintenance Charges First",
        description: "Set maintenance rate / fixed monthly amount in the Colony Config tab before generating invoices.",
        variant: "destructive",
      });
      return;
    }
    const count = generateMonthlyInvoices(label);
    toast({
      title: count > 0 ? "Invoices Generated" : "Invoices Already Exist",
      description:
        count > 0
          ? `Created ${count} maintenance invoices for ${label} (${colonyConfig.billingMode} billing).`
          : `All residents already have invoices for ${label}.`,
    });
  };

  const handleReconcileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reconcileInvoiceId === null) return;
    reconcileOfflinePayment(reconcileInvoiceId, offlineMethod, offlineRef.trim());
    toast({
      title: "Offline Payment Reconciled",
      description: `Invoice marked paid via ${offlineMethod} and posted to the colony ledger.`,
    });
    setReconcileInvoiceId(null);
    setOfflineRef("");
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateColonyConfig(configDraft);
    toast({
      title: "Colony Configuration Saved",
      description: "Billing rules, blocks, and payment details updated.",
    });
  };

  const handleAddBlock = () => {
    const name = newBlockName.trim().toUpperCase();
    if (!name) return;
    setConfigDraft((prev) => ({
      ...prev,
      blocks: [
        ...prev.blocks,
        { name, floors: Number(newBlockFloors) || 4, flatsPerFloor: Number(newBlockFlats) || 4 },
      ],
    }));
    setNewBlockName("");
  };

  const filteredLogs = auditLogs.filter((log) => {
    const q = auditSearch.toLowerCase();
    return (
      !q ||
      log.action.toLowerCase().includes(q) ||
      log.target.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q)
    );
  });

  const handleExportAuditCsv = () => {
    downloadCsv(
      "colony-audit-log.csv",
      ["Timestamp", "Actor", "Role", "Action", "Target", "Details"],
      filteredLogs.map((l) => [l.timestamp, l.actorName, ROLE_META[l.actorRole].label, l.action, l.target, l.details]),
    );
    toast({ title: "Audit Log Exported", description: "Downloaded colony-audit-log.csv" });
  };

  const panelTitles: Record<string, string> = {
    committee: "Society Committee Admin Panel",
    treasurer: "Treasurer Finance Panel",
  };

  const showBillingTab = can("generate_invoices") || can("reconcile_payments") || can("approve_expense");
  const showOnboardingTab = can("approve_onboarding") || can("manage_residents");
  const showConfigTab = can("manage_colony_config");

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title={panelTitles[currentUser.role] ?? "Society Committee Admin Panel"}
        subtitle={`${colonyConfig.colonyName} • Signed in as ${currentUser.name} (${ROLE_META[currentUser.role].label})`}
        showBack={false}
        onUpgradeClick={() => setShowPremiumModal(true)}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Role Permissions Banner */}
        <Card className="mb-6 border-primary/20 bg-primary/5">
          <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-primary flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Active Role: {ROLE_META[currentUser.role].label}
                </p>
                <p className="text-xs text-muted-foreground">{ROLE_META[currentUser.role].description}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {can("generate_invoices") && <Badge variant="secondary">Billing</Badge>}
              {can("approve_expense") && <Badge variant="secondary">Expense Approval</Badge>}
              {can("approve_onboarding") && <Badge variant="secondary">Onboarding</Badge>}
              {can("manage_community") && <Badge variant="secondary">Community</Badge>}
              {can("manage_colony_config") && <Badge variant="secondary">Config</Badge>}
            </div>
          </CardContent>
        </Card>

        <DashboardAlertBanner mode="secretary" />

        <GlobalFilterBar filters={filters} onChange={setFilters} />

        <QuickActionsDock />

        <KpiSummaryStrip filters={filters} />

        {/* Quick Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Residents</CardDescription>
              <CardTitle className="text-3xl">{residents.length}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {pendingRegistrations.length} pending onboarding approval
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Ledger Income</CardDescription>
              <CardTitle className="text-3xl text-success">₹{totalIncome.toLocaleString()}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {unpaidInvoices.length} unpaid invoices
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Ledger Expense</CardDescription>
              <CardTitle className="text-3xl text-destructive">₹{totalExpense.toLocaleString()}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {pendingExpensesCount} awaiting approval
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Open Complaints</CardDescription>
              <CardTitle className="text-3xl text-primary">{openComplaintsCount}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {auditLogs.length} audit events logged
            </CardContent>
          </Card>
        </div>

        {can("approve_onboarding") && <div className="mb-6"><SecretaryApprovalQueue /></div>}
        <Tabs key={currentUser.role} defaultValue="overview" className="space-y-6">
          <TabsList className="flex flex-wrap h-auto gap-1">
            <TabsTrigger value="overview">Committee Tools</TabsTrigger>
            {showBillingTab && (
              <TabsTrigger value="billing">
                Billing & Approvals
                {(pendingExpensesCount > 0 || unpaidInvoices.length > 0 || pendingProofsCount > 0) && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {pendingExpensesCount + unpaidInvoices.length + pendingProofsCount}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            {showOnboardingTab && (
              <TabsTrigger value="onboarding">
                Onboarding
                {(authMode === "supabase"
                  ? supabaseMembers.filter((m) => m.status === "pending").length
                  : pendingRegistrations.length) > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">
                    {authMode === "supabase"
                      ? supabaseMembers.filter((m) => m.status === "pending").length
                      : pendingRegistrations.length}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            {showConfigTab && <TabsTrigger value="config">Colony Config</TabsTrigger>}
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
            <TabsTrigger value="audit">Audit Log</TabsTrigger>
          </TabsList>

          {/* 1. Overview & Tools */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {committeeTools.map((tool) => (
                <Card
                  key={tool.title}
                  className="hover:shadow-lg transition-all cursor-pointer group relative"
                  onClick={() => navigate(tool.path)}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 transition-all ${tool.premium ? "bg-premium/10" : "bg-primary/10 group-hover:bg-primary"}`}>
                        <tool.icon className={`w-6 h-6 ${tool.premium ? "text-premium" : "text-primary group-hover:text-primary-foreground"}`} />
                      </div>
                      {tool.premium && (
                        <Badge variant="secondary" className={isPremium ? "bg-success/10 text-success" : "bg-premium/10 text-premium"}>
                          {isPremium ? <Check className="w-3 h-3 mr-1" /> : <Lock className="w-3 h-3 mr-1" />}
                          {isPremium ? "Active" : "Demo"}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-lg">{tool.title}</CardTitle>
                    <CardDescription>{tool.description}</CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* 2. Billing & Maker-Checker Expense Approvals */}
          <TabsContent value="billing" className="space-y-6">
            {/* Bulk Invoice Generation */}
            <Card>
              <CardHeader>
                <CardTitle>Bulk Monthly Invoice Generation</CardTitle>
                <CardDescription>
                  Mode: <strong className="capitalize">{colonyConfig.billingMode}</strong>{" "}
                  ({colonyConfig.billingMode === "fixed"
                    ? `₹${colonyConfig.fixedMonthlyAmount}/flat`
                    : `₹${colonyConfig.ratePerSqFt}/sq.ft + utility charges`})
                </CardDescription>
              </CardHeader>
              <CardContent>
                {can("generate_invoices") ? (
                  <div className="flex flex-wrap gap-3 items-end">
                    <div className="space-y-1.5 flex-1 min-w-[220px]">
                      <Label htmlFor="invoice-month">Billing Month</Label>
                      <Input
                        id="invoice-month"
                        value={invoiceMonth}
                        onChange={(e) => setInvoiceMonth(e.target.value)}
                        placeholder="e.g., January 2026"
                      />
                    </div>
                    <Button onClick={handleBulkGenerate}>
                      <Plus className="w-4 h-4 mr-2" />
                      Generate Invoices for All Flats
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Only Society Committee or Society Treasurer can generate monthly invoices.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Bulk CSV Invoice Import */}
            {can("generate_invoices") && <BulkCsvImportCard mode="invoices" />}

            {/* Offline Payment Reconciliation */}
            <Card>
              <CardHeader>
                <CardTitle>Offline Payment Reconciliation</CardTitle>
                <CardDescription>Verify resident-uploaded UPI/bank proofs or record cash/cheque payments</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {offlinePaymentProofs.filter((p) => p.status === "pending").length > 0 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-foreground">
                      Resident-Submitted Payment Proofs ({offlinePaymentProofs.filter((p) => p.status === "pending").length} pending)
                    </p>
                    {offlinePaymentProofs
                      .filter((p) => p.status === "pending")
                      .map((proof) => (
                        <div
                          key={proof.id}
                          className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-primary/20 bg-primary/5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-foreground">
                                {proof.flatNo} • {proof.residentName}
                              </p>
                              <Badge variant="secondary">{proof.method}</Badge>
                              <Badge variant="outline">{proof.month}</Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              Ref: <strong>{proof.referenceNo}</strong> • Submitted {proof.submittedAt}
                              {proof.notes ? ` • "${proof.notes}"` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-foreground mr-2">₹{proof.amount.toLocaleString()}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPreviewFile({
                                  fileName: proof.proofAttachment.fileName,
                                  subtitle: `${proof.flatNo} (${proof.month}) • ${proof.method} Ref: ${proof.referenceNo}`,
                                  storageProvider: proof.proofAttachment.storageProvider,
                                  bucket: proof.proofAttachment.bucket,
                                  storagePath: proof.proofAttachment.storagePath,
                                  fileUrl: proof.proofAttachment.fileUrl,
                                  mimeType: proof.proofAttachment.mimeType,
                                })
                              }
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              Preview Proof
                            </Button>
                            {can("reconcile_payments") && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    reviewOfflinePaymentProof(proof.id, "verified");
                                    toast({
                                      title: "Payment Proof Verified",
                                      description: `Marked ${proof.flatNo} (${proof.month}) as paid and posted to ledger.`,
                                    });
                                  }}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                  Verify & Mark Paid
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    reviewOfflinePaymentProof(proof.id, "rejected");
                                    toast({
                                      title: "Payment Proof Rejected",
                                      description: `Rejected proof for ${proof.flatNo}.`,
                                    });
                                  }}
                                >
                                  <XCircle className="w-3.5 h-3.5 mr-1" />
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {unpaidInvoices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">All invoices are currently settled.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Flat</TableHead>
                        <TableHead>Resident</TableHead>
                        <TableHead>Month</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unpaidInvoices.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-medium">{inv.flatNo}</TableCell>
                          <TableCell>{inv.residentName}</TableCell>
                          <TableCell>{inv.month}</TableCell>
                          <TableCell>₹{inv.amount.toLocaleString()}</TableCell>
                          <TableCell>
                            <Badge variant={inv.status === "overdue" ? "destructive" : "secondary"}>
                              {inv.status.toUpperCase()}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {can("reconcile_payments") ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setReconcileInvoiceId(inv.id)}
                              >
                                Reconcile Offline
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">Treasurer/Sec only</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Maker-Checker Expense Approvals */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Expense Approval Queue (Maker-Checker)</CardTitle>
                  <CardDescription>
                    Submitted expenses require Society Treasurer approval before posting to the Ledger
                  </CardDescription>
                </div>
                {can("add_expense") && (
                  <Button size="sm" onClick={() => navigate("/add-expense")}>
                    <Plus className="w-4 h-4 mr-1" />
                    Submit Expense
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {expenses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No expenses submitted yet.</p>
                ) : (
                expenses.map((exp) => (
                  <div key={exp.id} className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-border">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-foreground">{exp.title}</p>
                        <Badge
                          variant={
                            exp.status === "approved"
                              ? "default"
                              : exp.status === "rejected"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {exp.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{exp.description}</p>
                      <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
                        <span>
                          Submitted by {exp.submittedBy} • {exp.date}
                          {exp.approvedBy ? ` • Reviewed by ${exp.approvedBy}` : ""}
                        </span>
                        {exp.receiptName && (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              className="text-primary underline inline-flex items-center gap-1"
                              onClick={() =>
                                setPreviewFile({
                                  fileName: exp.receiptName!,
                                  subtitle: `Expense Receipt • ${exp.title} (₹${exp.amount.toLocaleString()})`,
                                  storageProvider: exp.receiptStorageProvider,
                                  bucket: "expense-receipts",
                                  storagePath: exp.receiptStoragePath,
                                  fileUrl: exp.receiptUrl,
                                  mimeType: exp.receiptMimeType,
                                })
                              }
                            >
                              <Eye className="w-3 h-3" />
                              Preview Receipt
                            </button>
                            <button
                              type="button"
                              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                              onClick={() =>
                                downloadStoredFile({
                                  fileName: exp.receiptName!,
                                  storageProvider: exp.receiptStorageProvider,
                                  bucket: "expense-receipts",
                                  storagePath: exp.receiptStoragePath,
                                  fileUrl: exp.receiptUrl,
                                })
                              }
                            >
                              <Download className="w-3 h-3" />
                              {exp.receiptName}
                            </button>
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-foreground">₹{exp.amount.toLocaleString()}</span>
                      {exp.status === "pending" && (
                        can("approve_expense") ? (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                reviewExpense(exp.id, "approved");
                                toast({ title: "Expense Approved", description: `Posted ₹${exp.amount.toLocaleString()} to Ledger.` });
                              }}
                            >
                              <CheckCircle2 className="w-4 h-4 mr-1" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                reviewExpense(exp.id, "rejected");
                                toast({ title: "Expense Rejected", description: `${exp.title} was rejected.` });
                              }}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <Badge variant="outline" className="text-xs">Treasurer approval needed</Badge>
                        )
                      )}
                    </div>
                  </div>
                ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 3. Resident & Member Onboarding Directory */}
          <TabsContent value="onboarding" className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Society Members & Onboarding Directory</CardTitle>
                  <CardDescription>
                    {authMode === "supabase"
                      ? "Live directory of Residents, Treasurer, Committee Members, and Security Guards in Supabase. Pending first-login approvals appear in the Approval Queue above."
                      : "Verify flat ownership/tenancy documents before granting colony access"}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  {authMode === "supabase" && (
                    <Button variant="outline" size="sm" onClick={() => void refreshSupabaseDirectory()}>
                      Sync Members
                    </Button>
                  )}
                  {can("manage_residents") && (
                    <Button variant="outline" size="sm" onClick={() => navigate("/residents")}>
                      Open Full Directory
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {authMode === "supabase" ? (
                  supabaseMembers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No registered society accounts synced yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {supabaseMembers.map((member) => (
                        <div
                          key={member.member_id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-border"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold">{member.full_name}</p>
                              <Badge variant="default">{ROLE_META[member.role].shortLabel}</Badge>
                              {member.flat_no && <Badge variant="secondary">{member.flat_no}</Badge>}
                              <Badge
                                variant={
                                  member.status === "active"
                                    ? "outline"
                                    : member.status === "suspended"
                                    ? "destructive"
                                    : "secondary"
                                }
                                className="capitalize"
                              >
                                {member.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {member.email || "No email"} {member.phone ? `• ${member.phone}` : ""}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : pendingRegistrations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pending onboarding requests.</p>
                ) : (
                  <div className="space-y-3">
                    {pendingRegistrations.map((req) => (
                      <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-border">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold">{req.name}</p>
                            <Badge variant="secondary">{req.flatNo}</Badge>
                            <Badge variant="outline" className="capitalize">{req.residentType}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {req.phone} • {req.email}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {req.documentNote} • Submitted {req.submittedAt}
                          </p>
                        </div>
                        {can("approve_onboarding") ? (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                approveRegistration(req.id);
                                toast({ title: "Resident Approved", description: `${req.name} (${req.flatNo}) added to directory.` });
                              }}
                            >
                              <CheckCircle2 className="w-4 h-4 mr-1" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                rejectRegistration(req.id);
                                toast({ title: "Request Rejected", description: `Declined onboarding for ${req.name}.` });
                              }}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <Badge variant="outline">Society Committee approval only</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {can("manage_residents") && <BulkCsvImportCard mode="residents" />}
          </TabsContent>

          {/* 4. Colony Configuration */}
          <TabsContent value="config" className="space-y-6">
            <form onSubmit={handleSaveConfig} className="space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Settings className="w-5 h-5 text-primary" />
                    <CardTitle>Society & Block Structure</CardTitle>
                  </div>
                  <CardDescription>Configure colony identity, blocks, and flats</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>Colony / Society Name</Label>
                      <Input
                        value={configDraft.colonyName}
                        onChange={(e) => setConfigDraft({ ...configDraft, colonyName: e.target.value })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>City</Label>
                      <Input
                        value={configDraft.city}
                        onChange={(e) => setConfigDraft({ ...configDraft, city: e.target.value })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Blocks / Towers</Label>
                    {configDraft.blocks.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No blocks added yet. Add blocks below to define your society structure.</p>
                    ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {configDraft.blocks.map((block, idx) => (
                        <div key={idx} className="p-3 rounded-lg border border-border bg-muted/30">
                          <p className="font-semibold">Block {block.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {block.floors} floors • {block.flatsPerFloor} flats/floor ({block.floors * block.flatsPerFloor} flats)
                          </p>
                        </div>
                      ))}
                    </div>
                    )}
                    {can("manage_colony_config") && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Input
                          placeholder="Block (e.g., D)"
                          className="w-32"
                          value={newBlockName}
                          onChange={(e) => setNewBlockName(e.target.value)}
                        />
                        <Input
                          type="number"
                          placeholder="Floors"
                          className="w-24"
                          value={newBlockFloors}
                          onChange={(e) => setNewBlockFloors(e.target.value)}
                        />
                        <Input
                          type="number"
                          placeholder="Flats/floor"
                          className="w-28"
                          value={newBlockFlats}
                          onChange={(e) => setNewBlockFlats(e.target.value)}
                        />
                        <Button type="button" variant="outline" onClick={handleAddBlock}>
                          <Plus className="w-4 h-4 mr-1" />
                          Add Block
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Maintenance Billing & Late Fee Rules</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label>Billing Mode</Label>
                      <Select
                        value={configDraft.billingMode}
                        onValueChange={(v) => setConfigDraft({ ...configDraft, billingMode: v as "fixed" | "sqft" })}
                        disabled={!can("manage_colony_config")}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fixed">Fixed per Flat</SelectItem>
                          <SelectItem value="sqft">Per Sq.Ft Rate</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {configDraft.billingMode === "fixed" ? (
                      <div className="space-y-1.5">
                        <Label>Fixed Monthly Total (₹)</Label>
                        <Input
                          type="number"
                          value={configDraft.fixedMonthlyAmount}
                          onChange={(e) => setConfigDraft({ ...configDraft, fixedMonthlyAmount: Number(e.target.value) })}
                          disabled={!can("manage_colony_config")}
                        />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label>Rate per Sq.Ft (₹)</Label>
                        <Input
                          type="number"
                          step="0.5"
                          value={configDraft.ratePerSqFt}
                          onChange={(e) => setConfigDraft({ ...configDraft, ratePerSqFt: Number(e.target.value) })}
                          disabled={!can("manage_colony_config")}
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label>Monthly Due Day</Label>
                      <Input
                        type="number"
                        min={1}
                        max={31}
                        value={configDraft.dueDay}
                        onChange={(e) => setConfigDraft({ ...configDraft, dueDay: Number(e.target.value) })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label>Water Charges (₹)</Label>
                      <Input
                        type="number"
                        value={configDraft.waterCharges}
                        onChange={(e) => setConfigDraft({ ...configDraft, waterCharges: Number(e.target.value) })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Sinking Fund (₹)</Label>
                      <Input
                        type="number"
                        value={configDraft.sinkingFund}
                        onChange={(e) => setConfigDraft({ ...configDraft, sinkingFund: Number(e.target.value) })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Security Charges (₹)</Label>
                      <Input
                        type="number"
                        value={configDraft.securityCharges}
                        onChange={(e) => setConfigDraft({ ...configDraft, securityCharges: Number(e.target.value) })}
                        disabled={!can("manage_colony_config")}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={configDraft.lateFeeEnabled}
                        onCheckedChange={(checked) => setConfigDraft({ ...configDraft, lateFeeEnabled: checked })}
                        disabled={!can("manage_colony_config")}
                      />
                      <div>
                        <p className="font-medium text-sm">Enable Automatic Late Fee</p>
                        <p className="text-xs text-muted-foreground">Applied if unpaid after due day</p>
                      </div>
                    </div>
                    {configDraft.lateFeeEnabled && (
                      <div className="flex items-center gap-2">
                        <Label className="text-xs">Late Fee (₹)</Label>
                        <Input
                          type="number"
                          className="w-28"
                          value={configDraft.lateFeeAmount}
                          onChange={(e) => setConfigDraft({ ...configDraft, lateFeeAmount: Number(e.target.value) })}
                          disabled={!can("manage_colony_config")}
                        />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Society Bank & UPI Details</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Official Society UPI ID</Label>
                    <Input
                      value={configDraft.upiId}
                      onChange={(e) => setConfigDraft({ ...configDraft, upiId: e.target.value })}
                      disabled={!can("manage_colony_config")}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Bank Name</Label>
                    <Input
                      value={configDraft.bankName}
                      onChange={(e) => setConfigDraft({ ...configDraft, bankName: e.target.value })}
                      disabled={!can("manage_colony_config")}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Account Number</Label>
                    <Input
                      value={configDraft.accountNumber}
                      onChange={(e) => setConfigDraft({ ...configDraft, accountNumber: e.target.value })}
                      disabled={!can("manage_colony_config")}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>IFSC Code</Label>
                    <Input
                      value={configDraft.ifsc}
                      onChange={(e) => setConfigDraft({ ...configDraft, ifsc: e.target.value })}
                      disabled={!can("manage_colony_config")}
                    />
                  </div>
                </CardContent>
              </Card>

              {can("manage_colony_config") && (
                <div className="flex justify-end">
                  <Button type="submit" size="lg">Save Colony Configuration</Button>
                </div>
              )}
            </form>
          </TabsContent>

        {/* 5. Committee Analytics */}
          <TabsContent value="analytics" className="space-y-6">
            <SecretaryAnalyticsSection filters={filters} />
          </TabsContent>

          {/* 6. Audit Log */}
          <TabsContent value="audit">
            <Card>
              <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-primary" />
                    <CardTitle>Committee Audit Log</CardTitle>
                  </div>
                  <CardDescription>Immutable trail of committee actions, approvals, and configuration changes</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Filter logs..."
                    className="w-48"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                  />
                  <Button variant="outline" size="sm" onClick={handleExportAuditCsv}>
                    <Download className="w-4 h-4 mr-1" />
                    Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {filteredLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">No audit events recorded yet.</p>
                ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{log.timestamp}</TableCell>
                        <TableCell>
                          <div className="text-sm font-medium">{log.actorName}</div>
                          <Badge variant="outline" className="text-[10px] mt-0.5">
                            {ROLE_META[log.actorRole].shortLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{log.action}</TableCell>
                        <TableCell>{log.target}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{log.details}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* Offline Reconciliation Dialog */}
      <Dialog open={reconcileInvoiceId !== null} onOpenChange={(o) => !o && setReconcileInvoiceId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reconcile Offline Payment</DialogTitle>
            <DialogDescription>Record cash, cheque, or direct bank/UPI transfer reference</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReconcileSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <Select value={offlineMethod} onValueChange={setOfflineMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="UPI">Direct UPI</SelectItem>
                  <SelectItem value="Bank Transfer">NEFT / IMPS</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Receipt / Cheque / UTR Reference</Label>
              <Input
                value={offlineRef}
                onChange={(e) => setOfflineRef(e.target.value)}
                placeholder="e.g., CHQ-842190 or UTR-123456"
                required
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => setReconcileInvoiceId(null)}>Cancel</Button>
              <Button type="submit">Mark as Paid</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default SecretaryDashboard;

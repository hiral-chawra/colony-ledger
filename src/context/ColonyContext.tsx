import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { hasPermission, normalizeRole, Permission, ROLE_META, UserRole } from "@/lib/permissions";
import { fetchPaidMaintenanceInvoicesFromSupabase, RazorpaySuccessPayload } from "@/lib/razorpay";
import { supabase } from "@/lib/supabase";

export interface CurrentUser {
  name: string;
  email: string;
  role: UserRole;
  flatNo: string;
}

export interface BlockConfig {
  name: string;
  floors: number;
  flatsPerFloor: number;
}

export interface ColonyConfig {
  colonyName: string;
  city: string;
  blocks: BlockConfig[];
  billingMode: "fixed" | "sqft";
  fixedMonthlyAmount: number;
  ratePerSqFt: number;
  waterCharges: number;
  sinkingFund: number;
  securityCharges: number;
  dueDay: number;
  lateFeeEnabled: boolean;
  lateFeeAmount: number;
  upiId: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
}

export interface Resident {
  id: number;
  name: string;
  flatNo: string;
  block: string;
  areaSqFt: number;
  phone: string;
  email: string;
  residentType: "owner" | "tenant";
  status: "paid" | "pending" | "overdue";
  isPremium: boolean;
}

export interface PendingRegistration {
  id: number;
  name: string;
  flatNo: string;
  phone: string;
  email: string;
  residentType: "owner" | "tenant";
  submittedAt: string;
  documentNote: string;
}

export interface InvoiceBreakdownItem {
  item: string;
  amount: number;
}

export interface Invoice {
  id: number;
  flatNo: string;
  residentName: string;
  month: string;
  amount: number;
  dueDate: string;
  status: "paid" | "pending" | "overdue";
  paidDate?: string;
  paymentMethod?: string;
  referenceNo?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  breakdown: InvoiceBreakdownItem[];
}

export interface PaymentRecord {
  id: number;
  invoiceId?: number;
  flatNo: string;
  date: string;
  month: string;
  amount: number;
  method: string;
  referenceNo: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  verified: boolean;
}

export interface ExpenseRequest {
  id: number;
  title: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  submittedBy: string;
  status: "pending" | "approved" | "rejected";
  approvedBy?: string;
  receiptName?: string;
  receiptStorageProvider?: "supabase" | "local";
  receiptStoragePath?: string;
  receiptUrl?: string;
}

export interface LedgerTransaction {
  id: number;
  date: string;
  type: "income" | "expense";
  description: string;
  amount: number;
  category?: string;
  verified: boolean;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  date: string;
  category: "maintenance" | "event" | "security" | "general";
  attachmentName?: string;
  scheduledFor?: string;
}

export interface Complaint {
  id: number;
  title: string;
  description: string;
  status: "open" | "in-progress" | "resolved";
  date: string;
  priority: "low" | "medium" | "high";
  assignedTo?: string;
  anonymous?: boolean;
  submittedBy: string;
}

export interface DonationCampaign {
  id: number;
  title: string;
  description: string;
  target: number;
  raised: number;
  donors: number;
  dueDate: string;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface Poll {
  id: number;
  question: string;
  options: PollOption[];
  totalVotes: number;
  deadline: string;
  status: "active" | "closed";
  userVotedOptionId?: string;
}

export interface VisitorEntry {
  id: number;
  name: string;
  phone: string;
  flat: string;
  purpose: string;
  vehicleNo?: string;
  timeIn: string;
  timeOut?: string;
  status: "checked-in" | "checked-out";
}

export interface ColonyEvent {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  attendees: number;
  rsvpStatus: "going" | "interested" | null;
  description: string;
  photosCount?: number;
}

export interface ColonyMeeting {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  attendees: number;
  status: "upcoming" | "completed" | "scheduled";
  agenda: string[];
  minutesSummary?: string;
}

export interface VaultDocument {
  id: number;
  name: string;
  size: string;
  date: string;
  uploadedBy: string;
  summary: string;
  storageProvider?: "supabase" | "local";
  storagePath?: string;
  fileUrl?: string;
  mimeType?: string;
}

export interface DocumentFolder {
  id: number;
  name: string;
  documents: VaultDocument[];
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  details: string;
}

interface ColonyState {
  currentUser: CurrentUser;
  isPremium: boolean;
  colonyConfig: ColonyConfig;
  residents: Resident[];
  pendingRegistrations: PendingRegistration[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  expenses: ExpenseRequest[];
  ledgerTransactions: LedgerTransaction[];
  announcements: Announcement[];
  complaints: Complaint[];
  donations: DonationCampaign[];
  polls: Poll[];
  visitors: VisitorEntry[];
  events: ColonyEvent[];
  meetings: ColonyMeeting[];
  documentFolders: DocumentFolder[];
  auditLogs: AuditLogEntry[];
}

const STORAGE_KEY = "colony_ledger_state_clean_v1";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTimestamp(): string {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const DEFAULT_STATE: ColonyState = {
  currentUser: {
    name: "Colony User",
    email: "",
    role: "resident",
    flatNo: "",
  },
  isPremium: false,
  colonyConfig: {
    colonyName: "My Colony",
    city: "",
    blocks: [],
    billingMode: "fixed",
    fixedMonthlyAmount: 0,
    ratePerSqFt: 0,
    waterCharges: 0,
    sinkingFund: 0,
    securityCharges: 0,
    dueDay: 10,
    lateFeeEnabled: false,
    lateFeeAmount: 0,
    upiId: "",
    bankName: "",
    accountNumber: "",
    ifsc: "",
  },
  residents: [],
  pendingRegistrations: [],
  invoices: [],
  payments: [],
  expenses: [],
  ledgerTransactions: [],
  announcements: [],
  complaints: [],
  donations: [],
  polls: [],
  visitors: [],
  events: [],
  meetings: [],
  documentFolders: [],
  auditLogs: [],
};

interface ColonyContextValue extends ColonyState {
  can: (permission: Permission) => boolean;
  loginAsRole: (role: UserRole, email?: string, name?: string, flatNo?: string) => void;
  switchRole: (role: UserRole) => void;
  activatePremium: () => void;
  togglePremiumPlan: () => void;
  clearWorkspaceData: () => void;

  // Residents & Onboarding
  addResident: (resident: Omit<Resident, "id">) => void;
  updateResident: (resident: Resident) => void;
  importResidents: (rows: Omit<Resident, "id">[]) => void;
  approveRegistration: (id: number) => void;
  rejectRegistration: (id: number) => void;

  // Billing, Invoices, Payments, Expenses
  generateMonthlyInvoices: (monthLabel: string) => number;
  payInvoice: (invoiceId: number, method: string, razorpayMeta?: RazorpaySuccessPayload) => PaymentRecord | null;
  syncVerifiedInvoicePayment: (input: {
    invoiceId: number;
    method: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    paidAt?: string;
    flatNo?: string;
    month?: string;
  }) => void;
  reconcileOfflinePayment: (invoiceId: number, method: string, referenceNo: string) => void;
  submitExpense: (expense: {
    title: string;
    amount: number;
    category: string;
    description: string;
    receiptName?: string;
    receiptStorageProvider?: "supabase" | "local";
    receiptStoragePath?: string;
    receiptUrl?: string;
  }) => void;
  reviewExpense: (expenseId: number, decision: "approved" | "rejected") => void;

  // Community & Operations
  addAnnouncement: (input: Omit<Announcement, "id" | "date">) => void;
  addComplaint: (input: { title: string; description: string; priority: "low" | "medium" | "high"; anonymous: boolean }) => void;
  updateComplaint: (id: number, updates: Partial<Pick<Complaint, "status" | "assignedTo" | "priority">>) => void;
  addDonationCampaign: (campaign: Omit<DonationCampaign, "id" | "raised" | "donors">) => void;
  donateToCampaign: (campaignId: number, amount: number, method: string, razorpayMeta?: RazorpaySuccessPayload) => void;
  castPollVote: (pollId: number, optionId: string) => void;
  addPoll: (question: string, options: string[], deadline: string) => void;

  // Visitors, Events, Meetings, Documents
  addVisitor: (visitor: Omit<VisitorEntry, "id" | "timeIn" | "status">) => void;
  checkoutVisitor: (visitorId: number) => void;
  toggleEventRsvp: (eventId: number, status: "going" | "interested") => void;
  addEvent: (event: Omit<ColonyEvent, "id" | "attendees" | "rsvpStatus">) => void;
  addMeeting: (meeting: Omit<ColonyMeeting, "id" | "attendees">) => void;
  addDocumentFolder: (name: string) => void;
  addDocumentToFolder: (folderId: number, doc: Omit<VaultDocument, "id" | "date" | "uploadedBy">) => void;

  // Colony Config & Bulk Messaging
  updateColonyConfig: (config: ColonyConfig) => void;
  logBulkMessage: (subject: string, recipientCount: number) => void;
}

const ColonyContext = createContext<ColonyContextValue | null>(null);

function nextId(items: { id: number }[]): number {
  return items.length ? Math.max(...items.map((i) => i.id)) + 1 : 1;
}

function appendAudit(
  prev: ColonyState,
  action: string,
  target: string,
  details: string,
  actorOverride?: CurrentUser,
): AuditLogEntry[] {
  const actor = actorOverride ?? prev.currentUser;
  const entry: AuditLogEntry = {
    id: nextId(prev.auditLogs),
    timestamp: nowTimestamp(),
    actorName: actor.name || ROLE_META[actor.role].shortLabel,
    actorRole: actor.role,
    action,
    target,
    details,
  };
  return [entry, ...prev.auditLogs];
}

function recordPaymentEffects(
  prev: ColonyState,
  invoice: Invoice,
  method: string,
  referenceNo: string,
  actionLabel: string,
  razorpayMeta?: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  },
  paidDateOverride?: string,
): { nextState: ColonyState; payment: PaymentRecord } {
  const paidDate = paidDateOverride ? paidDateOverride.slice(0, 10) : todayIso();
  const payment: PaymentRecord = {
    id: nextId(prev.payments),
    invoiceId: invoice.id,
    flatNo: invoice.flatNo,
    date: paidDate,
    month: invoice.month,
    amount: invoice.amount,
    method,
    referenceNo,
    razorpayOrderId: razorpayMeta?.razorpay_order_id,
    razorpayPaymentId: razorpayMeta?.razorpay_payment_id,
    verified: true,
  };
  const ledgerEntry: LedgerTransaction = {
    id: nextId(prev.ledgerTransactions),
    date: paidDate,
    type: "income",
    description: `Maintenance - ${invoice.flatNo} (${invoice.month})`,
    amount: invoice.amount,
    category: "maintenance",
    verified: true,
  };
  const nextState: ColonyState = {
    ...prev,
    invoices: prev.invoices.map((inv) =>
      inv.id === invoice.id
        ? {
            ...inv,
            status: "paid",
            paidDate,
            paymentMethod: method,
            referenceNo,
            razorpayOrderId: razorpayMeta?.razorpay_order_id,
            razorpayPaymentId: razorpayMeta?.razorpay_payment_id,
            razorpaySignature: razorpayMeta?.razorpay_signature,
          }
        : inv,
    ),
    payments: [payment, ...prev.payments],
    ledgerTransactions: [ledgerEntry, ...prev.ledgerTransactions],
    residents: prev.residents.map((r) => (r.flatNo === invoice.flatNo ? { ...r, status: "paid" } : r)),
    auditLogs: appendAudit(
      prev,
      actionLabel,
      `${invoice.flatNo} - ${invoice.month}`,
      `₹${invoice.amount.toLocaleString()} via ${method} (${referenceNo})`,
    ),
  };
  return { nextState, payment };
}

export const ColonyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ColonyState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ColonyState>;
        return {
          ...DEFAULT_STATE,
          ...parsed,
          currentUser: {
            ...DEFAULT_STATE.currentUser,
            ...parsed.currentUser,
            role: normalizeRole(parsed.currentUser?.role),
          },
          auditLogs: (parsed.auditLogs ?? []).map((log) => ({
            ...log,
            actorRole: normalizeRole(log.actorRole),
          })),
        };
      }
    } catch {
      // Ignore corrupt localStorage and fall back to empty defaults
    }
    return DEFAULT_STATE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const can = (permission: Permission) => hasPermission(state.currentUser.role, permission);

  const loginAsRole = (role: UserRole, email?: string, name?: string, flatNo?: string) => {
    setState((prev) => {
      const user: CurrentUser = {
        name: name?.trim() || ROLE_META[role].shortLabel,
        email: email?.trim() || prev.currentUser.email,
        role,
        flatNo: flatNo?.trim().toUpperCase() || (role === "guard" ? "Main Gate" : prev.currentUser.flatNo),
      };
      return {
        ...prev,
        currentUser: user,
        auditLogs: appendAudit(
          prev,
          "User Sign In",
          ROLE_META[role].label,
          user.email ? `Signed in as ${user.email}` : `Signed in as ${ROLE_META[role].label}`,
          user,
        ),
      };
    });
  };

  const switchRole = (role: UserRole) => {
    setState((prev) => ({
      ...prev,
      currentUser: {
        ...prev.currentUser,
        name: prev.currentUser.name || ROLE_META[role].shortLabel,
        role,
        flatNo: role === "guard" ? "Main Gate" : prev.currentUser.flatNo,
      },
    }));
  };

  const activatePremium = () => {
    setState((prev) => ({
      ...prev,
      isPremium: true,
      auditLogs: appendAudit(prev, "Activated Premium", prev.colonyConfig.colonyName, "Unlocked all colony premium features (₹500/month)"),
    }));
  };

  const togglePremiumPlan = () => {
    setState((prev) => ({
      ...prev,
      isPremium: !prev.isPremium,
      auditLogs: appendAudit(
        prev,
        prev.isPremium ? "Switched to Free Tier" : "Activated Premium",
        prev.colonyConfig.colonyName,
        "Updated colony subscription tier",
      ),
    }));
  };

  const clearWorkspaceData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(DEFAULT_STATE);
  };

  const addResident = (resident: Omit<Resident, "id">) => {
    setState((prev) => {
      const created: Resident = { ...resident, id: nextId(prev.residents) };
      return {
        ...prev,
        residents: [created, ...prev.residents],
        auditLogs: appendAudit(prev, "Added Resident", `${created.flatNo} (${created.name})`, `Added as ${created.residentType}`),
      };
    });
  };

  const updateResident = (resident: Resident) => {
    setState((prev) => ({
      ...prev,
      residents: prev.residents.map((r) => (r.id === resident.id ? resident : r)),
      auditLogs: appendAudit(prev, "Updated Resident", `${resident.flatNo} (${resident.name})`, `Status: ${resident.status}`),
    }));
  };

  const importResidents = (rows: Omit<Resident, "id">[]) => {
    if (!rows.length) return;
    setState((prev) => {
      let currentMax = nextId(prev.residents);
      const added = rows.map((row) => ({ ...row, id: currentMax++ }));
      return {
        ...prev,
        residents: [...added, ...prev.residents],
        auditLogs: appendAudit(prev, "Imported Residents CSV", `${added.length} residents`, "Bulk CSV resident import"),
      };
    });
  };

  const approveRegistration = (id: number) => {
    setState((prev) => {
      const req = prev.pendingRegistrations.find((r) => r.id === id);
      if (!req) return prev;
      const newResident: Resident = {
        id: nextId(prev.residents),
        name: req.name,
        flatNo: req.flatNo,
        block: req.flatNo.split("-")[0] || "A",
        areaSqFt: 1200,
        phone: req.phone,
        email: req.email,
        residentType: req.residentType,
        status: "pending",
        isPremium: prev.isPremium,
      };
      return {
        ...prev,
        pendingRegistrations: prev.pendingRegistrations.filter((r) => r.id !== id),
        residents: [newResident, ...prev.residents],
        auditLogs: appendAudit(prev, "Approved Onboarding", `${req.flatNo} (${req.name})`, `Verified ${req.residentType} registration`),
      };
    });
  };

  const rejectRegistration = (id: number) => {
    setState((prev) => {
      const req = prev.pendingRegistrations.find((r) => r.id === id);
      if (!req) return prev;
      return {
        ...prev,
        pendingRegistrations: prev.pendingRegistrations.filter((r) => r.id !== id),
        auditLogs: appendAudit(prev, "Rejected Onboarding", `${req.flatNo} (${req.name})`, "Onboarding request declined"),
      };
    });
  };

  const computeInvoiceForResident = (resident: Resident, cfg: ColonyConfig): { amount: number; breakdown: InvoiceBreakdownItem[] } => {
    const baseFee =
      cfg.billingMode === "sqft"
        ? Math.round(resident.areaSqFt * cfg.ratePerSqFt)
        : Math.max(0, cfg.fixedMonthlyAmount - cfg.waterCharges - cfg.sinkingFund - cfg.securityCharges);
    const breakdown: InvoiceBreakdownItem[] = [
      { item: cfg.billingMode === "sqft" ? `Maintenance (${resident.areaSqFt} sq.ft)` : "Maintenance Fee", amount: baseFee },
      { item: "Water Charges", amount: cfg.waterCharges },
      { item: "Sinking Fund", amount: cfg.sinkingFund },
      { item: "Security Charges", amount: cfg.securityCharges },
    ];
    const total = breakdown.reduce((sum, item) => sum + item.amount, 0);
    return { amount: total, breakdown };
  };

  const generateMonthlyInvoices = (monthLabel: string): number => {
    let createdCount = 0;
    setState((prev) => {
      let maxId = nextId(prev.invoices);
      const dueDate = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(prev.colonyConfig.dueDay).padStart(2, "0")}`;
      const newInvoices: Invoice[] = [];

      for (const resident of prev.residents) {
        const exists = prev.invoices.some((inv) => inv.flatNo === resident.flatNo && inv.month === monthLabel);
        if (!exists) {
          const { amount, breakdown } = computeInvoiceForResident(resident, prev.colonyConfig);
          newInvoices.push({
            id: maxId++,
            flatNo: resident.flatNo,
            residentName: resident.name,
            month: monthLabel,
            amount,
            dueDate,
            status: "pending",
            breakdown,
          });
        }
      }
      createdCount = newInvoices.length;
      if (createdCount === 0) return prev;
      return {
        ...prev,
        invoices: [...newInvoices, ...prev.invoices],
        residents: prev.residents.map((r) =>
          newInvoices.some((inv) => inv.flatNo === r.flatNo) ? { ...r, status: "pending" } : r,
        ),
        auditLogs: appendAudit(prev, "Bulk Generated Invoices", monthLabel, `Generated ${createdCount} invoices (${prev.colonyConfig.billingMode} mode)`),
      };
    });
    return createdCount;
  };

  const payInvoice = (invoiceId: number, method: string, razorpayMeta?: RazorpaySuccessPayload): PaymentRecord | null => {
    let createdPayment: PaymentRecord | null = null;
    setState((prev) => {
      const invoice = prev.invoices.find((i) => i.id === invoiceId);
      if (!invoice || invoice.status === "paid") return prev;
      if (razorpayMeta?.razorpay_payment_id && prev.payments.some((p) => p.razorpayPaymentId === razorpayMeta.razorpay_payment_id)) {
        return prev;
      }
      const ref = razorpayMeta?.razorpay_payment_id ?? `${method.toUpperCase().slice(0, 4)}-${Math.floor(10000000 + Math.random() * 90000000)}`;
      const { nextState, payment } = recordPaymentEffects(prev, invoice, method, ref, "Paid Maintenance Invoice", razorpayMeta);
      createdPayment = payment;
      return nextState;
    });
    return createdPayment;
  };

  const syncVerifiedInvoicePayment = useCallback((input: {
    invoiceId: number;
    method: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    paidAt?: string;
    flatNo?: string;
    month?: string;
  }) => {
    setState((prev) => {
      const invoice = prev.invoices.find((inv) => {
        if (inv.id !== input.invoiceId) return false;
        if (input.flatNo && inv.flatNo.trim().toUpperCase() !== input.flatNo.trim().toUpperCase()) return false;
        if (input.month && inv.month.trim() !== input.month.trim()) return false;
        return true;
      });
      if (!invoice || invoice.status === "paid") return prev;
      if (prev.payments.some((p) => p.razorpayPaymentId === input.razorpayPaymentId)) return prev;

      return recordPaymentEffects(
        prev,
        invoice,
        input.method,
        input.razorpayPaymentId,
        "Verified Razorpay Payment",
        {
          razorpay_order_id: input.razorpayOrderId,
          razorpay_payment_id: input.razorpayPaymentId,
          razorpay_signature: input.razorpaySignature,
        },
        input.paidAt,
      ).nextState;
    });
  }, []);

  useEffect(() => {
    let active = true;

    const reconcileServerPayments = async () => {
      const serverPaid = await fetchPaidMaintenanceInvoicesFromSupabase();
      if (!active || serverPaid.length === 0) return;

      for (const row of serverPaid) {
        if (!row.razorpay_payment_id || !row.razorpay_order_id) continue;
        syncVerifiedInvoicePayment({
          invoiceId: Number(row.local_invoice_id),
          method: row.payment_method || "Online",
          razorpayOrderId: row.razorpay_order_id,
          razorpayPaymentId: row.razorpay_payment_id,
          paidAt: row.paid_at ?? undefined,
          flatNo: row.flat_no,
          month: row.month,
        });
      }
    };

    reconcileServerPayments();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        reconcileServerPayments();
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [syncVerifiedInvoicePayment]);

  const reconcileOfflinePayment = (invoiceId: number, method: string, referenceNo: string) => {
    setState((prev) => {
      const invoice = prev.invoices.find((i) => i.id === invoiceId);
      if (!invoice || invoice.status === "paid") return prev;
      return recordPaymentEffects(prev, invoice, method, referenceNo || `OFF-${Date.now().toString().slice(-6)}`, "Reconciled Offline Payment").nextState;
    });
  };

  const submitExpense = (input: {
    title: string;
    amount: number;
    category: string;
    description: string;
    receiptName?: string;
    receiptStorageProvider?: "supabase" | "local";
    receiptStoragePath?: string;
    receiptUrl?: string;
  }) => {
    setState((prev) => {
      const exp: ExpenseRequest = {
        id: nextId(prev.expenses),
        title: input.title,
        amount: input.amount,
        category: input.category || "other",
        description: input.description,
        date: todayIso(),
        submittedBy: ROLE_META[prev.currentUser.role].shortLabel,
        status: "pending",
        receiptName: input.receiptName,
        receiptStorageProvider: input.receiptStorageProvider,
        receiptStoragePath: input.receiptStoragePath,
        receiptUrl: input.receiptUrl,
      };
      return {
        ...prev,
        expenses: [exp, ...prev.expenses],
        auditLogs: appendAudit(prev, "Submitted Expense", exp.title, `₹${exp.amount.toLocaleString()} awaiting approval`),
      };
    });
  };

  const reviewExpense = (expenseId: number, decision: "approved" | "rejected") => {
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target || target.status !== "pending") return prev;
      const approver = ROLE_META[prev.currentUser.role].shortLabel;
      const updatedExpenses = prev.expenses.map((e) =>
        e.id === expenseId ? { ...e, status: decision, approvedBy: approver } : e,
      );
      const nextLedger =
        decision === "approved"
          ? [
              {
                id: nextId(prev.ledgerTransactions),
                date: target.date,
                type: "expense" as const,
                description: target.title,
                amount: target.amount,
                category: target.category,
                verified: true,
              },
              ...prev.ledgerTransactions,
            ]
          : prev.ledgerTransactions;

      return {
        ...prev,
        expenses: updatedExpenses,
        ledgerTransactions: nextLedger,
        auditLogs: appendAudit(
          prev,
          decision === "approved" ? "Approved Expense" : "Rejected Expense",
          target.title,
          `₹${target.amount.toLocaleString()} ${decision} by ${approver}`,
        ),
      };
    });
  };

  const addAnnouncement = (input: Omit<Announcement, "id" | "date">) => {
    setState((prev) => {
      const created: Announcement = { ...input, id: nextId(prev.announcements), date: todayIso() };
      return {
        ...prev,
        announcements: [created, ...prev.announcements],
        auditLogs: appendAudit(prev, "Published Announcement", created.title, `Category: ${created.category}`),
      };
    });
  };

  const addComplaint = (input: { title: string; description: string; priority: "low" | "medium" | "high"; anonymous: boolean }) => {
    setState((prev) => {
      const created: Complaint = {
        id: nextId(prev.complaints),
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: "open",
        date: todayIso(),
        anonymous: input.anonymous,
        submittedBy: input.anonymous ? "Anonymous" : prev.currentUser.flatNo || prev.currentUser.name,
      };
      return {
        ...prev,
        complaints: [created, ...prev.complaints],
        auditLogs: appendAudit(prev, "Filed Complaint", created.title, `Priority: ${created.priority}`),
      };
    });
  };

  const updateComplaint = (id: number, updates: Partial<Pick<Complaint, "status" | "assignedTo" | "priority">>) => {
    setState((prev) => {
      const target = prev.complaints.find((c) => c.id === id);
      if (!target) return prev;
      return {
        ...prev,
        complaints: prev.complaints.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        auditLogs: appendAudit(
          prev,
          "Updated Complaint",
          target.title,
          [updates.status && `status=${updates.status}`, updates.assignedTo && `assigned=${updates.assignedTo}`].filter(Boolean).join(", "),
        ),
      };
    });
  };

  const addDonationCampaign = (campaign: Omit<DonationCampaign, "id" | "raised" | "donors">) => {
    setState((prev) => {
      const created: DonationCampaign = {
        ...campaign,
        id: nextId(prev.donations),
        raised: 0,
        donors: 0,
      };
      return {
        ...prev,
        donations: [created, ...prev.donations],
        auditLogs: appendAudit(prev, "Created Fundraising Campaign", created.title, `Target: ₹${created.target.toLocaleString()}`),
      };
    });
  };

  const donateToCampaign = (campaignId: number, amount: number, method: string, razorpayMeta?: RazorpaySuccessPayload) => {
    setState((prev) => {
      const campaign = prev.donations.find((d) => d.id === campaignId);
      if (!campaign || amount <= 0) return prev;
      const refSuffix = razorpayMeta ? ` (${razorpayMeta.razorpay_payment_id})` : "";
      const contributor = prev.currentUser.flatNo || prev.currentUser.name || "Resident";
      return {
        ...prev,
        donations: prev.donations.map((d) =>
          d.id === campaignId ? { ...d, raised: d.raised + amount, donors: d.donors + 1 } : d,
        ),
        ledgerTransactions: [
          {
            id: nextId(prev.ledgerTransactions),
            date: todayIso(),
            type: "income",
            description: `Donation: ${campaign.title} (${contributor})`,
            amount,
            category: "donation",
            verified: true,
          },
          ...prev.ledgerTransactions,
        ],
        auditLogs: appendAudit(prev, "Recorded Donation", campaign.title, `₹${amount.toLocaleString()} via ${method}${refSuffix}`),
      };
    });
  };

  const castPollVote = (pollId: number, optionId: string) => {
    setState((prev) => ({
      ...prev,
      polls: prev.polls.map((poll) => {
        if (poll.id !== pollId || poll.userVotedOptionId) return poll;
        return {
          ...poll,
          totalVotes: poll.totalVotes + 1,
          userVotedOptionId: optionId,
          options: poll.options.map((opt) => (opt.id === optionId ? { ...opt, votes: opt.votes + 1 } : opt)),
        };
      }),
    }));
  };

  const addPoll = (question: string, options: string[], deadline: string) => {
    setState((prev) => {
      const cleanOpts = options.filter((o) => o.trim().length > 0);
      const poll: Poll = {
        id: nextId(prev.polls),
        question,
        options: cleanOpts.map((text, idx) => ({ id: String.fromCharCode(97 + idx), text, votes: 0 })),
        totalVotes: 0,
        deadline,
        status: "active",
      };
      return {
        ...prev,
        polls: [poll, ...prev.polls],
        auditLogs: appendAudit(prev, "Created Poll", question, `${cleanOpts.length} options, deadline ${deadline}`),
      };
    });
  };

  const addVisitor = (visitor: Omit<VisitorEntry, "id" | "timeIn" | "status">) => {
    setState((prev) => {
      const entry: VisitorEntry = {
        ...visitor,
        id: nextId(prev.visitors),
        timeIn: nowTimeLabel(),
        status: "checked-in",
      };
      return {
        ...prev,
        visitors: [entry, ...prev.visitors],
        auditLogs: appendAudit(prev, "Checked In Visitor", `${entry.name} (${entry.flat})`, entry.purpose),
      };
    });
  };

  const checkoutVisitor = (visitorId: number) => {
    setState((prev) => {
      const target = prev.visitors.find((v) => v.id === visitorId);
      if (!target) return prev;
      return {
        ...prev,
        visitors: prev.visitors.map((v) =>
          v.id === visitorId ? { ...v, status: "checked-out", timeOut: nowTimeLabel() } : v,
        ),
        auditLogs: appendAudit(prev, "Checked Out Visitor", `${target.name} (${target.flat})`, "Exited gate"),
      };
    });
  };

  const toggleEventRsvp = (eventId: number, status: "going" | "interested") => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((ev) => {
        if (ev.id !== eventId) return ev;
        const wasAttending = ev.rsvpStatus === "going";
        const willAttend = status === "going";
        const delta = wasAttending === willAttend ? 0 : willAttend ? 1 : -1;
        return { ...ev, rsvpStatus: status, attendees: Math.max(0, ev.attendees + delta) };
      }),
    }));
  };

  const addEvent = (event: Omit<ColonyEvent, "id" | "attendees" | "rsvpStatus">) => {
    setState((prev) => {
      const created: ColonyEvent = { ...event, id: nextId(prev.events), attendees: 1, rsvpStatus: "going" };
      return {
        ...prev,
        events: [created, ...prev.events],
        auditLogs: appendAudit(prev, "Created Event", created.title, `${created.date} at ${created.location}`),
      };
    });
  };

  const addMeeting = (meeting: Omit<ColonyMeeting, "id" | "attendees">) => {
    setState((prev) => {
      const created: ColonyMeeting = { ...meeting, id: nextId(prev.meetings), attendees: 1 };
      return {
        ...prev,
        meetings: [created, ...prev.meetings],
        auditLogs: appendAudit(prev, "Scheduled Meeting", created.title, `${created.date} (${created.location})`),
      };
    });
  };

  const addDocumentFolder = (name: string) => {
    setState((prev) => {
      const folder: DocumentFolder = { id: nextId(prev.documentFolders), name, documents: [] };
      return {
        ...prev,
        documentFolders: [...prev.documentFolders, folder],
        auditLogs: appendAudit(prev, "Created Document Folder", name, "Added folder to Document Vault"),
      };
    });
  };

  const addDocumentToFolder = (folderId: number, doc: Omit<VaultDocument, "id" | "date" | "uploadedBy">) => {
    setState((prev) => {
      const folder = prev.documentFolders.find((f) => f.id === folderId);
      if (!folder) return prev;
      const allDocIds = prev.documentFolders.flatMap((f) => f.documents.map((d) => d.id));
      const nextDocId = allDocIds.length ? Math.max(...allDocIds) + 1 : 1;
      const created: VaultDocument = {
        ...doc,
        id: nextDocId,
        date: todayIso(),
        uploadedBy: ROLE_META[prev.currentUser.role].shortLabel,
      };
      return {
        ...prev,
        documentFolders: prev.documentFolders.map((f) =>
          f.id === folderId ? { ...f, documents: [created, ...f.documents] } : f,
        ),
        auditLogs: appendAudit(prev, "Uploaded Document", created.name, `Added to ${folder.name}`),
      };
    });
  };

  const updateColonyConfig = (config: ColonyConfig) => {
    setState((prev) => ({
      ...prev,
      colonyConfig: config,
      auditLogs: appendAudit(prev, "Updated Colony Settings", config.colonyName, `Billing: ${config.billingMode}, Due day: ${config.dueDay}`),
    }));
  };

  const logBulkMessage = (subject: string, recipientCount: number) => {
    setState((prev) => ({
      ...prev,
      auditLogs: appendAudit(prev, "Sent Bulk Notice", subject, `Dispatched to ${recipientCount} residents`),
    }));
  };

  return (
    <ColonyContext.Provider
      value={{
        ...state,
        can,
        loginAsRole,
        switchRole,
        activatePremium,
        togglePremiumPlan,
        clearWorkspaceData,
        addResident,
        updateResident,
        importResidents,
        approveRegistration,
        rejectRegistration,
        generateMonthlyInvoices,
        payInvoice,
        syncVerifiedInvoicePayment,
        reconcileOfflinePayment,
        submitExpense,
        reviewExpense,
        addAnnouncement,
        addComplaint,
        updateComplaint,
        addDonationCampaign,
        donateToCampaign,
        castPollVote,
        addPoll,
        addVisitor,
        checkoutVisitor,
        toggleEventRsvp,
        addEvent,
        addMeeting,
        addDocumentFolder,
        addDocumentToFolder,
        updateColonyConfig,
        logBulkMessage,
      }}
    >
      {children}
    </ColonyContext.Provider>
  );
};

export function useColony() {
  const ctx = useContext(ColonyContext);
  if (!ctx) throw new Error("useColony must be used within ColonyProvider");
  return ctx;
}

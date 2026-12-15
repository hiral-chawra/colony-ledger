export type UserRole =
  | "committee"
  | "treasurer"
  | "guard"
  | "resident";

export type Permission =
  | "view_finances"
  | "generate_invoices"
  | "reconcile_payments"
  | "add_expense"
  | "approve_expense"
  | "manage_residents"
  | "approve_onboarding"
  | "manage_community"
  | "manage_complaints"
  | "manage_visitors"
  | "view_audit_log"
  | "manage_colony_config";

export interface RoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  isCommittee: boolean;
  defaultRoute: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  committee: {
    label: "Society Committee",
    shortLabel: "Committee",
    description: "Unified committee access: residents, onboarding, billing, community, complaints, config & audit log",
    isCommittee: true,
    defaultRoute: "/secretary",
  },
  treasurer: {
    label: "Society Treasurer",
    shortLabel: "Treasurer",
    description: "Financial controller: bulk invoicing, expense approvals, offline reconciliation & monthly accounts",
    isCommittee: true,
    defaultRoute: "/secretary",
  },
  guard: {
    label: "Security Guard",
    shortLabel: "Guard",
    description: "Gate visitor check-in and check-out log only (no financial access)",
    isCommittee: false,
    defaultRoute: "/visitors",
  },
  resident: {
    label: "Resident",
    shortLabel: "Resident",
    description: "Pay maintenance, view ledger & monthly accounts, raise complaints, vote in polls",
    isCommittee: false,
    defaultRoute: "/dashboard",
  },
};

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  committee: [
    "view_finances",
    "generate_invoices",
    "reconcile_payments",
    "add_expense",
    "manage_residents",
    "approve_onboarding",
    "manage_community",
    "manage_complaints",
    "manage_visitors",
    "view_audit_log",
    "manage_colony_config",
  ],
  treasurer: [
    "view_finances",
    "generate_invoices",
    "reconcile_payments",
    "add_expense",
    "approve_expense",
    "view_audit_log",
    "manage_colony_config",
  ],
  guard: ["manage_visitors"],
  resident: ["view_finances"],
};

export function normalizeRole(raw?: string | null): UserRole {
  const r = (raw ?? "").toLowerCase();
  if (r === "committee" || r === "president" || r === "secretary") return "committee";
  if (r === "treasurer") return "treasurer";
  if (r === "guard") return "guard";
  return "resident";
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isCommitteeRole(role: UserRole): boolean {
  return ROLE_META[role].isCommittee;
}

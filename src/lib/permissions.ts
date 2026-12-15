export type UserRole =
  | "president"
  | "secretary"
  | "treasurer"
  | "committee"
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
  president: {
    label: "Society President",
    shortLabel: "President",
    description: "Full society oversight, approvals, configuration, and audit access",
    isCommittee: true,
    defaultRoute: "/secretary",
  },
  secretary: {
    label: "Society Secretary",
    shortLabel: "Secretary",
    description: "Resident onboarding, billing, announcements, complaints, and operations",
    isCommittee: true,
    defaultRoute: "/secretary",
  },
  treasurer: {
    label: "Society Treasurer",
    shortLabel: "Treasurer",
    description: "Bulk invoicing, expense approvals, offline payment reconciliation, reports",
    isCommittee: true,
    defaultRoute: "/secretary",
  },
  committee: {
    label: "Committee Member",
    shortLabel: "Committee",
    description: "Community polls, events, announcements, documents, and complaint assignment",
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
    description: "Pay maintenance, view ledger, raise complaints, vote in polls",
    isCommittee: false,
    defaultRoute: "/dashboard",
  },
};

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  president: [
    "view_finances",
    "generate_invoices",
    "reconcile_payments",
    "add_expense",
    "approve_expense",
    "manage_residents",
    "approve_onboarding",
    "manage_community",
    "manage_complaints",
    "manage_visitors",
    "view_audit_log",
    "manage_colony_config",
  ],
  secretary: [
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
  committee: [
    "view_finances",
    "manage_residents",
    "manage_community",
    "manage_complaints",
    "manage_visitors",
    "view_audit_log",
  ],
  guard: ["manage_visitors"],
  resident: ["view_finances"],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isCommitteeRole(role: UserRole): boolean {
  return ROLE_META[role].isCommittee;
}

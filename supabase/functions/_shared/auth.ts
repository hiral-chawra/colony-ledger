export type NormalizedRole = "committee" | "treasurer" | "guard" | "resident";

export function normalizeRole(raw?: string | null): NormalizedRole {
  const r = (raw ?? "").trim().toLowerCase();
  if (r === "committee" || r === "president" || r === "secretary") return "committee";
  if (r === "treasurer") return "treasurer";
  if (r === "guard") return "guard";
  return "resident";
}

export function normalizeFlatNo(flatNo?: string | null): string {
  return (flatNo ?? "").trim().toUpperCase();
}

export interface ColonyMembershipRow {
  colony_id: string;
  role: string;
  flat_no: string | null;
  status: string;
}

export function canMemberPayInvoice(
  membership: ColonyMembershipRow | null | undefined,
  invoiceFlatNo: string,
): { allowed: boolean; role: NormalizedRole; reason?: string } {
  if (!membership || membership.status !== "active") {
    return {
      allowed: false,
      role: "resident",
      reason: "Active colony membership is required to pay invoices.",
    };
  }

  const role = normalizeRole(membership.role);
  if (role === "guard") {
    return {
      allowed: false,
      role,
      reason: "Security guard accounts are not permitted to access financial payments.",
    };
  }

  if (role === "committee" || role === "treasurer") {
    return { allowed: true, role };
  }

  const memberFlat = normalizeFlatNo(membership.flat_no);
  const targetFlat = normalizeFlatNo(invoiceFlatNo);
  if (!memberFlat || memberFlat !== targetFlat) {
    return {
      allowed: false,
      role,
      reason: `Residents can only pay maintenance invoices for their assigned flat (${memberFlat || "unassigned"}).`,
    };
  }

  return { allowed: true, role };
}

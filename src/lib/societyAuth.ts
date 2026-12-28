import { normalizeRole, UserRole } from "@/lib/permissions";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export interface PublicColony {
  id: string;
  name: string;
  city: string;
  committee_contact: string;
  created_at: string;
}

export interface ColonyMemberRecord {
  id: number;
  colony_id: string;
  role: UserRole;
  rawRole: string;
  status: "pending" | "active" | "suspended";
  flat_no: string;
  rejection_count: number;
  colonyName: string;
  colonyCity: string;
}

export interface ColonyDirectoryMember {
  member_id: number;
  colony_id: string;
  user_id: string;
  role: UserRole;
  flat_no: string;
  status: "pending" | "active" | "suspended";
  rejection_count: number;
  created_at: string;
  full_name: string;
  email: string;
  phone: string;
}

export type PendingOnboardingAction =
  | {
      kind: "create-society";
      name: string;
      city: string;
      committeeContact: string;
      flatNo: string;
      phone: string;
    }
  | {
      kind: "join-society";
      colonyId: string;
      role: UserRole;
      flatNo: string;
      fullName: string;
      phone: string;
      residentType: "owner" | "tenant";
    };

export type PendingSocietyCreation = Extract<PendingOnboardingAction, { kind: "create-society" }>;

export const SOCIETY_DRAFT_KEY = "society-setup-draft";
const PENDING_ACTION_KEY = "colony-pending-onboarding-action";

export function getPendingSocietyCreation(metadata: unknown): PendingSocietyCreation | null {
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) {
    return null;
  }

  const societyOnboarding = (metadata as Record<string, unknown>).society_onboarding;
  if (typeof societyOnboarding !== "object" || societyOnboarding === null || Array.isArray(societyOnboarding)) {
    return null;
  }

  const action = societyOnboarding as Record<string, unknown>;
  if (
    action.kind !== "create-society" ||
    typeof action.name !== "string" ||
    typeof action.city !== "string" ||
    typeof action.committeeContact !== "string" ||
    typeof action.flatNo !== "string" ||
    typeof action.phone !== "string"
  ) {
    return null;
  }

  return {
    kind: "create-society",
    name: action.name,
    city: action.city,
    committeeContact: action.committeeContact,
    flatNo: action.flatNo,
    phone: action.phone,
  };
}

export function savePendingOnboardingAction(action: PendingOnboardingAction) {
  try {
    localStorage.setItem(PENDING_ACTION_KEY, JSON.stringify(action));
  } catch {
    // Ignore storage quota issues
  }
}

export function getPendingOnboardingAction(): PendingOnboardingAction | null {
  try {
    const raw = localStorage.getItem(PENDING_ACTION_KEY);
    return raw ? (JSON.parse(raw) as PendingOnboardingAction) : null;
  } catch {
    return null;
  }
}

export function clearPendingOnboardingAction() {
  try {
    localStorage.removeItem(PENDING_ACTION_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchPublicColonies(): Promise<{ colonies: PublicColony[]; error?: string }> {
  if (!isSupabaseConfigured) {
    return { colonies: [], error: "Supabase is not configured." };
  }

  const rpcRes = await supabase.rpc("list_public_colonies");
  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    return { colonies: rpcRes.data as PublicColony[] };
  }

  // Fallback if older schema allows direct select on colonies
  const fallback = await supabase
    .from("colonies")
    .select("id,name,created_at")
    .order("created_at", { ascending: false });

  if (!fallback.error && Array.isArray(fallback.data)) {
    return {
      colonies: fallback.data.map((c) => ({
        id: String(c.id),
        name: String(c.name),
        city: "",
        committee_contact: "",
        created_at: String(c.created_at ?? ""),
      })),
    };
  }

  return {
    colonies: [],
    error: rpcRes.error?.message ?? fallback.error?.message ?? "Could not load societies.",
  };
}

export async function createSocietyInSupabase(input: {
  name: string;
  city: string;
  committeeContact: string;
  flatNo?: string;
  phone?: string;
}): Promise<{ colonyId: string; name: string; city: string; flatNo: string }> {
  const rpcParams = {
    p_name: input.name.trim(),
    p_city: input.city.trim(),
    p_committee_contact: input.committeeContact.trim(),
    p_flat_no: (input.flatNo ?? "").trim() || "OFFICE",
    p_phone: (input.phone ?? "").trim(),
  };
  const { data, error } = await supabase.rpc("create_society_with_committee", rpcParams);

  if (error) {
    const isMissingRpc =
      error.message.includes("Could not find the function") ||
      error.message.includes("create_society_with_committee") ||
      error.message.toLowerCase().includes("schema cache");

    if (isMissingRpc) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Authentication required.");
      }

      const flatNo = rpcParams.p_flat_no;
      const colonyInsert = await supabase
        .from("colonies")
        .insert({
          name: rpcParams.p_name,
          city: rpcParams.p_city,
          committee_contact: rpcParams.p_committee_contact,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (colonyInsert.error) {
        throw new Error(colonyInsert.error.message);
      }

      const colonyId = String(colonyInsert.data.id);
      const memberInsert = await supabase
        .from("colony_members")
        .insert({
          colony_id: colonyId,
          user_id: user.id,
          role: "committee",
          flat_no: flatNo,
          status: "active",
        })
        .select("id")
        .single();

      if (memberInsert.error) {
        await supabase.from("colonies").delete().eq("id", colonyId);
        throw new Error(memberInsert.error.message);
      }

      return {
        colonyId,
        name: rpcParams.p_name,
        city: rpcParams.p_city,
        flatNo,
      };
    }

    throw new Error(error.message);
  }

  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    colonyId: String(payload.colony_id ?? ""),
    name: String(payload.name ?? input.name.trim()),
    city: String(payload.city ?? input.city.trim()),
    flatNo: String(payload.flat_no ?? ((input.flatNo ?? "").trim() || "OFFICE")),
  };
}

export async function submitJoinSocietyRequest(input: {
  colonyId: string;
  role: UserRole;
  flatNo: string;
  fullName: string;
  phone?: string;
  residentType?: "owner" | "tenant";
}): Promise<void> {
  const cleanFlat =
    input.flatNo.trim() ||
    (input.role === "treasurer"
      ? "TREASURER"
      : input.role === "committee"
      ? "COMMITTEE"
      : input.role === "guard"
      ? "MAIN GATE"
      : "");

  const { error } = await supabase.rpc("submit_residency_request", {
    p_flat_no: cleanFlat,
    p_name: input.fullName.trim(),
    p_phone: (input.phone ?? "").trim(),
    p_resident_type: input.residentType ?? "owner",
    p_colony_id: input.colonyId,
    p_role: input.role,
  });

  if (error) {
    // Fallback to 4-arg legacy signature only if 6-arg RPC has not been applied yet
    if (error.message.includes("submit_residency_request") && error.message.includes("function")) {
      const legacy = await supabase.rpc("submit_residency_request", {
        p_flat_no: cleanFlat,
        p_name: input.fullName.trim(),
        p_phone: (input.phone ?? "").trim(),
        p_resident_type: input.residentType ?? "owner",
      });
      if (legacy.error) throw new Error(legacy.error.message);
      return;
    }
    throw new Error(error.message);
  }
}

export async function loadMembershipForUser(userId: string): Promise<ColonyMemberRecord | null> {
  const { data, error } = await supabase
    .from("colony_members")
    .select("id, colony_id, role, status, flat_no, rejection_count, created_at, colonies(name, city)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    // Retry without `city` column in case remote migration hasn't added it yet
    const fallback = await supabase
      .from("colony_members")
      .select("id, colony_id, role, status, flat_no, rejection_count, created_at, colonies(name)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (fallback.error || !fallback.data || fallback.data.length === 0) {
      return null;
    }
    const preferred = fallback.data.find((r) => r.status === "active") ?? fallback.data[0];
    const colony = Array.isArray(preferred.colonies) ? preferred.colonies[0] : preferred.colonies;
    return {
      id: Number(preferred.id),
      colony_id: String(preferred.colony_id),
      role: normalizeRole(String(preferred.role)),
      rawRole: String(preferred.role),
      status: preferred.status as ColonyMemberRecord["status"],
      flat_no: String(preferred.flat_no ?? ""),
      rejection_count: Number(preferred.rejection_count ?? 0),
      colonyName: String((colony as { name?: string } | null)?.name ?? "My Colony"),
      colonyCity: "",
    };
  }

  if (!data || data.length === 0) return null;
  const preferred = data.find((r) => r.status === "active") ?? data[0];
  const colony = Array.isArray(preferred.colonies) ? preferred.colonies[0] : preferred.colonies;

  return {
    id: Number(preferred.id),
    colony_id: String(preferred.colony_id),
    role: normalizeRole(String(preferred.role)),
    rawRole: String(preferred.role),
    status: preferred.status as ColonyMemberRecord["status"],
    flat_no: String(preferred.flat_no ?? ""),
    rejection_count: Number(preferred.rejection_count ?? 0),
    colonyName: String((colony as { name?: string } | null)?.name ?? "My Colony"),
    colonyCity: String((colony as { city?: string } | null)?.city ?? ""),
  };
}

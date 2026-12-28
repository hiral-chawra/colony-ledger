import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, ShieldAlert, UserCheck, UserMinus, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useColony } from "@/context/ColonyContext";
import { useToast } from "@/hooks/use-toast";
import { normalizeRole, ROLE_META } from "@/lib/permissions";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type PendingRow = {
  id: number;
  colony_id: string;
  user_id: string;
  flat_no: string;
  name: string;
  phone: string;
  resident_type: string;
  requested_role?: string;
  status: string;
  submitted_at: string;
};

type ExitRow = {
  id: number;
  colony_id: string;
  user_id: string;
  flat_no: string;
  reason: string | null;
  status: string;
  requested_at: string;
};

export const SecretaryApprovalQueue = () => {
  const { toast } = useToast();
  const { activeColonyId, can, refreshSupabaseDirectory } = useColony();
  const [registrations, setRegistrations] = useState<PendingRow[]>([]);
  const [exitRequests, setExitRequests] = useState<ExitRow[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured || !can("approve_onboarding")) return;
    setLoading(true);
    try {
      let regQuery = supabase
        .from("pending_registrations")
        .select("id,colony_id,user_id,flat_no,name,phone,resident_type,requested_role,status,submitted_at")
        .eq("status", "pending")
        .order("submitted_at", { ascending: true });

      let exitQuery = supabase
        .from("account_exit_requests")
        .select("id,colony_id,user_id,flat_no,reason,status,requested_at")
        .eq("status", "pending")
        .order("requested_at", { ascending: true });

      if (activeColonyId) {
        regQuery = regQuery.eq("colony_id", activeColonyId);
        exitQuery = exitQuery.eq("colony_id", activeColonyId);
      }

      const [rRes, eRes] = await Promise.all([regQuery, exitQuery]);
      setRegistrations((rRes.data as PendingRow[] | null) ?? []);
      setExitRequests((eRes.data as ExitRow[] | null) ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeColonyId, can]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!isSupabaseConfigured || !can("approve_onboarding")) return null;

  const reviewReg = async (row: PendingRow, decision: "approved" | "rejected") => {
    const { error } = await supabase.rpc("review_residency_request", {
      p_registration_id: row.id,
      p_approve: decision === "approved",
    });
    if (error) {
      toast({ title: "Review Failed", description: error.message, variant: "destructive" });
      return;
    }
    const roleLabel = ROLE_META[normalizeRole(row.requested_role ?? "resident")].label;
    toast({
      title: decision === "approved" ? "First Login Approved" : "Request Rejected",
      description:
        decision === "approved"
          ? `${row.name} (${roleLabel}${row.flat_no ? ` • ${row.flat_no}` : ""}) can now log in directly without approval.`
          : `${row.name}'s request was declined.`,
    });
    await Promise.all([load(), refreshSupabaseDirectory()]);
  };

  const reviewExit = async (id: number, decision: "approved" | "rejected") => {
    const { error } = await supabase.rpc("review_account_exit_request", {
      p_request_id: id,
      p_approve: decision === "approved",
    });
    if (error) {
      toast({ title: "Review Failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: decision === "approved" ? "Exit Approved (Suspended)" : "Exit Rejected",
    });
    await Promise.all([load(), refreshSupabaseDirectory()]);
  };

  return (
    <Card className="mb-6 border-primary/25 shadow-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserCheck className="w-5 h-5 text-primary" />
            Society Approval Queue (Synced with Supabase)
            {registrations.length + exitRequests.length > 0 && (
              <Badge>{registrations.length + exitRequests.length}</Badge>
            )}
          </CardTitle>
          <CardDescription>
            Approve first-time login requests from Residents, Society Treasurer, Committee Members, and Security Guards.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} />
          Sync Now
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {registrations.length === 0 && exitRequests.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No pending Supabase first-login approvals or exit requests right now.
          </p>
        )}

        {registrations.map((row) => {
          const role = normalizeRole(row.requested_role ?? "resident");
          return (
            <div
              key={`reg-${row.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 bg-card"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{row.name}</span>
                  <Badge variant="default">{ROLE_META[role].shortLabel}</Badge>
                  {row.flat_no && <Badge variant="secondary">{row.flat_no}</Badge>}
                  {role === "resident" && (
                    <Badge variant="outline" className="capitalize">
                      {row.resident_type}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {row.phone || "No phone"} • Submitted {new Date(row.submitted_at).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void reviewReg(row, "approved")}>
                  <CheckCircle2 className="w-4 h-4 mr-1" />
                  Approve
                </Button>
                <Button size="sm" variant="outline" onClick={() => void reviewReg(row, "rejected")}>
                  <XCircle className="w-4 h-4 mr-1" />
                  Reject
                </Button>
              </div>
            </div>
          );
        })}

        {exitRequests.map((row) => (
          <div
            key={`exit-${row.id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-destructive" />
                <span className="font-semibold">Account Removal Request — {row.flat_no}</span>
                <Badge variant="outline">Exit Request</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {row.reason || "No reason provided"} • Requested {new Date(row.requested_at).toLocaleString()}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="destructive" onClick={() => void reviewExit(row.id, "approved")}>
                <ShieldAlert className="w-4 h-4 mr-1" />
                Approve Exit
              </Button>
              <Button size="sm" variant="outline" onClick={() => void reviewExit(row.id, "rejected")}>
                Decline
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

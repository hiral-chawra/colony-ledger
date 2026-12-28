import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, RefreshCw, LogOut, ShieldAlert, CheckCircle2, ArrowRight, UserPlus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useColony } from "@/context/ColonyContext";
import { normalizeRole, ROLE_META, UserRole } from "@/lib/permissions";
import { ColonyMemberRecord, loadMembershipForUser, submitJoinSocietyRequest } from "@/lib/societyAuth";

type PendingRow = {
  id: number;
  colony_id: string;
  flat_no: string;
  name: string;
  phone: string;
  resident_type: string;
  requested_role?: string;
  status: string;
  document_note: string | null;
};

type ExitRow = {
  id: number;
  status: string;
  reason: string | null;
};

const PendingApproval = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser, refreshSupabaseSession, signOutAll } = useColony();
  const [loading, setLoading] = useState(true);
  const [membership, setMembership] = useState<ColonyMemberRecord | null>(null);
  const [pending, setPending] = useState<PendingRow | null>(null);
  const [exitReq, setExitReq] = useState<ExitRow | null>(null);
  const [resubmitting, setResubmitting] = useState(false);

  const checkStatus = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        navigate("/login");
        return;
      }

      const [memberRecord, pRes, eRes] = await Promise.all([
        loadMembershipForUser(user.id),
        supabase
          .from("pending_registrations")
          .select("id,colony_id,flat_no,name,phone,resident_type,requested_role,status,document_note")
          .eq("user_id", user.id)
          .order("submitted_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("account_exit_requests")
          .select("id,status,reason")
          .eq("user_id", user.id)
          .order("requested_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      setMembership(memberRecord);
      setPending((pRes.data as PendingRow | null) ?? null);
      setExitReq((eRes.data as ExitRow | null) ?? null);

      if (memberRecord?.status === "active") {
        await refreshSupabaseSession();
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, refreshSupabaseSession]);

  useEffect(() => {
    void checkStatus();
    const timer = window.setInterval(() => {
      void checkStatus();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [checkStatus]);

  const handleContinueToDashboard = async () => {
    const refreshed = await refreshSupabaseSession();
    const targetRole = refreshed?.role ?? membership?.role ?? currentUser.role;
    navigate(ROLE_META[targetRole].defaultRoute);
  };

  const handleResubmit = async () => {
    if (!pending) return;
    setResubmitting(true);
    try {
      const requestedRole: UserRole = normalizeRole(pending.requested_role ?? membership?.rawRole ?? "resident");
      await submitJoinSocietyRequest({
        colonyId: pending.colony_id || membership?.colony_id || "",
        role: requestedRole,
        flatNo: pending.flat_no,
        fullName: pending.name,
        phone: pending.phone,
        residentType: pending.resident_type === "tenant" ? "tenant" : "owner",
      });
      toast({
        title: "Request Re-submitted",
        description: "Your Society Committee can now review your approval request.",
      });
      await checkStatus();
    } catch (err) {
      toast({
        title: "Failed",
        description: err instanceof Error ? err.message : "Could not re-submit request.",
        variant: "destructive",
      });
    } finally {
      setResubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAll();
    navigate("/login");
  };

  const isApproved = membership?.status === "active";
  const isRejected = pending?.status === "rejected" && !isApproved;
  const isSuspended = membership?.status === "suspended" && (!isRejected || (membership?.rejection_count ?? 0) >= 5);
  const noMembershipYet = !loading && !membership && !pending;
  const effectiveRole: UserRole = membership?.role ?? normalizeRole(pending?.requested_role ?? "resident");

  return (
    <div className="min-h-screen bg-gradient-subtle flex items-center justify-center p-4">
      <Card className="w-full max-w-lg shadow-elegant">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isApproved ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              ) : isSuspended || isRejected ? (
                <ShieldAlert className="w-6 h-6 text-destructive" />
              ) : (
                <Clock className="w-6 h-6 text-amber-600" />
              )}
              <CardTitle>
                {isApproved
                  ? "First Login Approved"
                  : isSuspended
                  ? "Account Suspended"
                  : noMembershipYet
                  ? "Select a Society to Join"
                  : isRejected
                  ? "Approval Request Rejected"
                  : "Awaiting Committee Approval"}
              </CardTitle>
            </div>
            <Badge variant={isApproved ? "default" : "outline"}>{ROLE_META[effectiveRole].label}</Badge>
          </div>
          <CardDescription>
            {isApproved
              ? `Your account in ${membership?.colonyName ?? "your society"} is active. Future logins go straight to your dashboard.`
              : isSuspended
              ? "Your access is suspended by the Society Committee."
              : noMembershipYet
              ? "Your email is verified, but you haven't created or joined a society yet."
              : `First-time approval is handled by your Society Committee${membership?.colonyName ? ` (${membership.colonyName})` : ""}.`}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {noMembershipYet && (
            <div className="rounded-lg border p-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Pick an existing society to join as Resident, Treasurer, Committee Member, or Security Guard — or create a new society.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => navigate("/get-started?mode=join")}>
                  <UserPlus className="w-4 h-4 mr-2" />
                  Join a Society
                </Button>
                <Button variant="outline" onClick={() => navigate("/get-started?mode=create")}>
                  Create a Society
                </Button>
              </div>
            </div>
          )}

          {pending && (
            <div className="rounded-lg border p-3 text-sm space-y-1">
              {membership?.colonyName && (
                <div>
                  Society: <strong>{membership.colonyName}</strong>
                </div>
              )}
              <div>
                Role Requested: <strong>{ROLE_META[effectiveRole].label}</strong>
              </div>
              <div>
                Flat / Label: <strong>{pending.flat_no}</strong>
              </div>
              <div>
                Status: <strong className="uppercase">{membership?.status === "active" ? "approved" : pending.status}</strong>
              </div>
              {pending.document_note && (
                <div className="text-muted-foreground">Note: {pending.document_note}</div>
              )}
              {membership && membership.rejection_count > 0 && !isApproved && (
                <div className="text-xs text-muted-foreground">
                  Rejection attempts: {membership.rejection_count}/5
                </div>
              )}
            </div>
          )}

          {exitReq && (
            <div className="rounded-lg border p-3 text-sm">
              Account removal request: <strong className="uppercase">{exitReq.status}</strong>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {isApproved ? (
              <Button onClick={handleContinueToDashboard} className="flex-1">
                Continue to {ROLE_META[effectiveRole].shortLabel} Dashboard
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void checkStatus()} disabled={loading}>
                <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh Status
              </Button>
            )}

            {isRejected && !isSuspended && (membership?.rejection_count ?? 0) < 5 && (
              <Button onClick={handleResubmit} disabled={resubmitting}>
                {resubmitting ? "Submitting..." : "Re-submit Request"}
              </Button>
            )}

            <Button variant="ghost" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PendingApproval;

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";

interface ResidencyRequest {
  id: number;
  name: string;
  flat_no: string;
  email: string;
  phone: string;
  resident_type: string;
  submitted_at: string;
}

interface ExitRequest {
  id: number;
  flat_no: string;
  reason: string;
  requested_at: string;
}

export function SecretaryApprovalQueue() {
  const { toast } = useToast();
  const [residencyRequests, setResidencyRequests] = useState<ResidencyRequest[]>([]);
  const [exitRequests, setExitRequests] = useState<ExitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [residencyResult, exitResult] = await Promise.all([
      supabase.from("pending_registrations")
        .select("id,name,flat_no,email,phone,resident_type,submitted_at")
        .eq("status", "pending").order("submitted_at", { ascending: true }),
      supabase.from("account_exit_requests")
        .select("id,flat_no,reason,requested_at")
        .eq("status", "pending").order("requested_at", { ascending: true }),
    ]);
    if (residencyResult.error || exitResult.error) {
      toast({ title: "Could not load secretary requests", description: residencyResult.error?.message ?? exitResult.error?.message, variant: "destructive" });
    } else {
      setResidencyRequests((residencyResult.data ?? []) as ResidencyRequest[]);
      setExitRequests((exitResult.data ?? []) as ExitRequest[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const reviewResidency = async (request: ResidencyRequest, approve: boolean) => {
    setBusyId(`residency-${request.id}`);
    const { error } = await supabase.rpc("review_residency_request", { p_registration_id: request.id, p_approve: approve });
    setBusyId(null);
    if (error) {
      toast({ title: "Could not review signup", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: approve ? "Resident approved" : "Signup rejected", description: `${request.name} • ${request.flat_no}` });
    await refresh();
  };

  const reviewExit = async (request: ExitRequest, approve: boolean) => {
    setBusyId(`exit-${request.id}`);
    const { error } = await supabase.rpc("review_account_exit_request", { p_request_id: request.id, p_approve: approve });
    setBusyId(null);
    if (error) {
      toast({ title: "Could not review exit request", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: approve ? "Flat released" : "Exit request rejected",
      description: approve ? `${request.flat_no} is now awaiting a new owner. Historical records were kept.` : request.flat_no,
    });
    await refresh();
  };

  const total = residencyRequests.length + exitRequests.length;
  return (
    <Card className="border-primary/20">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">Secretary Approvals <Badge variant="secondary">{total}</Badge></CardTitle>
          <CardDescription>New resident signups and account exit requests. This list refreshes automatically.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading} aria-label="Refresh requests">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {residencyRequests.map((request) => (
          <div key={`registration-${request.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="font-medium">New signup: {request.name} <span className="text-muted-foreground">({request.flat_no})</span></p>
              <p className="text-xs text-muted-foreground">{request.email} • {request.phone || "No phone"} • {request.resident_type} • {new Date(request.submitted_at).toLocaleString()}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void reviewResidency(request, true)} disabled={busyId !== null}><CheckCircle2 className="mr-1 h-4 w-4" />Approve</Button>
              <Button size="sm" variant="outline" onClick={() => void reviewResidency(request, false)} disabled={busyId !== null}><XCircle className="mr-1 h-4 w-4" />Reject</Button>
            </div>
          </div>
        ))}
        {exitRequests.map((request) => (
          <div key={`exit-${request.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 p-3">
            <div>
              <p className="font-medium">Account exit request: {request.flat_no}</p>
              <p className="text-xs text-muted-foreground">{request.reason || "No reason provided"} • {new Date(request.requested_at).toLocaleString()}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void reviewExit(request, true)} disabled={busyId !== null}><CheckCircle2 className="mr-1 h-4 w-4" />Approve & release flat</Button>
              <Button size="sm" variant="outline" onClick={() => void reviewExit(request, false)} disabled={busyId !== null}><XCircle className="mr-1 h-4 w-4" />Reject</Button>
            </div>
          </div>
        ))}
        {!loading && total === 0 && <p className="py-3 text-sm text-muted-foreground">No requests waiting for approval.</p>}
      </CardContent>
    </Card>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Clock3, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";

type Membership = { status: "pending" | "active" | "suspended"; flat_no: string; rejection_count: number };
type Registration = { status: "pending" | "approved" | "rejected"; name: string; submitted_at: string };
type ExitRequest = { status: "pending" | "approved" | "rejected"; flat_no: string; requested_at: string };

export default function PendingApproval() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [membership, setMembership] = useState<Membership | null>(null);
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [exitRequest, setExitRequest] = useState<ExitRequest | null>(null);
  const [flatNo, setFlatNo] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: userResult } = await supabase.auth.getUser();
    const user = userResult.user;
    if (!user) { navigate("/login", { replace: true }); return; }
    const [{ data: membershipRows }, { data: registrationRows }, { data: exitRows }] = await Promise.all([
      supabase.from("colony_members").select("status,flat_no,rejection_count").eq("user_id", user.id).limit(1),
      supabase.from("pending_registrations").select("status,name,submitted_at").eq("user_id", user.id).order("submitted_at", { ascending: false }).limit(1),
      supabase.from("account_exit_requests").select("status,flat_no,requested_at").eq("user_id", user.id).order("requested_at", { ascending: false }).limit(1),
    ]);
    const currentMembership = membershipRows?.[0] as Membership | undefined;
    setMembership(currentMembership ?? null);
    setFlatNo(currentMembership?.flat_no ?? "");
    setRegistration((registrationRows?.[0] as Registration | undefined) ?? null);
    setExitRequest((exitRows?.[0] as ExitRequest | undefined) ?? null);
  }, [navigate]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const submitAgain = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { data: userResult } = await supabase.auth.getUser();
    const user = userResult.user;
    const fullName = String(user?.user_metadata?.full_name ?? user?.email ?? "Resident");
    const { error } = await supabase.rpc("submit_residency_request", {
      p_flat_no: flatNo.trim(), p_name: fullName,
      p_phone: String(user?.user_metadata?.phone ?? ""),
      p_resident_type: String(user?.user_metadata?.resident_type ?? "owner"),
    });
    setBusy(false);
    if (error) {
      toast({ title: "Could not resubmit", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Request submitted", description: "The Society Committee will review your details." });
    await load();
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate("/login", { replace: true }); };
  const pending = membership?.status === "pending";
  const rejected = membership?.status === "suspended";
  const exitApproved = rejected && exitRequest?.status === "approved";
  const attemptsLeft = Math.max(0, 5 - (membership?.rejection_count ?? 0));

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-premium-light/20 p-4">
      <Card className="w-full max-w-lg shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary"><Building2 className="h-7 w-7 text-primary-foreground" /></div>
          <CardTitle>{pending ? "Waiting for Society Committee approval" : exitApproved ? "Account closure approved" : rejected ? "Signup needs another review" : registration?.status === "approved" ? "Signup approved" : "Colony access pending"}</CardTitle>
          <CardDescription>{membership?.flat_no ? `Flat ${membership.flat_no}` : "Your account is not active in the colony yet."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 text-center">
          {pending ? <>
            <Clock3 className="mx-auto h-8 w-8 text-primary" />
            <p className="text-sm text-muted-foreground">Your signup has reached the Society Committee secretary. You can use Colony Ledger after they verify and approve your residency.</p>
          </> : exitApproved ? <p className="text-sm text-muted-foreground">Your colony access is suspended and {exitRequest?.flat_no} is marked as awaiting a new owner. Historical colony records remain available to the Society Committee.</p> : rejected ? <>
            <p className="text-sm text-muted-foreground">The committee rejected the last request. You have {attemptsLeft} of 5 signup {attemptsLeft === 1 ? "attempt" : "attempts"} remaining.</p>
            {attemptsLeft > 0 ? <form onSubmit={submitAgain} className="space-y-3 text-left">
              <div className="space-y-2"><Label htmlFor="retry-flat">Flat number</Label><Input id="retry-flat" value={flatNo} onChange={(event) => setFlatNo(event.target.value)} required /></div>
              <Button className="w-full" disabled={busy}>{busy ? "Submitting…" : "Submit another request"}</Button>
            </form> : <p className="text-sm font-medium text-destructive">You have used all five attempts. Contact the Society Committee.</p>}
          </> : registration?.status === "approved" ? <p className="text-sm text-muted-foreground">Your residency is approved. Sign in again to enter Colony Ledger.</p> : <p className="text-sm text-muted-foreground">Sign in again or contact the Society Committee for help with your signup.</p>}
          <Button variant="outline" className="w-full" onClick={() => void signOut()}><LogOut className="mr-2 h-4 w-4" />Sign out</Button>
        </CardContent>
      </Card>
    </main>
  );
}

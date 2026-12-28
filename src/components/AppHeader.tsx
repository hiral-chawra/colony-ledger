import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Crown, LogOut, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useColony } from "@/context/ColonyContext";
import { ROLE_META, UserRole } from "@/lib/permissions";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  backPath?: string;
  rightSlot?: React.ReactNode;
  onUpgradeClick?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  showBack = true,
  backPath,
  rightSlot,
  onUpgradeClick,
}) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { authMode, currentUser, isPremium, colonyConfig, switchRole, togglePremiumPlan, clearWorkspaceData, signOutAll } = useColony();
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [exitReason, setExitReason] = useState("");
  const [exitPending, setExitPending] = useState(false);
  const [exitBusy, setExitBusy] = useState(false);

  useEffect(() => {
    if (currentUser.role !== "resident") return;
    let mounted = true;
    void (async () => {
      const { data: userResult } = await supabase.auth.getUser();
      if (!userResult.user) return;
      const { data } = await supabase.from("account_exit_requests").select("id")
        .eq("user_id", userResult.user.id).eq("status", "pending").limit(1);
      if (mounted) setExitPending(Boolean(data?.length));
    })();
    return () => { mounted = false; };
  }, [currentUser.role, currentUser.email]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    const checkMembership = async () => {
      const { data: userResult } = await supabase.auth.getUser();
      if (!userResult.user) return;
      const { data } = await supabase.from("colony_members").select("status")
        .eq("user_id", userResult.user.id).limit(1).maybeSingle();
      if (mounted && data?.status === "suspended") navigate("/pending-approval", { replace: true });
    };
    void checkMembership();
    const timer = window.setInterval(() => void checkMembership(), 15000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [currentUser.role, currentUser.email, navigate]);

  const submitExitRequest = async () => {
    setExitBusy(true);
    const { error } = await supabase.rpc("submit_account_exit_request", { p_reason: exitReason.trim() });
    setExitBusy(false);
    if (error) {
      toast({ title: "Could not submit exit request", description: error.message, variant: "destructive" });
      return;
    }
    setExitPending(true);
    setExitDialogOpen(false);
    setExitReason("");
    toast({ title: "Exit request sent", description: "The Society Committee secretary will review it." });
  };

  const handleRoleChange = (role: UserRole) => {
    switchRole(role);
    toast({
      title: `Switched to ${ROLE_META[role].label}`,
      description: ROLE_META[role].description,
    });
    navigate(ROLE_META[role].defaultRoute);
  };

  return (
    <header className="bg-card border-b border-border shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-border/60">
          <button
            type="button"
            onClick={() => navigate(ROLE_META[currentUser.role].defaultRoute)}
            className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity"
          >
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Building2 className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <span className="font-bold text-sm text-foreground block leading-tight">{colonyConfig.colonyName}</span>
              <span className="text-xs text-muted-foreground">Colony Ledger</span>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser.role === "resident" && <Button size="sm" variant="outline" className="h-8 text-xs" disabled={exitPending} onClick={() => setExitDialogOpen(true)}>
              {exitPending ? "Exit request pending" : "Request account closure"}
            </Button>}
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary hidden sm:block" />
              {authMode === "supabase" ? (
                <Badge variant="outline" className="h-8 px-3 text-xs font-medium">
                  {ROLE_META[currentUser.role].shortLabel}
                  {currentUser.flatNo ? ` • ${currentUser.flatNo}` : ""}
                </Badge>
              ) : (
                <Select value={currentUser.role} onValueChange={(v) => handleRoleChange(v as UserRole)}>
                  <SelectTrigger className="h-8 w-[170px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
                      <SelectItem key={role} value={role} className="text-xs">
                        {ROLE_META[role].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {isPremium ? (
              <Badge
                onClick={togglePremiumPlan}
                className="cursor-pointer bg-premium text-premium-foreground hover:bg-premium/90 h-8 px-3"
                title="Click to toggle Free/Premium plan"
              >
                <Crown className="w-3.5 h-3.5 mr-1" />
                Premium Active
              </Badge>
            ) : (
              <Button
                size="sm"
                onClick={onUpgradeClick ?? togglePremiumPlan}
                className="h-8 bg-premium hover:bg-premium/90 text-premium-foreground text-xs"
              >
                <Crown className="w-3.5 h-3.5 mr-1" />
                Upgrade
              </Button>
            )}

            {authMode === "local" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  clearWorkspaceData();
                  toast({ title: "Workspace cleared", description: "All local colony records have been cleared." });
                }}
                title="Clear Local Data"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs text-muted-foreground"
              onClick={() => {
                void signOutAll().then(() => navigate("/login"));
              }}
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {showBack && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => (backPath ? navigate(backPath) : navigate(-1))}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Back
              </Button>
            )}
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
        </div>
      </div>
      <Dialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request account closure</DialogTitle>
            <DialogDescription>The secretary will review this request. If approved, your colony access will be suspended and the flat will show as awaiting a new owner. Historical invoices and payments stay in the colony records.</DialogDescription>
          </DialogHeader>
          <Textarea value={exitReason} onChange={(event) => setExitReason(event.target.value)} placeholder="Optional note for the secretary" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setExitDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => void submitExitRequest()} disabled={exitBusy}>{exitBusy ? "Sending…" : "Send request"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
};

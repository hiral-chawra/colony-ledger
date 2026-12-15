import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Crown, LogOut, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useColony } from "@/context/ColonyContext";
import { ROLE_META, UserRole } from "@/lib/permissions";
import { useToast } from "@/hooks/use-toast";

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
  const { currentUser, isPremium, colonyConfig, switchRole, togglePremiumPlan, clearWorkspaceData } = useColony();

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
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary hidden sm:block" />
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

            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs text-muted-foreground"
              onClick={() => navigate("/login")}
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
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
    </header>
  );
};

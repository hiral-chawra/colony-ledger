import React from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useColony } from "@/context/ColonyContext";
import { Permission, ROLE_META, UserRole } from "@/lib/permissions";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requiredPermission?: Permission;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  requiredPermission,
}) => {
  const { authMode, authStatus, currentUser, can } = useColony();

  if (authMode === "supabase") {
    if (authStatus === "loading") {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm">Verifying society session...</p>
        </div>
      );
    }

    if (authStatus === "anonymous") {
      return <Navigate to="/login" replace />;
    }

    if (authStatus === "pending") {
      return <Navigate to="/pending-approval" replace />;
    }
  }

  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to={ROLE_META[currentUser.role].defaultRoute} replace />;
  }

  if (requiredPermission && !can(requiredPermission)) {
    return <Navigate to={ROLE_META[currentUser.role].defaultRoute} replace />;
  }

  return <>{children}</>;
};

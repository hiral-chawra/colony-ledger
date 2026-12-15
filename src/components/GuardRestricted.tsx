import { useNavigate } from "react-router-dom";
import { ShieldAlert, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/AppHeader";

interface GuardRestrictedProps {
  areaName?: string;
}

export const GuardRestricted = ({ areaName = "this section" }: GuardRestrictedProps) => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <AppHeader title="Access Restricted" subtitle="Role-based access control" showBack={false} />
      <main className="max-w-xl mx-auto px-4 py-16">
        <Card className="border-destructive/30">
          <CardHeader className="text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-destructive/10 flex items-center justify-center mb-3">
              <ShieldAlert className="w-7 h-7 text-destructive" />
            </div>
            <CardTitle>Restricted for Security Guard Role</CardTitle>
            <CardDescription className="text-base mt-2">
              Security Guard accounts only have access to Gate Visitor check-in and check-out logs.
              Society finances, invoices, and {areaName} are restricted to Residents and Committee members.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button onClick={() => navigate("/visitors")} className="h-11 px-6">
              <UserCheck className="w-4 h-4 mr-2" />
              Go to Gate Visitor Desk
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

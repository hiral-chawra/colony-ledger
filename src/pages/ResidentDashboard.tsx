import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Receipt,
  FileText,
  CreditCard,
  MessageSquare,
  Users,
  Calendar,
  Vote,
  FolderOpen,
  Lock,
  Crown,
  CheckCircle2,
  Bell,
  Video,
} from "lucide-react";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { ResidentAnalyticsSection } from "@/components/DashboardCharts";
import {
  DashboardAlertBanner,
  DashboardFilters,
  GlobalFilterBar,
  KpiSummaryStrip,
  QuickActionsDock,
} from "@/components/DashboardEnhancements";
import { useColony } from "@/context/ColonyContext";

const ResidentDashboard = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [filters, setFilters] = useState<DashboardFilters>({
    timeframe: "6m",
    customMonth: new Date().toISOString().slice(0, 7),
    wing: "all",
    category: "all",
  });
  const navigate = useNavigate();
  const { currentUser, isPremium, colonyConfig, invoices } = useColony();

  const pendingInvoice = invoices.find(
    (inv) => inv.flatNo === currentUser.flatNo && inv.status !== "paid",
  ) ?? invoices.find((inv) => inv.status !== "paid");

  const freeFeatures = [
    { icon: CreditCard, title: "Pay Maintenance", description: "View and pay your monthly dues", path: "/invoices" },
    { icon: FileText, title: "Transparent Ledger", description: "View all income & expenses", path: "/ledger" },
    { icon: Receipt, title: "Payment History", description: "Track past payments & receipts", path: "/payments" },
    { icon: Receipt, title: "Auto Monthly Accounts", description: "Monthly collection count & PDF reports", path: "/reports" },
    { icon: Users, title: "Donations & Fundraising", description: "Support colony events", path: "/donations" },
    { icon: Vote, title: "Voting & Polls", description: "View and participate in polls", path: "/polls" },
    { icon: MessageSquare, title: "Complaints", description: "Raise & track maintenance issues", path: "/complaints" },
    { icon: Bell, title: "Announcements", description: "Read important colony notices", path: "/announcements" },
  ];

  const premiumFeatures = [
    { icon: Users, title: "Visitor Management", description: "Guard view & visitor tracking", path: "/visitors" },
    { icon: Calendar, title: "Community Events", description: "RSVPs, galleries & schedules", path: "/events" },
    { icon: Video, title: "Society Meetings", description: "Agendas, calendar & minutes", path: "/meetings" },
    { icon: FolderOpen, title: "Document Vault", description: "Access bylaws, contracts & audits", path: "/documents" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title={`Welcome, ${currentUser.name}`}
        subtitle={currentUser.flatNo ? `${colonyConfig.colonyName}, Flat ${currentUser.flatNo}` : colonyConfig.colonyName}
        showBack={false}
        onUpgradeClick={() => setShowPremiumModal(true)}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <DashboardAlertBanner mode="resident" />

        <GlobalFilterBar filters={filters} onChange={setFilters} />

        <QuickActionsDock />

        <KpiSummaryStrip filters={filters} />

        {/* Maintenance Due Card */}
        {pendingInvoice ? (
          <Card className="mb-8 border-destructive/20 bg-gradient-to-r from-destructive/5 to-background shadow-md">
            <CardContent className="pt-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Receipt className="w-6 h-6 text-destructive" />
                    <h3 className="text-lg font-semibold">
                      Maintenance Due ({pendingInvoice.month} • {pendingInvoice.flatNo})
                    </h3>
                  </div>
                  <p className="text-3xl font-bold text-foreground">
                    ₹{pendingInvoice.amount.toLocaleString()}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">Due by {pendingInvoice.dueDate}</p>
                </div>
                <Button
                  size="lg"
                  className="h-12 px-8 text-base font-semibold"
                  onClick={() => navigate(`/payment/${pendingInvoice.id}`)}
                >
                  Pay Now
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="mb-8 border-success/20 bg-success/5 shadow-sm">
            <CardContent className="pt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-8 h-8 text-success" />
                <div>
                  <h3 className="text-lg font-semibold text-foreground">All Maintenance Dues Paid</h3>
                  <p className="text-sm text-muted-foreground">No pending invoices for {currentUser.flatNo}</p>
                </div>
              </div>
              <Button variant="outline" onClick={() => navigate("/payments")}>
                View Payment History
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Resident Analytics */}
        <ResidentAnalyticsSection filters={filters} />

        {/* Free Features */}
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <CheckCircle2 className="w-6 h-6 text-success" />
            <h2 className="text-2xl font-bold text-foreground">Colony Services</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {freeFeatures.map((feature) => (
              <Card
                key={feature.title}
                className="hover:shadow-lg transition-all cursor-pointer group"
                onClick={() => navigate(feature.path)}
              >
                <CardHeader>
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-3 group-hover:bg-primary group-hover:scale-110 transition-all">
                    <feature.icon className="w-6 h-6 text-primary group-hover:text-primary-foreground" />
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                  <CardDescription className="text-sm">{feature.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        {/* Premium Features */}
        <section>
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <Crown className="w-6 h-6 text-premium" />
            <h2 className="text-2xl font-bold text-foreground">Premium Features</h2>
            <Badge variant="secondary" className="ml-2 bg-premium-light text-premium border-premium">
              {isPremium ? "Unlocked" : "₹500/month per colony"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {premiumFeatures.map((feature) => (
              <Card
                key={feature.title}
                className="relative overflow-hidden cursor-pointer hover:shadow-lg transition-all"
                onClick={() => navigate(feature.path)}
              >
                {!isPremium && (
                  <div className="absolute inset-0 bg-gradient-to-br from-premium/5 to-premium/10 pointer-events-none" />
                )}
                <CardHeader className="relative">
                  <div className="w-12 h-12 bg-premium/10 rounded-xl flex items-center justify-center mb-3">
                    <feature.icon className="w-6 h-6 text-premium" />
                  </div>
                  <div className="absolute top-4 right-4">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow ${isPremium ? "bg-success text-success-foreground" : "bg-premium text-premium-foreground"}`}>
                      {isPremium ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                  <CardDescription className="text-sm">{feature.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
          {!isPremium && (
            <div className="mt-8 text-center">
              <Button
                size="lg"
                onClick={() => setShowPremiumModal(true)}
                className="bg-premium hover:bg-premium/90 text-premium-foreground h-12 px-10 text-base font-semibold shadow-lg"
              >
                <Crown className="w-5 h-5 mr-2" />
                Unlock All Premium Features
              </Button>
            </div>
          )}
        </section>
      </main>

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default ResidentDashboard;

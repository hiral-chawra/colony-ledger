import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Heart, Plus, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { RazorpayDemoModal } from "@/components/RazorpayDemoModal";
import { DonationCampaign, useColony } from "@/context/ColonyContext";
import { createDemoRazorpayOrder, RazorpayOrder, RazorpaySuccessPayload } from "@/lib/razorpay";

const Donations = () => {
  const { toast } = useToast();
  const { currentUser, can, colonyConfig, donations, addDonationCampaign, donateToCampaign } = useColony();
  const [selectedCampaign, setSelectedCampaign] = useState<DonationCampaign | null>(null);
  const [amount, setAmount] = useState("1000");
  const [razorpayOrder, setRazorpayOrder] = useState<RazorpayOrder | null>(null);
  const [razorpayOpen, setRazorpayOpen] = useState(false);

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTarget, setNewTarget] = useState("50000");
  const [newDueDate, setNewDueDate] = useState("");

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="donations" />;
  }

  const handleProceedToRazorpay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign) return;
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) return;

    const order = createDemoRazorpayOrder({
      amountInRupees: numericAmount,
      receipt: `don_${selectedCampaign.id}_${Date.now()}`,
      description: `Donation: ${selectedCampaign.title}`,
      notes: { campaignId: String(selectedCampaign.id) },
    });
    setRazorpayOrder(order);
    setRazorpayOpen(true);
  };

  const handleRazorpaySuccess = (payload: RazorpaySuccessPayload) => {
    if (!selectedCampaign) return;
    const numericAmount = Number(amount);
    donateToCampaign(selectedCampaign.id, numericAmount, payload.method, payload);
    toast({
      title: "Donation Recorded via Razorpay",
      description: `Thank you! ₹${numericAmount.toLocaleString()} contributed (${payload.razorpay_payment_id}).`,
    });
    setSelectedCampaign(null);
  };

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    addDonationCampaign({
      title: newTitle.trim(),
      description: newDesc.trim(),
      target: Number(newTarget) || 10000,
      dueDate: newDueDate.trim() || "TBD",
    });
    toast({ title: "Campaign Created", description: `"${newTitle}" is now open for contributions.` });
    setNewTitle("");
    setNewDesc("");
    setNewTarget("50000");
    setNewDueDate("");
    setShowCreateDialog(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Donations & Fundraising"
        subtitle="Support colony events and community improvements"
        rightSlot={
          (can("manage_community") || can("generate_invoices")) && (
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              New Campaign
            </Button>
          )
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {donations.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Heart className="w-10 h-10 text-muted-foreground mx-auto" />
              <p className="font-semibold text-foreground">No fundraising campaigns yet</p>
              <p className="text-sm text-muted-foreground">
                Society committee members can launch campaigns for festivals, park upgrades, or security projects.
              </p>
              {(can("manage_community") || can("generate_invoices")) && (
                <Button onClick={() => setShowCreateDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create First Campaign
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {donations.map((donation) => {
              const percentage = Math.min(100, (donation.raised / donation.target) * 100);
              return (
                <Card key={donation.id} className="hover:shadow-lg transition-all">
                  <CardHeader>
                    <div className="flex items-start justify-between mb-2">
                      <Heart className="w-6 h-6 text-destructive" />
                      <Badge variant="secondary">{donation.donors} donors</Badge>
                    </div>
                    <CardTitle className="text-xl">{donation.title}</CardTitle>
                    <CardDescription className="text-base">{donation.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <div className="flex justify-between text-sm mb-2">
                        <span className="text-muted-foreground">Raised</span>
                        <span className="font-semibold">
                          ₹{donation.raised.toLocaleString()} / ₹{donation.target.toLocaleString()}
                        </span>
                      </div>
                      <Progress value={percentage} className="h-3" />
                      <p className="text-sm text-muted-foreground mt-2">{percentage.toFixed(0)}% funded</p>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <TrendingUp className="w-4 h-4" />
                      <span>Due by {donation.dueDate}</span>
                    </div>

                    <Button className="w-full" onClick={() => setSelectedCampaign(donation)}>
                      Contribute Now
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Fundraising Campaign</DialogTitle>
            <DialogDescription>Launch a transparent colony donation drive</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCampaign} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Campaign Title</Label>
              <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder="e.g., Solar Street Lighting" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} required placeholder="Purpose of funds..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Target Amount (₹)</Label>
                <Input type="number" min={1} value={newTarget} onChange={(e) => setNewTarget(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} placeholder="e.g., 31 Jan 2027" required />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
              <Button type="submit">Create Campaign</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedCampaign !== null && !razorpayOpen} onOpenChange={(o) => !o && setSelectedCampaign(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contribute to {selectedCampaign?.title}</DialogTitle>
            <DialogDescription>Paid via Razorpay Demo Checkout and posted to the society ledger</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleProceedToRazorpay} className="space-y-4">
            <div className="flex gap-2">
              {["500", "1000", "2500", "5000"].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={amount === preset ? "default" : "outline"}
                  onClick={() => setAmount(preset)}
                >
                  ₹{preset}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Contribution Amount (₹)</Label>
              <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSelectedCampaign(null)}>Cancel</Button>
              <Button type="submit">Pay ₹{Number(amount || 0).toLocaleString()} with Razorpay</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <RazorpayDemoModal
        open={razorpayOpen}
        onOpenChange={setRazorpayOpen}
        order={razorpayOrder}
        merchantName={colonyConfig.colonyName}
        customerName={currentUser.name}
        customerEmail={currentUser.email || "resident@colony.local"}
        upiId={colonyConfig.upiId}
        onSuccess={handleRazorpaySuccess}
        onFailure={(reason) => toast({ title: "Donation Cancelled", description: reason, variant: "destructive" })}
      />
    </div>
  );
};

export default Donations;

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Crown, Check } from "lucide-react";
import { useColony } from "@/context/ColonyContext";
import { useToast } from "@/hooks/use-toast";

interface PremiumModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PremiumModal = ({ open, onOpenChange }: PremiumModalProps) => {
  const { activatePremium, isPremium, colonyConfig } = useColony();
  const { toast } = useToast();

  const features = [
    "Visitor Management System & Guard Gate Desk",
    "Event & Meeting Scheduling with Calendar Export",
    "Create & Participate in Community Polls",
    "Anonymous Complaint Option & Priority Levels",
    "Document Vault with Folders & Previews",
    "Auto Monthly Account Summary",
    "Committee Audit Log & Advanced Controls",
    "Priority Support",
  ];

  const handleActivate = () => {
    activatePremium();
    toast({
      title: "Premium Activated!",
      description: `All premium colony features are now unlocked for ${colonyConfig.colonyName}.`,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto w-16 h-16 bg-premium rounded-2xl flex items-center justify-center shadow-lg mb-4">
            <Crown className="w-8 h-8 text-premium-foreground" />
          </div>
          <DialogTitle className="text-2xl text-center">
            {isPremium ? "Premium Active" : "Upgrade to Premium"}
          </DialogTitle>
          <DialogDescription className="text-center text-base">
            Unlock powerful features for better colony management
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-premium-light/20 border border-premium/20 rounded-xl p-6 text-center">
            <div className="text-4xl font-bold text-premium mb-1">₹500</div>
            <div className="text-sm text-muted-foreground">per colony / per month</div>
          </div>

          <div className="space-y-3">
            {features.map((feature) => (
              <div key={feature} className="flex items-center gap-3">
                <div className="w-5 h-5 bg-success/10 rounded-full flex items-center justify-center flex-shrink-0">
                  <Check className="w-3 h-3 text-success" />
                </div>
                <span className="text-sm text-foreground">{feature}</span>
              </div>
            ))}
          </div>

          <Button
            className="w-full h-12 bg-premium hover:bg-premium/90 text-premium-foreground text-base font-semibold"
            onClick={handleActivate}
            disabled={isPremium}
          >
            <Crown className="w-4 h-4 mr-2" />
            {isPremium ? "Already Active" : "Activate Premium Now"}
          </Button>

          <p className="text-xs text-center text-muted-foreground">
            Cancel anytime. No hidden fees.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PremiumModal;

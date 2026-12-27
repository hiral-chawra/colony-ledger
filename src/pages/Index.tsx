import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { Building2, Shield, TrendingUp, Users, CheckCircle, Crown } from "lucide-react";

const Index = () => {
  const navigate = useNavigate();

  const features = [
    { icon: Shield, title: "Transparent Ledger", description: "Clear and verified financial records" },
    { icon: TrendingUp, title: "Easy Payments", description: "Pay maintenance with one click" },
    { icon: Users, title: "Community Management", description: "Announcements, polls, and events" },
    { icon: CheckCircle, title: "Digital Receipts", description: "All documents in one place" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-premium-light/10">
      {/* Hero Section */}
      <header className="pt-20 pb-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-primary rounded-3xl shadow-lg mb-8">
              <Building2 className="w-10 h-10 text-primary-foreground" />
            </div>
            <h1 className="text-5xl md:text-6xl font-bold text-foreground mb-6">
              Colony Ledger
            </h1>
            <p className="text-xl md:text-2xl text-muted-foreground mb-12 max-w-3xl mx-auto">
              Modern colony management made simple. Transparent finances, easy payments, 
              and seamless communication for residential communities.
            </p>
            <div className="flex gap-4 justify-center">
              <Button 
                size="lg"
                onClick={() => navigate("/get-started")}
                className="h-14 px-8 text-lg font-semibold shadow-lg"
              >
                Get Started
              </Button>
              <Button 
                size="lg"
                variant="outline"
                onClick={() => navigate("/login")}
                className="h-14 px-8 text-lg font-semibold"
              >
                Sign In
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Features Section */}
      <section className="py-20 bg-card">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Everything You Need
            </h2>
            <p className="text-lg text-muted-foreground">
              Powerful features for modern colony management
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature) => (
              <div key={feature.title} className="text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-2xl mb-4">
                  <feature.icon className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold text-foreground mb-2">
                  {feature.title}
                </h3>
                <p className="text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Premium CTA Section */}
      <section className="py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-r from-premium/10 to-premium/5 rounded-3xl p-12 text-center border border-premium/20 shadow-lg">
            <Crown className="w-16 h-16 text-premium mx-auto mb-6" />
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Premium Membership
            </h2>
            <p className="text-lg text-muted-foreground mb-8">
              Unlock advanced features like visitor management, polls, events, and document vault
            </p>
            <div className="text-4xl font-bold text-premium mb-8">
              ₹500 <span className="text-lg font-normal text-muted-foreground">/ colony / month</span>
            </div>
            <Button 
              size="lg"
              onClick={() => navigate("/login")}
              className="bg-premium hover:bg-premium/90 text-premium-foreground h-14 px-12 text-lg font-semibold shadow-lg"
            >
              Start Free Trial
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Index;

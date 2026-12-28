import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ShieldCheck, Building2, MailCheck, LogOut, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useColony } from "@/context/ColonyContext";
import { ROLE_META, UserRole } from "@/lib/permissions";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  fetchPublicColonies,
  PublicColony,
  savePendingOnboardingAction,
  submitJoinSocietyRequest,
} from "@/lib/societyAuth";

const SIGNUP_ROLES: { value: UserRole; label: string }[] = [
  { value: "resident", label: "Resident (Flat Owner / Tenant)" },
  { value: "treasurer", label: "Society Treasurer" },
  { value: "committee", label: "Society Committee Member" },
  { value: "guard", label: "Security Guard" },
];

const Login = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    authMode,
    authStatus,
    currentUser,
    colonyConfig,
    loginAsRole,
    refreshSupabaseSession,
    signOutAll,
  } = useColony();

  // Sign-In state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [localRole, setLocalRole] = useState<UserRole>("resident");
  const [localFlatNo, setLocalFlatNo] = useState("A-101");

  // Sign-Up state
  const [colonies, setColonies] = useState<PublicColony[]>([]);
  const [selectedColonyId, setSelectedColonyId] = useState("");
  const [signupRole, setSignupRole] = useState<UserRole>("resident");
  const [residentType, setResidentType] = useState<"owner" | "tenant">("owner");
  const [signupName, setSignupName] = useState("");
  const [signupFlatNo, setSignupFlatNo] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");

  // Auth helpers
  const [isLoading, setIsLoading] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    void fetchPublicColonies().then(({ colonies: list }) => {
      setColonies(list);
      if (list.length > 0 && !selectedColonyId) {
        setSelectedColonyId(list[0].id);
      }
    });

    const hash = window.location.hash;
    if (hash && hash.includes("type=recovery")) {
      setIsRecoveryMode(true);
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecoveryMode(true);
      }
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isSupabaseConfigured) {
      loginAsRole(localRole, loginEmail, loginEmail.split("@")[0] || ROLE_META[localRole].shortLabel, localFlatNo);
      toast({
        title: `Signed In (${ROLE_META[localRole].label})`,
        description: "Local workspace mode active.",
      });
      navigate(ROLE_META[localRole].defaultRoute);
      return;
    }

    if (!loginEmail.trim() || !loginPassword) {
      toast({
        title: "Missing Credentials",
        description: "Please enter both email and password.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    setUnconfirmedEmail(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });

      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setUnconfirmedEmail(loginEmail.trim());
        }
        toast({ title: "Sign In Failed", description: error.message, variant: "destructive" });
        return;
      }

      if (!data.user) {
        toast({ title: "Sign In Error", description: "Unable to resolve your account.", variant: "destructive" });
        return;
      }

      const membership = await refreshSupabaseSession();
      if (!membership) {
        toast({
          title: "Society Membership Needed",
          description: "Choose a society to create or join first.",
        });
        navigate("/get-started");
        return;
      }

      if (membership.status === "pending" || membership.status === "suspended") {
        toast({
          title: membership.status === "suspended" ? "Account Suspended" : "Awaiting Committee Approval",
          description:
            membership.status === "suspended"
              ? "Your account has been suspended by the Society Committee."
              : "First-login approval is required from your Society Committee.",
        });
        navigate("/pending-approval");
        return;
      }

      toast({
        title: `Welcome to ${membership.colonyName}`,
        description: `Signed in as ${ROLE_META[membership.role].label}.`,
      });
      navigate(ROLE_META[membership.role].defaultRoute);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isSupabaseConfigured) {
      loginAsRole(signupRole, signupEmail, signupName, signupFlatNo);
      toast({ title: "Account Created (Local Mode)" });
      navigate(ROLE_META[signupRole].defaultRoute);
      return;
    }

    if (!selectedColonyId) {
      toast({
        title: "Select a Society",
        description: "Pick a society to join, or click 'Create a Society' first.",
        variant: "destructive",
      });
      return;
    }

    if (!signupName.trim()) {
      toast({ title: "Name Required", description: "Enter your full name.", variant: "destructive" });
      return;
    }

    if (signupRole === "resident" && !signupFlatNo.trim()) {
      toast({ title: "Flat Number Required", description: "Residents must enter a flat number.", variant: "destructive" });
      return;
    }

    if (signupPassword.length < 8) {
      toast({
        title: "Weak Password",
        description: "Password must be at least 8 characters.",
        variant: "destructive",
      });
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      toast({
        title: "Passwords Do Not Match",
        description: "Confirm password must match your password.",
        variant: "destructive",
      });
      return;
    }

    const resolvedFlat =
      signupFlatNo.trim().toUpperCase() ||
      (signupRole === "treasurer"
        ? "TREASURER"
        : signupRole === "committee"
        ? "COMMITTEE"
        : "MAIN GATE");

    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: signupEmail.trim(),
        password: signupPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: signupName.trim(),
            role: signupRole,
            flat_no: resolvedFlat,
            phone: signupPhone.trim(),
            resident_type: residentType,
          },
        },
      });

      if (error) {
        toast({ title: "Sign Up Failed", description: error.message, variant: "destructive" });
        return;
      }

      if (data.session) {
        await submitJoinSocietyRequest({
          colonyId: selectedColonyId,
          role: signupRole,
          flatNo: resolvedFlat,
          fullName: signupName.trim(),
          phone: signupPhone.trim(),
          residentType,
        });
        await refreshSupabaseSession();
        toast({
          title: "Request Submitted for First-Login Approval",
          description: "Your Society Committee can approve you in the Admin Panel.",
        });
        navigate("/pending-approval");
        return;
      }

      savePendingOnboardingAction({
        kind: "join-society",
        colonyId: selectedColonyId,
        role: signupRole,
        flatNo: resolvedFlat,
        fullName: signupName.trim(),
        phone: signupPhone.trim(),
        residentType,
      });

      toast({
        title: "Verify Your Email",
        description: `We sent a verification email to ${signupEmail.trim()}. Confirm it, then sign in so the committee can approve your account.`,
      });
    } catch (err) {
      toast({
        title: "Registration Error",
        description: err instanceof Error ? err.message : "Could not complete registration.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail || !isSupabaseConfigured) return;
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      });
      if (error) throw error;
      toast({
        title: "Confirmation Email Resent",
        description: `Verification link sent to ${unconfirmedEmail}.`,
      });
    } catch (err) {
      toast({
        title: "Could Not Resend Email",
        description: err instanceof Error ? err.message : "Try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      toast({
        title: "Password Reset Email Sent",
        description: `Check ${resetEmail.trim()} for your reset link.`,
      });
      setShowForgotPassword(false);
    } catch (err) {
      toast({
        title: "Reset Failed",
        description: err instanceof Error ? err.message : "Unable to send reset email.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmNewPassword) {
      toast({
        title: "Invalid Password",
        description: "Passwords must match and be at least 8 characters.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast({ title: "Password Updated", description: "You can now sign in with your new password." });
      setIsRecoveryMode(false);
      window.history.replaceState(null, "", "/login");
    } catch (err) {
      toast({
        title: "Update Failed",
        description: err instanceof Error ? err.message : "Could not update password.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isRecoveryMode) {
    return (
      <div className="min-h-screen bg-gradient-subtle flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-elegant">
          <CardHeader>
            <CardTitle>Set New Password</CardTitle>
            <CardDescription>Choose a strong password for your Colony Ledger account.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCompletePasswordReset} className="space-y-4">
              <div className="space-y-2">
                <Label>New Password</Label>
                <Input
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Confirm Password</Label>
                <Input
                  type="password"
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? "Updating..." : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-subtle flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 mb-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-primary flex items-center justify-center">
              <Building2 className="w-6 h-6 text-primary-foreground" />
            </div>
            <span className="text-2xl font-bold text-foreground">Colony Ledger</span>
          </div>
          <p className="text-muted-foreground">Transparent Society & Colony Portal</p>
        </div>

        {authMode === "supabase" && authStatus === "active" && (
          <Card className="border-primary/40 bg-primary/5 shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Already Signed In</CardTitle>
              <CardDescription>
                {currentUser.name} • {ROLE_META[currentUser.role].label} • {colonyConfig.colonyName}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                className="flex-1"
                onClick={() => navigate(ROLE_META[currentUser.role].defaultRoute)}
              >
                Continue to Workspace
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
              <Button variant="outline" onClick={() => void signOutAll()}>
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </Button>
            </CardContent>
          </Card>
        )}

        <Card className="shadow-elegant">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Welcome Back</CardTitle>
                <CardDescription>
                  Approved members sign in directly without re-approval
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => navigate("/get-started?mode=create")}
              >
                Create Society
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {showForgotPassword ? (
              <form onSubmit={handleSendPasswordReset} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reset-email">Account Email</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="you@example.com"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1" disabled={isLoading}>
                    {isLoading ? "Sending..." : "Send Reset Link"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowForgotPassword(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Tabs defaultValue="signin" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="signin">Sign In</TabsTrigger>
                  <TabsTrigger value="signup">Register / Join</TabsTrigger>
                </TabsList>

                <TabsContent value="signin">
                  {unconfirmedEmail && (
                    <Alert className="mb-4 border-primary/40 bg-primary/5">
                      <MailCheck className="h-4 w-4 text-primary" />
                      <AlertDescription className="space-y-2">
                        <p className="text-xs">
                          Please verify <strong>{unconfirmedEmail}</strong> from your inbox before signing in.
                        </p>
                        <Button size="sm" variant="outline" onClick={handleResendConfirmation} disabled={isLoading}>
                          Resend Verification Email
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <form onSubmit={handleSignIn} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="signin-email">Email</Label>
                      <Input
                        id="signin-email"
                        type="email"
                        placeholder="member@society.org"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required={isSupabaseConfigured}
                      />
                    </div>

                    {isSupabaseConfigured ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="signin-password">Password</Label>
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() => {
                              setResetEmail(loginEmail);
                              setShowForgotPassword(true);
                            }}
                          >
                            Forgot password?
                          </button>
                        </div>
                        <Input
                          id="signin-password"
                          type="password"
                          placeholder="••••••••"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                        />
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <Label>Local Role</Label>
                          <Select value={localRole} onValueChange={(v) => setLocalRole(v as UserRole)}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="resident">Resident</SelectItem>
                              <SelectItem value="committee">Society Committee</SelectItem>
                              <SelectItem value="treasurer">Society Treasurer</SelectItem>
                              <SelectItem value="guard">Security Guard</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="local-flat">Flat / Gate</Label>
                          <Input
                            id="local-flat"
                            value={localFlatNo}
                            onChange={(e) => setLocalFlatNo(e.target.value)}
                          />
                        </div>
                      </>
                    )}

                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? "Signing In..." : "Sign In"}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="signup">
                  <form onSubmit={handleSignUp} className="space-y-3">
                    {isSupabaseConfigured && (
                      <div className="space-y-2">
                        <Label>Society *</Label>
                        {colonies.length === 0 ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={() => navigate("/get-started?mode=create")}
                          >
                            No societies found — Create Your Society First
                          </Button>
                        ) : (
                          <Select value={selectedColonyId} onValueChange={setSelectedColonyId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Choose your society" />
                            </SelectTrigger>
                            <SelectContent>
                              {colonies.map((col) => (
                                <SelectItem key={col.id} value={col.id}>
                                  {col.name}
                                  {col.city ? ` — ${col.city}` : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>Role *</Label>
                      <Select value={signupRole} onValueChange={(v) => setSignupRole(v as UserRole)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SIGNUP_ROLES.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="signup-name">Full Name *</Label>
                        <Input
                          id="signup-name"
                          placeholder="Full Name"
                          value={signupName}
                          onChange={(e) => setSignupName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="signup-flat">
                          {signupRole === "resident" ? "Flat No *" : "Office / Gate"}
                        </Label>
                        <Input
                          id="signup-flat"
                          placeholder={signupRole === "resident" ? "A-101" : "Optional"}
                          value={signupFlatNo}
                          onChange={(e) => setSignupFlatNo(e.target.value)}
                          required={signupRole === "resident"}
                        />
                      </div>
                    </div>

                    {signupRole === "resident" && (
                      <div className="space-y-2">
                        <Label>Occupancy</Label>
                        <Select value={residentType} onValueChange={(v) => setResidentType(v as "owner" | "tenant")}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="owner">Flat Owner</SelectItem>
                            <SelectItem value="tenant">Tenant</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="signup-phone">Phone (Optional)</Label>
                      <Input
                        id="signup-phone"
                        placeholder="+91 98765 43210"
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="signup-email">Email *</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        placeholder="you@example.com"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="signup-pass">Password *</Label>
                        <Input
                          id="signup-pass"
                          type="password"
                          minLength={8}
                          placeholder="Min 8 chars"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="signup-confirm">Confirm *</Label>
                        <Input
                          id="signup-confirm"
                          type="password"
                          minLength={8}
                          placeholder="Repeat"
                          value={signupConfirmPassword}
                          onChange={(e) => setSignupConfirmPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? "Submitting..." : "Create Account & Request Approval"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <span>Role-based first-login approval enforced via Supabase</span>
        </div>
      </div>
    </div>
  );
};

export default Login;

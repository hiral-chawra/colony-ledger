import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useColony } from "@/context/ColonyContext";
import { normalizeRole, ROLE_META } from "@/lib/permissions";
import { supabase } from "@/lib/supabase";

const Login = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [flatNo, setFlatNo] = useState("");
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { loginAsRole, colonyConfig, updateColonyConfig } = useColony();

  const emailRedirectTo = `${window.location.origin}/login`;

  useEffect(() => {
    if (searchParams.get("verified") === "1") {
      toast({ title: "Email verified", description: "Your email is confirmed. Sign in to continue." });
    }
    if (searchParams.get("recovery") === "1") setPasswordRecovery(true);
  }, [searchParams, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (passwordRecovery) {
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPasswordRecovery(false);
        setConfirmPassword("");
        setPassword("");
        toast({ title: "Password updated", description: "You can now sign in with your new password." });
        return;
      }

      if (!isLogin) {
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        if (!flatNo.trim()) throw new Error("Flat number is required.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim(), flat_no: flatNo.trim().toUpperCase(), resident_type: "owner" },
            emailRedirectTo: `${emailRedirectTo}?verified=1`,
          },
        });
        if (error) throw error;
        if (!data.session || !data.user) {
          setAwaitingVerification(true);
          toast({ title: "Verification email sent", description: `Check ${email.trim()} and confirm your address.` });
          return;
        }
        const { error: requestError } = await supabase.rpc("submit_residency_request", {
          p_flat_no: flatNo.trim(), p_name: name.trim(), p_phone: "", p_resident_type: "owner",
        });
        if (requestError) throw requestError;
        toast({ title: "Signup submitted", description: "The Society Committee must verify and approve your residency." });
        navigate("/pending-approval");
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      const { data: membership, error: membershipError } = await supabase
        .from("colony_members")
        .select("role, status, flat_no, rejection_count, colonies(name)")
        .eq("user_id", data.user.id)
        .limit(1)
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) {
        const profileName = String(data.user.user_metadata.full_name || email.trim());
        const { error: requestError } = await supabase.rpc("submit_residency_request", {
          p_flat_no: flatNo.trim(), p_name: profileName,
          p_phone: String(data.user.user_metadata.phone ?? ""),
          p_resident_type: String(data.user.user_metadata.resident_type ?? "owner"),
        });
        if (requestError) throw requestError;
        toast({ title: "Signup submitted", description: "The Society Committee must verify and approve your residency." });
        navigate("/pending-approval");
        return;
      }
      if (membership.status === "pending" || membership.status === "suspended") {
        navigate("/pending-approval");
        return;
      }
      if (membership.flat_no.trim().toLowerCase() !== flatNo.trim().toLowerCase()) {
        await supabase.auth.signOut();
        throw new Error("The flat number does not match this approved account.");
      }
      if (membership.status !== "active") {
        navigate("/pending-approval");
        return;
      }
      const role = normalizeRole(membership.role);
      const profileName = data.user.user_metadata.full_name || email.trim();
      loginAsRole(role, email.trim(), profileName, membership.flat_no || flatNo.trim());
      const colony = Array.isArray(membership.colonies) ? membership.colonies[0] : membership.colonies;
      if (colony?.name) updateColonyConfig({ ...colonyConfig, colonyName: colony.name });
      toast({ title: "Welcome back", description: `Signed in as ${ROLE_META[role].label}.` });
      navigate(ROLE_META[role].defaultRoute);
    } catch (error) {
      toast({ title: isLogin ? "Sign in failed" : "Account setup failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${emailRedirectTo}?verified=1` },
    });
    setBusy(false);
    toast(error
      ? { title: "Could not resend email", description: error.message, variant: "destructive" }
      : { title: "Verification email resent", description: `Check ${email.trim()} for the confirmation link.` });
  };

  const sendPasswordReset = async () => {
    if (!email.trim()) {
      toast({ title: "Enter your email", description: "Add your account email first, then request a reset link." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${emailRedirectTo}?recovery=1`,
    });
    setBusy(false);
    if (error) {
      toast({ title: "Could not send reset email", description: error.message, variant: "destructive" });
      return;
    }
    setResetSent(true);
    toast({ title: "Password reset email sent", description: `Check ${email.trim()} for the reset link.` });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-premium-light/20 p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto w-16 h-16 bg-primary rounded-2xl flex items-center justify-center shadow-lg">
            <Building2 className="w-8 h-8 text-primary-foreground" />
          </div>
          <div>
            <CardTitle className="text-3xl font-bold">{colonyConfig.colonyName}</CardTitle>
            <CardDescription className="text-base mt-2">
              {passwordRecovery ? "Choose a new password" : resetSent ? "Check your email" : awaitingVerification ? "Verify your email" : isLogin ? "Sign in to Colony Ledger" : "Create your colony account"}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {awaitingVerification ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-muted-foreground">We sent a confirmation link to <strong>{email}</strong>. Open it to verify your email, then come back here to sign in.</p>
              <Button type="button" variant="outline" className="w-full" onClick={resendVerification} disabled={busy}>Resend confirmation email</Button>
              <button type="button" className="text-primary hover:underline text-sm" onClick={() => { setAwaitingVerification(false); setIsLogin(true); }}>Back to sign in</button>
            </div>
          ) : resetSent ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-muted-foreground">If an account exists for <strong>{email}</strong>, Supabase has sent a password reset link.</p>
              <button type="button" className="text-primary hover:underline text-sm" onClick={() => setResetSent(false)}>Back to sign in</button>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && !passwordRecovery && <div className="space-y-2">
                  <Label htmlFor="name" className="text-base">Full Name</Label>
                  <Input id="name" autoComplete="name" placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} required className="h-11 text-base" />
                </div>}
                {!isLogin && !passwordRecovery && <div className="space-y-2">
                  <Label htmlFor="signupFlatNo" className="text-base">Flat No</Label>
                  <Input id="signupFlatNo" placeholder="e.g., A-101" value={flatNo} onChange={(e) => setFlatNo(e.target.value)} required className="h-11 text-base" />
                </div>}
                {!passwordRecovery && <div className="space-y-2">
                  <Label htmlFor="email" className="text-base">Email</Label>
                  <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11 text-base" />
                </div>}
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-base">{passwordRecovery ? "New password" : "Password"}</Label>
                  <Input id="password" type="password" autoComplete={passwordRecovery ? "new-password" : isLogin ? "current-password" : "new-password"} placeholder="At least 8 characters" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required className="h-11 text-base" />
                </div>
                {(!isLogin || passwordRecovery) && <div className="space-y-2">
                  <Label htmlFor="confirmPassword" className="text-base">Confirm password</Label>
                  <Input id="confirmPassword" type="password" autoComplete="new-password" placeholder="Re-enter password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className="h-11 text-base" />
                </div>}
                {isLogin && !passwordRecovery && <div className="space-y-2">
                  <Label htmlFor="flatNo" className="text-base">Flat No</Label>
                  <Input id="flatNo" placeholder="e.g., A-101" value={flatNo} onChange={(e) => setFlatNo(e.target.value)} required className="h-11 text-base" />
                </div>}
                <Button type="submit" className="w-full h-11 text-base font-semibold" disabled={busy}>
                  {busy ? "Please wait…" : passwordRecovery ? "Update password" : isLogin ? "Sign In" : "Create Account"}
                </Button>
              </form>

              {isLogin && !passwordRecovery && <div className="text-center">
                <button type="button" disabled={busy} onClick={sendPasswordReset} className="text-primary hover:underline text-sm">Forgot password?</button>
              </div>}
              <div className="text-center">
                <button type="button" onClick={() => { if (passwordRecovery) { setPasswordRecovery(false); setIsLogin(true); } else { setIsLogin(!isLogin); } setConfirmPassword(""); }} className="text-primary hover:underline text-sm font-medium">
                  {passwordRecovery ? "Back to sign in" : isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
                </button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;

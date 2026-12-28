import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Building2,
  CheckCircle2,
  Home,
  KeyRound,
  LogIn,
  RefreshCw,
  Shield,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useColony } from "@/context/ColonyContext";
import { ROLE_META, UserRole } from "@/lib/permissions";
import {
  createSocietyInSupabase,
  fetchPublicColonies,
  PublicColony,
  savePendingOnboardingAction,
  SOCIETY_DRAFT_KEY,
  submitJoinSocietyRequest,
} from "@/lib/societyAuth";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

const JOIN_ROLES: { value: UserRole; label: string; hint: string }[] = [
  {
    value: "resident",
    label: "Resident (Flat Owner / Tenant)",
    hint: "View flat dues, pay maintenance, raise complaints, vote in polls",
  },
  {
    value: "treasurer",
    label: "Society Treasurer",
    hint: "Manage monthly billing, maker-checker expenses, reconciliation & reports",
  },
  {
    value: "committee",
    label: "Society Committee Member",
    hint: "Approve residents/treasurer, post announcements, manage directory & complaints",
  },
  {
    value: "guard",
    label: "Security Guard",
    hint: "Log visitor entries & check-outs at the main gate (no finance access)",
  },
];

const GetStarted = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const {
    authMode,
    authStatus,
    currentUser,
    colonyConfig,
    supabaseUserId,
    activeColonyId,
    refreshSupabaseSession,
    signOutAll,
    loginAsRole,
    updateColonyConfig,
  } = useColony();

  const initialMode = searchParams.get("mode") === "join" ? "join" : "create";
  const [mode, setMode] = useState<"create" | "join">(initialMode);

  // Create Society fields
  const [societyName, setSocietyName] = useState("");
  const [city, setCity] = useState("");
  const [foundingName, setFoundingName] = useState("");
  const [foundingFlat, setFoundingFlat] = useState("OFFICE");
  const [foundingPhone, setFoundingPhone] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createConfirmPassword, setCreateConfirmPassword] = useState("");

  // Join Society fields
  const [colonies, setColonies] = useState<PublicColony[]>([]);
  const [loadingColonies, setLoadingColonies] = useState(false);
  const [coloniesError, setColoniesError] = useState<string | null>(null);
  const [selectedColonyId, setSelectedColonyId] = useState("");
  const [joinRole, setJoinRole] = useState<UserRole>("resident");
  const [residentType, setResidentType] = useState<"owner" | "tenant">("owner");
  const [joinFlatNo, setJoinFlatNo] = useState("");
  const [joinName, setJoinName] = useState("");
  const [joinPhone, setJoinPhone] = useState("");
  const [joinEmail, setJoinEmail] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [joinConfirmPassword, setJoinConfirmPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const verificationAlertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!verificationNote) return;
    const alert = verificationAlertRef.current;
    alert?.focus({ preventScroll: true });
    alert?.scrollIntoView({ block: "center" });
  }, [verificationNote]);

  const loadColonies = async () => {
    setLoadingColonies(true);
    setColoniesError(null);
    const { colonies: list, error } = await fetchPublicColonies();
    setColonies(list);
    if (error) setColoniesError(error);
    if (list.length > 0 && !selectedColonyId) {
      setSelectedColonyId(list[0].id);
    }
    setLoadingColonies(false);
  };

  useEffect(() => {
    if (isSupabaseConfigured) {
      void loadColonies();
    }
    // Load draft city/name if present
    try {
      const rawDraft = localStorage.getItem(SOCIETY_DRAFT_KEY);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as Partial<{ name: string; city: string; committeeContact: string }>;
        if (draft.name && !societyName) setSocietyName(draft.name);
        if (draft.city && !city) setCity(draft.city);
        if (draft.committeeContact && !foundingName) setFoundingName(draft.committeeContact);
      }
    } catch {
      // Ignore draft parse error
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchMode = (nextMode: "create" | "join") => {
    setMode(nextMode);
    setVerificationNote(null);
    setSearchParams({ mode: nextMode });
  };

  const handleCreateSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationNote(null);

    if (!societyName.trim() || !city.trim() || !foundingName.trim()) {
      toast({
        title: "Missing Society Details",
        description: "Enter the society name, city, and founding committee contact name.",
        variant: "destructive",
      });
      return;
    }

    if (!isSupabaseConfigured) {
      updateColonyConfig({ ...colonyConfig, colonyName: societyName.trim(), city: city.trim() });
      loginAsRole("committee", createEmail.trim() || "committee@society.local", foundingName.trim(), foundingFlat.trim() || "OFFICE");
      toast({
        title: "Society Initialized (Local Mode)",
        description: "Configure VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY for cross-device sync.",
      });
      navigate("/secretary");
      return;
    }

    setSubmitting(true);
    try {
      // Case A: User is already signed in to Supabase Auth with no colony yet
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (currentSession?.user && !activeColonyId) {
        const created = await createSocietyInSupabase({
          name: societyName.trim(),
          city: city.trim(),
          committeeContact: foundingName.trim(),
          flatNo: foundingFlat.trim() || "OFFICE",
          phone: foundingPhone.trim(),
        });
        await refreshSupabaseSession();
        localStorage.removeItem(SOCIETY_DRAFT_KEY);
        toast({
          title: "Society Created in Supabase",
          description: `${created.name} is live. Share it so residents and treasurer can join.`,
        });
        navigate("/secretary");
        return;
      }

      if (!createEmail.trim() || createPassword.length < 8) {
        toast({
          title: "Valid Email & Password Required",
          description: "Enter a committee email and a password of at least 8 characters.",
          variant: "destructive",
        });
        return;
      }

      if (createPassword !== createConfirmPassword) {
        toast({
          title: "Passwords Do Not Match",
          description: "Make sure both password fields match.",
          variant: "destructive",
        });
        return;
      }

      const cleanFlat = foundingFlat.trim().toUpperCase() || "OFFICE";
      localStorage.setItem(
        SOCIETY_DRAFT_KEY,
        JSON.stringify({
          name: societyName.trim(),
          city: city.trim(),
          committeeContact: foundingName.trim(),
        }),
      );

      const { data, error } = await supabase.auth.signUp({
        email: createEmail.trim(),
        password: createPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: foundingName.trim(),
            role: "committee",
            flat_no: cleanFlat,
            phone: foundingPhone.trim(),
            society_onboarding: {
              kind: "create-society",
              name: societyName.trim(),
              city: city.trim(),
              committeeContact: foundingName.trim(),
              flatNo: cleanFlat,
              phone: foundingPhone.trim(),
            },
          },
        },
      });

      const accountAlreadyExists =
        error?.message.toLowerCase().includes("already registered") || data.user?.identities?.length === 0;
      if (accountAlreadyExists) {
        savePendingOnboardingAction({
          kind: "create-society",
          name: societyName.trim(),
          city: city.trim(),
          committeeContact: foundingName.trim(),
          flatNo: cleanFlat,
          phone: foundingPhone.trim(),
        });
        setVerificationNote(
          "This email is already registered with Colony Ledger. No new verification email was sent. Sign in to see your existing society or continue setup. If your email is unconfirmed, use Resend Verification Email.",
        );
        return;
      }
      if (error) throw error;

      if (data.session) {
        const created = await createSocietyInSupabase({
          name: societyName.trim(),
          city: city.trim(),
          committeeContact: foundingName.trim(),
          flatNo: cleanFlat,
          phone: foundingPhone.trim(),
        });
        await refreshSupabaseSession();
        localStorage.removeItem(SOCIETY_DRAFT_KEY);
        toast({
          title: "Society Created & Committee Active",
          description: `${created.name} is registered. Residents, treasurer, and guards can now select it to request approval.`,
        });
        navigate("/secretary");
        return;
      }

      // Email verification required: queue society creation for first verified login
      savePendingOnboardingAction({
        kind: "create-society",
        name: societyName.trim(),
        city: city.trim(),
        committeeContact: foundingName.trim(),
        flatNo: cleanFlat,
        phone: foundingPhone.trim(),
      });
      setVerificationNote(
        `Verification link sent to ${createEmail.trim()}. Verify your email and sign in — "${societyName.trim()}" will be created automatically and you will land directly in the Committee Admin Panel.`,
      );
      toast({
        title: "Verify Committee Email",
        description: "Confirm your email address, then sign in to finish activating the society.",
      });
    } catch (err) {
      toast({
        title: "Could Not Create Society",
        description: err instanceof Error ? err.message : "Unexpected error creating society.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerificationNote(null);

    if (!selectedColonyId) {
      toast({
        title: "Select a Society",
        description: "Choose your housing society from the list first.",
        variant: "destructive",
      });
      return;
    }

    if (!joinName.trim()) {
      toast({
        title: "Full Name Required",
        description: "Enter your full name for committee verification.",
        variant: "destructive",
      });
      return;
    }

    if (joinRole === "resident" && !joinFlatNo.trim()) {
      toast({
        title: "Flat Number Required",
        description: "Residents must enter their flat number (e.g. A-101).",
        variant: "destructive",
      });
      return;
    }

    const resolvedFlat =
      joinFlatNo.trim().toUpperCase() ||
      (joinRole === "treasurer"
        ? "TREASURER"
        : joinRole === "committee"
        ? "COMMITTEE"
        : "MAIN GATE");

    if (!isSupabaseConfigured) {
      loginAsRole(joinRole, joinEmail.trim() || `${joinRole}@society.local`, joinName.trim(), resolvedFlat);
      navigate(ROLE_META[joinRole].defaultRoute);
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (currentSession?.user && !activeColonyId) {
        await submitJoinSocietyRequest({
          colonyId: selectedColonyId,
          role: joinRole,
          flatNo: resolvedFlat,
          fullName: joinName.trim(),
          phone: joinPhone.trim(),
          residentType,
        });
        await refreshSupabaseSession();
        toast({
          title: "First-Login Approval Requested",
          description: "Your Society Committee can now approve your account.",
        });
        navigate("/pending-approval");
        return;
      }

      if (!joinEmail.trim() || joinPassword.length < 8) {
        toast({
          title: "Valid Email & Password Required",
          description: "Enter an email and create a password of at least 8 characters.",
          variant: "destructive",
        });
        return;
      }

      if (joinPassword !== joinConfirmPassword) {
        toast({
          title: "Passwords Do Not Match",
          description: "Make sure both password fields match.",
          variant: "destructive",
        });
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: joinEmail.trim(),
        password: joinPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: joinName.trim(),
            role: joinRole,
            flat_no: resolvedFlat,
            phone: joinPhone.trim(),
            resident_type: residentType,
          },
        },
      });

      if (error) {
        if (error.message.toLowerCase().includes("already registered")) {
          savePendingOnboardingAction({
            kind: "join-society",
            colonyId: selectedColonyId,
            role: joinRole,
            flatNo: resolvedFlat,
            fullName: joinName.trim(),
            phone: joinPhone.trim(),
            residentType,
          });
          setVerificationNote(
            "This email already exists. Sign in on the Login page and your join request will be submitted automatically.",
          );
          return;
        }
        throw error;
      }

      if (data.session) {
        await submitJoinSocietyRequest({
          colonyId: selectedColonyId,
          role: joinRole,
          flatNo: resolvedFlat,
          fullName: joinName.trim(),
          phone: joinPhone.trim(),
          residentType,
        });
        await refreshSupabaseSession();
        toast({
          title: "Registration Submitted for Committee Approval",
          description: `Requested role: ${ROLE_META[joinRole].label}. Once approved, future logins skip approval.`,
        });
        navigate("/pending-approval");
        return;
      }

      savePendingOnboardingAction({
        kind: "join-society",
        colonyId: selectedColonyId,
        role: joinRole,
        flatNo: resolvedFlat,
        fullName: joinName.trim(),
        phone: joinPhone.trim(),
        residentType,
      });
      setVerificationNote(
        `Verification link sent to ${joinEmail.trim()}. Verify your email and sign in — your approval request will be sent to the Society Committee automatically.`,
      );
      toast({
        title: "Verify Your Email",
        description: "Confirm your email address, then sign in so the committee can approve your first login.",
      });
    } catch (err) {
      toast({
        title: "Registration Failed",
        description: err instanceof Error ? err.message : "Could not submit join request.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-subtle py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-primary flex items-center justify-center shadow-elegant">
              <Building2 className="w-6 h-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Get Started with Colony Ledger</h1>
              <p className="text-sm text-muted-foreground">
                Create a new society in Supabase or register as Resident, Treasurer, Committee Member, or Guard
              </p>
            </div>
          </div>

          <Button variant="outline" onClick={() => navigate("/login")}>
            <LogIn className="w-4 h-4 mr-2" />
            Already Have an Account? Sign In
          </Button>
        </div>

        {authMode === "supabase" && authStatus === "active" && activeColonyId && (
          <Alert className="border-primary/40 bg-primary/5">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <AlertTitle>Signed In to {colonyConfig.colonyName}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3 mt-1">
              <span>
                You are currently active as <strong>{currentUser.name}</strong> ({ROLE_META[currentUser.role].label}).
              </span>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => navigate(ROLE_META[currentUser.role].defaultRoute)}>
                  Open My Workspace
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void signOutAll()}
                >
                  Sign Out to Create / Join Another
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => switchMode("create")}
            className={`text-left rounded-xl border p-4 transition-all ${
              mode === "create"
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-border bg-card hover:border-primary/50"
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold text-foreground flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                Create a Society
              </span>
              <Badge variant={mode === "create" ? "default" : "outline"}>Founding Committee</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Register your housing society in Supabase and activate the founding Committee Admin immediately (no approval wait).
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchMode("join")}
            className={`text-left rounded-xl border p-4 transition-all ${
              mode === "join"
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-border bg-card hover:border-primary/50"
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold text-foreground flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-primary" />
                Join a Society
              </span>
              <Badge variant={mode === "join" ? "default" : "outline"}>First-Login Approval</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Pick an existing society, choose your role (Resident, Treasurer, Committee, Guard), create your password, and request first-time approval.
            </p>
          </button>
        </div>

        {verificationNote && (
          <Alert ref={verificationAlertRef} tabIndex={-1} className="border-primary/40 bg-primary/5">
            <KeyRound className="h-4 w-4 text-primary" />
            <AlertTitle>Next Step Required</AlertTitle>
            <AlertDescription className="space-y-3 mt-1">
              <p>{verificationNote}</p>
              <Button size="sm" onClick={() => navigate("/login")}>
                Go to Sign In
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {mode === "create" ? (
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>Create a New Society</CardTitle>
              <CardDescription>
                Creates your society in Supabase and registers you as the founding Committee Admin. Once created, you can immediately approve residents, treasurer, and security guards.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateSociety} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="soc-name">Society Name *</Label>
                    <Input
                      id="soc-name"
                      placeholder="e.g., Rosewood Enclave CHS"
                      value={societyName}
                      onChange={(e) => setSocietyName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="soc-city">City / Location *</Label>
                    <Input
                      id="soc-city"
                      placeholder="e.g., Pune"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="founding-name">Founding Secretary / Committee Name *</Label>
                    <Input
                      id="founding-name"
                      placeholder="e.g., Meera Kulkarni"
                      value={foundingName}
                      onChange={(e) => setFoundingName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="founding-flat">Office / Flat No</Label>
                    <Input
                      id="founding-flat"
                      placeholder="OFFICE or A-101"
                      value={foundingFlat}
                      onChange={(e) => setFoundingFlat(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="founding-phone">Phone Number</Label>
                    <Input
                      id="founding-phone"
                      placeholder="+91 98765 43210"
                      value={foundingPhone}
                      onChange={(e) => setFoundingPhone(e.target.value)}
                    />
                  </div>
                </div>

                {!(supabaseUserId && !activeColonyId) && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="create-email">Committee Login Email *</Label>
                      <Input
                        id="create-email"
                        type="email"
                        placeholder="committee@your-society.org"
                        value={createEmail}
                        onChange={(e) => setCreateEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="create-password">Create Password * (min 8 chars)</Label>
                        <Input
                          id="create-password"
                          type="password"
                          placeholder="••••••••"
                          value={createPassword}
                          onChange={(e) => setCreatePassword(e.target.value)}
                          minLength={8}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="create-confirm">Confirm Password *</Label>
                        <Input
                          id="create-confirm"
                          type="password"
                          placeholder="••••••••"
                          value={createConfirmPassword}
                          onChange={(e) => setCreateConfirmPassword(e.target.value)}
                          minLength={8}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Creating Society..." : "Create Society & Activate Committee Login"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-card">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle>Join an Existing Society</CardTitle>
                  <CardDescription>
                    Create your password and submit your first-login approval request. Once the Society Committee approves you, all future logins open your dashboard directly.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadColonies()}
                  disabled={loadingColonies}
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loadingColonies ? "animate-spin" : ""}`} />
                  Refresh List
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinSociety} className="space-y-4">
                <div className="space-y-2">
                  <Label>Select Your Housing Society *</Label>
                  {colonies.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground space-y-2">
                      <p>
                        {loadingColonies
                          ? "Loading societies from Supabase..."
                          : coloniesError
                          ? `Could not load societies: ${coloniesError}`
                          : "No societies have been created in Supabase yet."}
                      </p>
                      {!loadingColonies && (
                        <Button type="button" size="sm" variant="outline" onClick={() => switchMode("create")}>
                          Create the First Society
                        </Button>
                      )}
                    </div>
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

                <div className="space-y-2">
                  <Label>Select Your Role *</Label>
                  <Select value={joinRole} onValueChange={(v) => setJoinRole(v as UserRole)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {JOIN_ROLES.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {JOIN_ROLES.find((r) => r.value === joinRole)?.hint}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="join-name">Full Name *</Label>
                    <Input
                      id="join-name"
                      placeholder="e.g., Arjun Sharma"
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="join-phone">Phone Number</Label>
                    <Input
                      id="join-phone"
                      placeholder="+91 98765 43210"
                      value={joinPhone}
                      onChange={(e) => setJoinPhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="join-flat">
                      {joinRole === "resident" ? "Flat Number *" : "Flat / Office / Gate Label"}
                    </Label>
                    <Input
                      id="join-flat"
                      placeholder={
                        joinRole === "resident"
                          ? "A-101"
                          : joinRole === "treasurer"
                          ? "TREASURER (optional)"
                          : joinRole === "committee"
                          ? "COMMITTEE (optional)"
                          : "MAIN GATE (optional)"
                      }
                      value={joinFlatNo}
                      onChange={(e) => setJoinFlatNo(e.target.value)}
                      required={joinRole === "resident"}
                    />
                  </div>
                  {joinRole === "resident" && (
                    <div className="space-y-2">
                      <Label>Occupancy Type</Label>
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
                </div>

                {!(supabaseUserId && !activeColonyId) && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="join-email">Email Address *</Label>
                      <Input
                        id="join-email"
                        type="email"
                        placeholder="you@example.com"
                        value={joinEmail}
                        onChange={(e) => setJoinEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="join-password">Create Password * (min 8 chars)</Label>
                        <Input
                          id="join-password"
                          type="password"
                          placeholder="••••••••"
                          value={joinPassword}
                          onChange={(e) => setJoinPassword(e.target.value)}
                          minLength={8}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="join-confirm">Confirm Password *</Label>
                        <Input
                          id="join-confirm"
                          type="password"
                          placeholder="••••••••"
                          value={joinConfirmPassword}
                          onChange={(e) => setJoinConfirmPassword(e.target.value)}
                          minLength={8}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                <Button type="submit" className="w-full" disabled={submitting || colonies.length === 0}>
                  {submitting ? "Submitting Request..." : "Create Password & Request First-Login Approval"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-muted-foreground">
          <div className="rounded-lg border bg-card p-3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary shrink-0" />
            <span>Committee: Approves & administers</span>
          </div>
          <div className="rounded-lg border bg-card p-3 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-primary shrink-0" />
            <span>Treasurer: Billing & reconciliation</span>
          </div>
          <div className="rounded-lg border bg-card p-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-primary shrink-0" />
            <span>Guard: Gate visitor logs only</span>
          </div>
          <div className="rounded-lg border bg-card p-3 flex items-center gap-2">
            <Home className="w-4 h-4 text-primary shrink-0" />
            <span>Resident: Flat invoices & polls</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GetStarted;

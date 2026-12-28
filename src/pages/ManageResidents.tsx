import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, UserPlus, Download, Send, CheckCircle2, XCircle, RefreshCw, Shield } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { BulkCsvImportCard } from "@/components/BulkCsvImportCard";
import { GuardRestricted } from "@/components/GuardRestricted";
import { SecretaryApprovalQueue } from "@/components/SecretaryApprovalQueue";
import { Resident, useColony } from "@/context/ColonyContext";
import { downloadCsv } from "@/lib/downloads";
import { ROLE_META } from "@/lib/permissions";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";

const ManageResidents = () => {
  const { toast } = useToast();
  const {
    authMode,
    currentUser,
    can,
    residents,
    supabaseMembers,
    directoryLoading,
    supabaseUserId,
    pendingRegistrations,
    addResident,
    updateResident,
    approveRegistration,
    rejectRegistration,
    logBulkMessage,
    refreshSupabaseDirectory,
  } = useColony();

  const [showResidentDialog, setShowResidentDialog] = useState(false);
  const [editingResident, setEditingResident] = useState<Resident | null>(null);
  const [showBulkDialog, setShowBulkDialog] = useState(false);
  const [search, setSearch] = useState("");

  const [name, setName] = useState("");
  const [flatNo, setFlatNo] = useState("");
  const [areaSqFt, setAreaSqFt] = useState("1200");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [residentType, setResidentType] = useState<"owner" | "tenant">("owner");
  const [status, setStatus] = useState<"paid" | "pending" | "overdue">("pending");

  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkBody, setBulkBody] = useState("");

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="resident records" />;
  }

  const openAddDialog = () => {
    setEditingResident(null);
    setName("");
    setFlatNo("");
    setAreaSqFt("1200");
    setPhone("");
    setEmail("");
    setResidentType("owner");
    setStatus("pending");
    setShowResidentDialog(true);
  };

  const openEditDialog = (resident: Resident) => {
    setEditingResident(resident);
    setName(resident.name);
    setFlatNo(resident.flatNo);
    setAreaSqFt(String(resident.areaSqFt));
    setPhone(resident.phone);
    setEmail(resident.email);
    setResidentType(resident.residentType);
    setStatus(resident.status);
    setShowResidentDialog(true);
  };

  const handleSaveResident = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedFlat = flatNo.trim().toUpperCase();
    if (!normalizedFlat || !name.trim()) return;

    const duplicate = residents.find(
      (r) => r.flatNo.trim().toUpperCase() === normalizedFlat && r.id !== editingResident?.id,
    );
    if (duplicate) {
      toast({
        title: "Duplicate Flat Number",
        description: `Flat ${normalizedFlat} is already assigned to ${duplicate.name}. Edit that record instead.`,
        variant: "destructive",
      });
      return;
    }

    const block = normalizedFlat.split("-")[0] || "A";
    if (editingResident) {
      updateResident({
        ...editingResident,
        name: name.trim(),
        flatNo: normalizedFlat,
        block,
        areaSqFt: Number(areaSqFt) || 1200,
        phone: phone.trim(),
        email: email.trim(),
        residentType,
        status,
      });
      toast({ title: "Resident Updated", description: `Saved changes for ${normalizedFlat}.` });
    } else {
      addResident({
        name: name.trim(),
        flatNo: normalizedFlat,
        block,
        areaSqFt: Number(areaSqFt) || 1200,
        phone: phone.trim(),
        email: email.trim(),
        residentType,
        status,
        isPremium: false,
      });
      toast({ title: "Resident Added", description: `${name} (${normalizedFlat}) added to directory.` });
    }
    setShowResidentDialog(false);
  };

  const handleToggleMemberStatus = async (memberId: number, currentStatus: string, memberName: string) => {
    const nextStatus = currentStatus === "active" ? "suspended" : "active";
    const { error } = await supabase.rpc("update_colony_member_status", {
      p_member_id: memberId,
      p_status: nextStatus,
    });
    if (error) {
      toast({ title: "Update Failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: nextStatus === "suspended" ? "Member Suspended" : "Member Reactivated",
      description: `${memberName} is now ${nextStatus}.`,
    });
    await refreshSupabaseDirectory();
  };

  const handleDownloadCsv = () => {
    downloadCsv(
      "colony-residents.csv",
      ["FlatNo", "Name", "Phone", "Email", "Type", "Status", "AreaSqFt"],
      residents.map((r) => [r.flatNo, r.name, r.phone, r.email, r.residentType, r.status, r.areaSqFt]),
    );
    toast({ title: "Resident List Downloaded", description: "Exported colony-residents.csv" });
  };

  const handleBulkSend = (e: React.FormEvent) => {
    e.preventDefault();
    logBulkMessage(bulkSubject.trim(), residents.length);
    toast({
      title: "Bulk Message Sent",
      description: `Dispatched "${bulkSubject}" to ${residents.length} residents.`,
    });
    setBulkSubject("");
    setBulkBody("");
    setShowBulkDialog(false);
  };

  const getStatusColor = (st: string) => {
    switch (st) {
      case "paid":
        return "bg-success/10 text-success border-success/20";
      case "pending":
        return "bg-yellow-500/10 text-yellow-700 border-yellow-500/20";
      case "overdue":
        return "bg-destructive/10 text-destructive border-destructive/20";
      default:
        return "bg-muted";
    }
  };

  const filteredResidents = residents.filter((r) => {
    const q = search.toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.flatNo.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Manage Residents"
        subtitle="View, verify, and update resident directory"
        rightSlot={
          can("manage_residents") && (
            <Button onClick={openAddDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Add Resident
            </Button>
          )
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {authMode === "supabase" && can("approve_onboarding") && <SecretaryApprovalQueue />}

        {authMode === "supabase" && can("manage_residents") && (
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Shield className="w-5 h-5 text-primary" />
                  Registered Society Accounts ({supabaseMembers.length})
                </CardTitle>
                <CardDescription>
                  All Supabase user logins linked to this society across Committee, Treasurer, Guard, and Resident roles
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => void refreshSupabaseDirectory()} disabled={directoryLoading}>
                <RefreshCw className={`w-4 h-4 mr-1 ${directoryLoading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </CardHeader>
            <CardContent>
              {supabaseMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No Supabase accounts synced yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Flat / Label</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Access Control</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {supabaseMembers.map((m) => (
                      <TableRow key={m.member_id}>
                        <TableCell className="font-medium">{m.full_name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{ROLE_META[m.role].shortLabel}</Badge>
                        </TableCell>
                        <TableCell>{m.flat_no || "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{m.email || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              m.status === "active"
                                ? "default"
                                : m.status === "suspended"
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize"
                          >
                            {m.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {can("approve_onboarding") && m.user_id !== supabaseUserId && m.status !== "pending" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleToggleMemberStatus(m.member_id, m.status, m.full_name)}
                            >
                              {m.status === "active" ? "Suspend" : "Reactivate"}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {pendingRegistrations.length > 0 && can("approve_onboarding") && (
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="text-lg">Pending Onboarding Approvals ({pendingRegistrations.length})</CardTitle>
              <CardDescription>Verify new resident requests before granting access</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingRegistrations.map((req) => (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-card border border-border">
                  <div>
                    <p className="font-semibold">
                      {req.name} <span className="text-muted-foreground font-normal">({req.flatNo} • {req.residentType})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{req.phone} • {req.documentNote}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        approveRegistration(req.id);
                        toast({ title: "Resident Approved", description: `${req.name} added to directory.` });
                      }}
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        rejectRegistration(req.id);
                        toast({ title: "Request Rejected", description: `Declined ${req.name}.` });
                      }}
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
            <CardTitle>Resident List ({filteredResidents.length})</CardTitle>
            <Input
              placeholder="Search flat, name, phone..."
              className="w-60"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </CardHeader>
          <CardContent>
            {filteredResidents.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No residents added yet. Click &ldquo;Add Resident&rdquo; or &ldquo;Import from CSV&rdquo; to populate your directory.
              </p>
            ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Flat No</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Payment Status</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredResidents.map((resident) => (
                  <TableRow key={resident.id} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{resident.flatNo}</TableCell>
                    <TableCell>{resident.name}</TableCell>
                    <TableCell className="capitalize text-muted-foreground">{resident.residentType}</TableCell>
                    <TableCell className="text-muted-foreground">{resident.phone}</TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(resident.status)}>
                        {resident.status.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{resident.areaSqFt} sq.ft</TableCell>
                    <TableCell className="text-right">
                      {can("manage_residents") && (
                        <Button variant="ghost" size="sm" onClick={() => openEditDialog(resident)}>
                          Edit
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            )}
          </CardContent>
        </Card>

        {can("manage_residents") && <BulkCsvImportCard mode="residents" />}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-primary" />
              <CardTitle>Quick Actions</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={handleDownloadCsv}>
              <Download className="w-4 h-4 mr-2" />
              Download List (CSV)
            </Button>
            {can("manage_residents") && (
              <Button variant="outline" onClick={() => setShowBulkDialog(true)}>
                <Send className="w-4 h-4 mr-2" />
                Send Bulk Message
              </Button>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={showResidentDialog} onOpenChange={setShowResidentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingResident ? "Edit Resident" : "Add Resident"}</DialogTitle>
            <DialogDescription>Flat occupancy and contact details</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveResident} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Flat Number</Label>
                <Input value={flatNo} onChange={(e) => setFlatNo(e.target.value)} required placeholder="D-101" />
              </div>
              <div className="space-y-1.5">
                <Label>Area (sq.ft)</Label>
                <Input type="number" value={areaSqFt} onChange={(e) => setAreaSqFt(e.target.value)} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Resident name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="+91 98..." />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="name@example.com" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Occupancy</Label>
                <Select value={residentType} onValueChange={(v) => setResidentType(v as "owner" | "tenant")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="owner">Owner</SelectItem>
                    <SelectItem value="tenant">Tenant</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Payment Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as "paid" | "pending" | "overdue")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowResidentDialog(false)}>Cancel</Button>
              <Button type="submit">{editingResident ? "Save Changes" : "Add Resident"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={showBulkDialog} onOpenChange={setShowBulkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Bulk Notice</DialogTitle>
            <DialogDescription>Send an announcement/SMS notice to all {residents.length} residents</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkSend} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Subject</Label>
              <Input value={bulkSubject} onChange={(e) => setBulkSubject(e.target.value)} required placeholder="e.g., Maintenance Due Reminder" />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea value={bulkBody} onChange={(e) => setBulkBody(e.target.value)} required placeholder="Write message to residents..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowBulkDialog(false)}>Cancel</Button>
              <Button type="submit">Send to All</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ManageResidents;

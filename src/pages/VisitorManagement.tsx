import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Crown, UserCheck, Clock, CheckCircle2, AlertCircle, Plus, LogOut as LogOutIcon, Camera, Eye } from "lucide-react";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { FileUploadField } from "@/components/FileUploadField";
import { FilePreviewDialog, PreviewableFile } from "@/components/FilePreviewDialog";
import { useColony, VisitorEntry } from "@/context/ColonyContext";
import { uploadColonyFile } from "@/lib/storage";
import { useToast } from "@/hooks/use-toast";

const VisitorManagement = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [detailVisitor, setDetailVisitor] = useState<VisitorEntry | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "checked-in" | "checked-out">("all");
  const [search, setSearch] = useState("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [flat, setFlat] = useState("");
  const [purpose, setPurpose] = useState("Guest");
  const [vehicleNo, setVehicleNo] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null);

  const { toast } = useToast();
  const { currentUser, isPremium, can, visitors, addVisitor, checkoutVisitor } = useColony();

  const isGuardMode = currentUser.role === "guard";
  const interactiveEnabled = isPremium || isGuardMode || can("manage_visitors");

  const insideCount = visitors.filter((v) => v.status === "checked-in").length;
  const filteredVisitors = visitors.filter((v) => {
    const matchesStatus = statusFilter === "all" || v.status === statusFilter;
    const q = search.toLowerCase();
    const matchesSearch = !q || v.name.toLowerCase().includes(q) || v.flat.toLowerCase().includes(q) || v.purpose.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const handleAddVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadingMedia(true);
    try {
      const mediaAttachment = mediaFile
        ? await uploadColonyFile(mediaFile, "visitor-media", flat.trim().toUpperCase() || "gate")
        : undefined;

      addVisitor({
        name: name.trim(),
        phone: phone.trim(),
        flat: flat.trim().toUpperCase(),
        purpose,
        vehicleNo: vehicleNo.trim() || undefined,
        mediaAttachment,
      });
      toast({
        title: "Visitor Checked In",
        description: mediaAttachment
          ? `${name} logged for Flat ${flat.toUpperCase()} with gate media.`
          : `${name} logged for Flat ${flat.toUpperCase()}.`,
      });
      setName("");
      setPhone("");
      setFlat("");
      setVehicleNo("");
      setMediaFile(null);
      setShowAddDialog(false);
    } catch (err) {
      toast({
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Could not save visitor media.",
        variant: "destructive",
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title={isGuardMode ? "Gate Visitor Desk" : "Visitor Management"}
        subtitle={isGuardMode ? "Security Gate Check-In & Check-Out Log" : "Track colony visitors, deliveries, and gate entries"}
        showBack={!isGuardMode}
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          interactiveEnabled ? (
            <Button onClick={() => setShowAddDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Check In Visitor
            </Button>
          ) : undefined
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isPremium && !isGuardMode && (
          <Alert className="mb-6 border-premium bg-premium/5">
            <Crown className="h-4 w-4 text-premium" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-foreground">
                <strong>Premium Feature:</strong> Upgrade to Premium (₹500/month) for full society-wide visitor notifications & logs.
              </span>
              <Button size="sm" className="bg-premium hover:bg-premium/90 text-premium-foreground" onClick={() => setShowPremiumModal(true)}>
                Upgrade Now
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Visitors Today</CardTitle>
              <UserCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{visitors.length}</div>
              <p className="text-xs text-muted-foreground">Logged at main gate</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Currently Inside</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{insideCount}</div>
              <p className="text-xs text-muted-foreground">Active visitors on premises</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Checked Out</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-success">{visitors.length - insideCount}</div>
              <p className="text-xs text-muted-foreground">Completed visits today</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
            <CardTitle>Visitor Log</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search name or flat..."
                className="w-48"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "checked-in" | "checked-out")}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="checked-in">Inside</SelectItem>
                  <SelectItem value="checked-out">Left</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {filteredVisitors.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No visitor entries logged yet.</p>
            ) : (
            <div className="space-y-3">
              {filteredVisitors.map((visitor) => (
                <div
                  key={visitor.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 border border-border rounded-lg"
                >
                  <div className="flex-1 min-w-[180px]">
                    <h4 className="font-semibold">{visitor.name}</h4>
                    <p className="text-sm text-muted-foreground">
                      Flat: {visitor.flat} • {visitor.purpose}
                      {visitor.vehicleNo ? ` • ${visitor.vehicleNo}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">
                      In: {visitor.timeIn}
                      {visitor.timeOut ? ` • Out: ${visitor.timeOut}` : ""}
                    </p>
                    <Badge variant={visitor.status === "checked-in" ? "default" : "secondary"} className="mt-1">
                      {visitor.status === "checked-in" ? (
                        <><AlertCircle className="w-3 h-3 mr-1" /> Inside</>
                      ) : (
                        <><CheckCircle2 className="w-3 h-3 mr-1" /> Left</>
                      )}
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    {visitor.mediaAttachment && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPreviewFile({
                            fileName: visitor.mediaAttachment!.fileName,
                            subtitle: `Gate Media • ${visitor.name} (${visitor.flat})`,
                            storageProvider: visitor.mediaAttachment!.storageProvider,
                            bucket: visitor.mediaAttachment!.bucket,
                            storagePath: visitor.mediaAttachment!.storagePath,
                            fileUrl: visitor.mediaAttachment!.fileUrl,
                            mimeType: visitor.mediaAttachment!.mimeType,
                          })
                        }
                      >
                        <Camera className="w-3.5 h-3.5 mr-1" />
                        Pass / Slip
                      </Button>
                    )}
                    {visitor.status === "checked-in" && interactiveEnabled && (
                      <Button
                        size="sm"
                        onClick={() => {
                          checkoutVisitor(visitor.id);
                          toast({ title: "Visitor Checked Out", description: `${visitor.name} marked as exited.` });
                        }}
                      >
                        <LogOutIcon className="w-3.5 h-3.5 mr-1" />
                        Check Out
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setDetailVisitor(visitor)}>
                      Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Check In New Visitor</DialogTitle>
            <DialogDescription>Record visitor details at the colony gate</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddVisitor} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Visitor Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Full name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="+91 98..." />
              </div>
              <div className="space-y-1.5">
                <Label>Visiting Flat</Label>
                <Input value={flat} onChange={(e) => setFlat(e.target.value)} required placeholder="e.g., B-303" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Purpose</Label>
                <Select value={purpose} onValueChange={setPurpose}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Guest">Guest</SelectItem>
                    <SelectItem value="Delivery">Delivery</SelectItem>
                    <SelectItem value="Cab">Cab / Taxi</SelectItem>
                    <SelectItem value="Maintenance">Maintenance / Vendor</SelectItem>
                    <SelectItem value="Domestic Help">Domestic Help</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Vehicle No (optional)</Label>
                <Input value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="KA-01-..." />
              </div>
            </div>
            <FileUploadField
              label="Delivery Slip / Visitor Pass Photo (optional)"
              value={mediaFile}
              onChange={setMediaFile}
              accept=".jpg,.jpeg,.png,.webp"
              capture="environment"
              hint="Capture or drop delivery slip / visitor pass (isolated visitor-media bucket · max 5 MB)"
              disabled={uploadingMedia}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
              <Button type="submit" disabled={uploadingMedia}>
                {uploadingMedia ? "Uploading..." : "Log Check-In"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailVisitor !== null} onOpenChange={(o) => !o && setDetailVisitor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailVisitor?.name}</DialogTitle>
            <DialogDescription>Gate entry details</DialogDescription>
          </DialogHeader>
          {detailVisitor && (
            <div className="space-y-2 text-sm">
              <p><strong>Flat:</strong> {detailVisitor.flat}</p>
              <p><strong>Phone:</strong> {detailVisitor.phone}</p>
              <p><strong>Purpose:</strong> {detailVisitor.purpose}</p>
              <p><strong>Vehicle:</strong> {detailVisitor.vehicleNo ?? "None"}</p>
              <p><strong>Check-In:</strong> {detailVisitor.timeIn}</p>
              <p><strong>Check-Out:</strong> {detailVisitor.timeOut ?? "Still inside"}</p>
              {detailVisitor.mediaAttachment && (
                <div className="pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPreviewFile({
                        fileName: detailVisitor.mediaAttachment!.fileName,
                        subtitle: `Gate Media • ${detailVisitor.name} (${detailVisitor.flat})`,
                        storageProvider: detailVisitor.mediaAttachment!.storageProvider,
                        bucket: detailVisitor.mediaAttachment!.bucket,
                        storagePath: detailVisitor.mediaAttachment!.storagePath,
                        fileUrl: detailVisitor.mediaAttachment!.fileUrl,
                        mimeType: detailVisitor.mediaAttachment!.mimeType,
                      })
                    }
                  >
                    <Eye className="w-4 h-4 mr-1.5" />
                    Preview Pass / Delivery Slip
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default VisitorManagement;

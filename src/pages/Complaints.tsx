import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Lock, Crown, MessageSquare, Paperclip, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { FileUploadField } from "@/components/FileUploadField";
import { FilePreviewDialog, PreviewableFile } from "@/components/FilePreviewDialog";
import { useColony } from "@/context/ColonyContext";
import { uploadColonyFile } from "@/lib/storage";

const Complaints = () => {
  const { toast } = useToast();
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null);

  const { isPremium, can, complaints, addComplaint, updateComplaint } = useColony();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    try {
      const attachment = attachmentFile
        ? await uploadColonyFile(attachmentFile, "complaint-media", "complaints")
        : undefined;

      addComplaint({
        title: title.trim(),
        description: description.trim(),
        priority: isPremium ? priority : "medium",
        anonymous: isPremium ? anonymous : false,
        attachment,
      });
      toast({
        title: "Complaint Submitted",
        description: attachment
          ? `Registered with photo attachment "${attachment.fileName}".`
          : "Your complaint has been registered and assigned a tracking entry.",
      });
      setTitle("");
      setDescription("");
      setAnonymous(false);
      setAttachmentFile(null);
      setShowForm(false);
    } catch (err) {
      toast({
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Could not attach photo.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "resolved":
        return "bg-success/10 text-success border-success/20";
      case "in-progress":
        return "bg-yellow-500/10 text-yellow-700 border-yellow-500/20";
      case "open":
        return "bg-primary/10 text-primary border-primary/20";
      default:
        return "bg-muted";
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Complaints"
        subtitle="Submit, assign, and track maintenance issues"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          !showForm && (
            <Button onClick={() => setShowForm(true)}>
              <Plus className="w-4 h-4 mr-2" />
              New Complaint
            </Button>
          )
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {showForm ? (
          <Card>
            <CardHeader>
              <CardTitle>Submit New Complaint</CardTitle>
              <CardDescription>Describe the issue you're facing</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="title" className="text-base">Title</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Brief description of the issue"
                    required
                    className="h-12 text-base"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description" className="text-base">Description</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide detailed information..."
                    className="min-h-32 text-base"
                    required
                  />
                </div>

                <FileUploadField
                  label="Attach Photo / Evidence (optional)"
                  value={attachmentFile}
                  onChange={setAttachmentFile}
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  hint="Drag and drop photo of water leak, lift issue, or parking violation (max 5 MB)"
                  disabled={uploading}
                />

                <div className="space-y-4 p-4 border border-premium/20 rounded-lg bg-premium/5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {!isPremium && <Lock className="w-4 h-4 text-premium" />}
                      <Label htmlFor="anonymous" className="text-base">Submit Anonymously</Label>
                    </div>
                    <Switch
                      id="anonymous"
                      checked={anonymous}
                      onCheckedChange={(checked) => {
                        if (!isPremium) {
                          setShowPremiumModal(true);
                          return;
                        }
                        setAnonymous(checked);
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      {!isPremium && <Lock className="w-4 h-4 text-premium" />}
                      <Label className="text-base">Priority Level</Label>
                    </div>
                    <Select
                      value={priority}
                      onValueChange={(v) => {
                        if (!isPremium) {
                          setShowPremiumModal(true);
                          return;
                        }
                        setPriority(v as "low" | "medium" | "high");
                      }}
                    >
                      <SelectTrigger className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {!isPremium && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-premium" />
                        Premium features - Upgrade to unlock
                      </span>
                      <Button type="button" size="sm" variant="outline" onClick={() => setShowPremiumModal(true)}>
                        Unlock
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex gap-4">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setShowForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1 h-12" disabled={uploading}>
                    {uploading ? "Uploading Attachment..." : "Submit Complaint"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : complaints.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-2">
              <MessageSquare className="w-10 h-10 text-muted-foreground mx-auto" />
              <p className="font-semibold text-foreground">No complaints filed yet</p>
              <p className="text-sm text-muted-foreground">Use New Complaint to report a maintenance or society issue.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {complaints.map((complaint) => (
              <Card key={complaint.id} className="hover:shadow-md transition-all">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <MessageSquare className="w-5 h-5 text-primary" />
                        <CardTitle className="text-lg">{complaint.title}</CardTitle>
                      </div>
                      <p className="text-sm text-muted-foreground mb-2">{complaint.description}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{complaint.date}</span>
                        <span>•</span>
                        <span>By: {complaint.submittedBy}</span>
                        <span>•</span>
                        <span className="capitalize">{complaint.priority} priority</span>
                        {complaint.assignedTo && (
                          <>
                            <span>•</span>
                            <span>Assigned to: <strong>{complaint.assignedTo}</strong></span>
                          </>
                        )}
                      </div>
                      {complaint.attachment && (
                        <div className="mt-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() =>
                              setPreviewFile({
                                fileName: complaint.attachment!.fileName,
                                subtitle: `Complaint attachment • ${complaint.title}`,
                                storageProvider: complaint.attachment!.storageProvider,
                                bucket: complaint.attachment!.bucket,
                                storagePath: complaint.attachment!.storagePath,
                                fileUrl: complaint.attachment!.fileUrl,
                                mimeType: complaint.attachment!.mimeType,
                              })
                            }
                          >
                            <Paperclip className="w-3 h-3 mr-1" />
                            <Eye className="w-3 h-3 mr-1" />
                            View Attachment ({complaint.attachment.fileName})
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={getStatusColor(complaint.status)}>
                        {complaint.status.replace("-", " ").toUpperCase()}
                      </Badge>

                      {can("manage_complaints") && (
                        <>
                          <Select
                            value={complaint.status}
                            onValueChange={(v) => {
                              updateComplaint(complaint.id, { status: v as "open" | "in-progress" | "resolved" });
                              toast({ title: "Status Updated", description: `Marked "${complaint.title}" as ${v}.` });
                            }}
                          >
                            <SelectTrigger className="h-8 w-32 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Open</SelectItem>
                              <SelectItem value="in-progress">In Progress</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                            </SelectContent>
                          </Select>

                          <Select
                            value={complaint.assignedTo ?? "unassigned"}
                            onValueChange={(v) => {
                              const vendor = v === "unassigned" ? undefined : v;
                              updateComplaint(complaint.id, { assignedTo: vendor });
                              toast({ title: "Vendor Updated", description: vendor ? `Assigned to ${vendor}` : "Unassigned" });
                            }}
                          >
                            <SelectTrigger className="h-8 w-40 text-xs">
                              <SelectValue placeholder="Assign staff" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unassigned">Unassigned</SelectItem>
                              <SelectItem value="Ramesh (Plumber)">Ramesh (Plumber)</SelectItem>
                              <SelectItem value="Suresh (Electrician)">Suresh (Electrician)</SelectItem>
                              <SelectItem value="Kone Lift Service">Kone Lift Service</SelectItem>
                              <SelectItem value="Security Supervisor">Security Supervisor</SelectItem>
                            </SelectContent>
                          </Select>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        )}
      </main>

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default Complaints;

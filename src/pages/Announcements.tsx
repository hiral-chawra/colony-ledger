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
import { Plus, Calendar, Lock, Crown, Paperclip } from "lucide-react";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { useColony } from "@/context/ColonyContext";
import { useToast } from "@/hooks/use-toast";

const Announcements = () => {
  const { toast } = useToast();
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"maintenance" | "event" | "security" | "general">("maintenance");
  const [body, setBody] = useState("");
  const [attachmentName, setAttachmentName] = useState("");

  const { isPremium, can, announcements, addAnnouncement } = useColony();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    addAnnouncement({
      title: title.trim(),
      category,
      body: body.trim(),
      attachmentName: isPremium && attachmentName ? attachmentName : undefined,
    });
    toast({ title: "Announcement Published", description: `"${title}" is now visible to all residents.` });
    setTitle("");
    setBody("");
    setAttachmentName("");
    setShowCreateDialog(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Announcements"
        subtitle="Stay updated with colony news and official notices"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          can("manage_community") && (
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Announcement
            </Button>
          )
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {announcements.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No announcements published yet.
            </CardContent>
          </Card>
        ) : (
        <div className="space-y-6">
          {announcements.map((announcement) => (
            <Card key={announcement.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-xl mb-2">{announcement.title}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">{announcement.date}</span>
                      <Badge variant="secondary" className="ml-2">
                        {announcement.category}
                      </Badge>
                      {announcement.attachmentName && (
                        <Badge variant="outline" className="gap-1">
                          <Paperclip className="w-3 h-3" />
                          {announcement.attachmentName}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-foreground leading-relaxed">{announcement.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        )}

        {!isPremium && (
          <Card className="mt-8 border-premium/20 bg-gradient-to-br from-premium/5 to-premium/10">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-premium" />
                <CardTitle>Unlock Premium Announcement Features</CardTitle>
              </div>
              <CardDescription>
                Get access to media attachments, scheduled announcements, and priority notifications
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Lock className="w-4 h-4 text-premium" />
                    <span>Attach images and PDFs</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Lock className="w-4 h-4 text-premium" />
                    <span>Schedule announcements</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Lock className="w-4 h-4 text-premium" />
                    <span>Priority push notifications</span>
                  </div>
                </div>
                <Button
                  className="bg-premium hover:bg-premium/90 text-premium-foreground"
                  onClick={() => setShowPremiumModal(true)}
                >
                  Upgrade to Premium
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publish New Announcement</DialogTitle>
            <DialogDescription>Notify residents across the colony</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Generator Maintenance Notice" />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as "maintenance" | "event" | "security" | "general")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="security">Security</SelectItem>
                  <SelectItem value="general">General</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Message Body</Label>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} required rows={4} />
            </div>
            {isPremium && (
              <div className="space-y-1.5">
                <Label>Attachment (optional)</Label>
                <Input type="file" onChange={(e) => setAttachmentName(e.target.files?.[0]?.name ?? "")} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
              <Button type="submit">Publish Notice</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default Announcements;

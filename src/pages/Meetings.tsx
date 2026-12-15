import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Crown, Calendar, Clock, Users, FileText, Video, Download, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { useColony, ColonyMeeting } from "@/context/ColonyContext";
import { downloadFile, downloadIcsEvent } from "@/lib/downloads";

const Meetings = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [detailMeeting, setDetailMeeting] = useState<ColonyMeeting | null>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("Club House");
  const [agendaText, setAgendaText] = useState("");

  const { toast } = useToast();
  const { isPremium, can, meetings, addMeeting } = useColony();

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    addMeeting({
      title: title.trim(),
      date: date.trim(),
      time: time.trim(),
      location: location.trim(),
      status: "upcoming",
      agenda: agendaText.split("\n").map((s) => s.trim()).filter(Boolean),
    });
    toast({ title: "Meeting Scheduled", description: `"${title}" added to society calendar.` });
    setTitle("");
    setDate("");
    setTime("");
    setAgendaText("");
    setShowScheduleDialog(false);
  };

  const handleDownloadMinutes = (meeting: ColonyMeeting) => {
    const content = [
      `${meeting.title} - Official Minutes`,
      `Date: ${meeting.date} (${meeting.time})`,
      `Location: ${meeting.location}`,
      `Attendees: ${meeting.attendees}`,
      "",
      "Agenda:",
      ...meeting.agenda.map((a, idx) => `${idx + 1}. ${a}`),
      "",
      "Summary:",
      meeting.minutesSummary ?? "Approved agenda items and recorded resident feedback.",
    ].join("\n");
    downloadFile(`${meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-minutes.txt`, content);
    toast({ title: "Minutes Downloaded", description: `Saved minutes for ${meeting.title}` });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Meeting Scheduler"
        subtitle="Plan and manage society meetings and minutes"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          can("manage_community") && (
            <Button
              onClick={() => (isPremium ? setShowScheduleDialog(true) : setShowPremiumModal(true))}
            >
              <Plus className="w-4 h-4 mr-2" />
              Schedule Meeting
            </Button>
          )
        }
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isPremium && (
          <Alert className="mb-6 border-premium bg-premium/5">
            <Crown className="h-4 w-4 text-premium" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-foreground">
                <strong>Premium Feature:</strong> Activate Premium (₹500/month) to schedule new meetings & publish digital minutes.
              </span>
              <Button size="sm" className="bg-premium hover:bg-premium/90 text-premium-foreground" onClick={() => setShowPremiumModal(true)}>
                Upgrade Now
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {meetings.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No society meetings scheduled yet.
            </CardContent>
          </Card>
        ) : (
        <div className="space-y-6">
          {meetings.map((meeting) => (
            <Card key={meeting.id} className="hover:shadow-lg transition-all">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                      <Calendar className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-xl">{meeting.title}</CardTitle>
                      <CardDescription className="flex items-center gap-2 mt-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{meeting.date} • {meeting.time}</span>
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant={meeting.status === "completed" ? "secondary" : "default"}>
                    {meeting.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    {meeting.location.includes("Virtual") ? <Video className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                    <span>{meeting.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    <span>{meeting.attendees} attending</span>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Agenda
                  </h4>
                  <ul className="space-y-1">
                    {meeting.agenda.map((item, idx) => (
                      <li key={idx} className="text-sm text-muted-foreground pl-6 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-primary rounded-full" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3 pt-2 border-t border-border">
                  {meeting.status !== "completed" && (
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        downloadIcsEvent({
                          title: meeting.title,
                          description: `Agenda: ${meeting.agenda.join(", ")}`,
                          location: meeting.location,
                          dateText: meeting.date,
                        });
                        toast({ title: "Added to Calendar", description: `Downloaded calendar invite for "${meeting.title}".` });
                      }}
                    >
                      <Calendar className="w-4 h-4 mr-2" />
                      Add to Calendar
                    </Button>
                  )}
                  {meeting.status === "completed" && (
                    <Button variant="outline" className="flex-1" onClick={() => handleDownloadMinutes(meeting)}>
                      <Download className="w-4 h-4 mr-2" />
                      Download Minutes
                    </Button>
                  )}
                  <Button variant="outline" className="flex-1" onClick={() => setDetailMeeting(meeting)}>
                    View Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        )}
      </main>

      <Dialog open={showScheduleDialog} onOpenChange={setShowScheduleDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Society Meeting</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSchedule} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Q1 Budget Review" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input value={date} onChange={(e) => setDate(e.target.value)} required placeholder="10 Feb 2026" />
              </div>
              <div className="space-y-1.5">
                <Label>Time</Label>
                <Input value={time} onChange={(e) => setTime(e.target.value)} required placeholder="11:00 AM - 12:30 PM" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Agenda Items (one per line)</Label>
              <Textarea value={agendaText} onChange={(e) => setAgendaText(e.target.value)} required placeholder="Budget Review&#10;Security Update" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowScheduleDialog(false)}>Cancel</Button>
              <Button type="submit">Schedule</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailMeeting !== null} onOpenChange={(o) => !o && setDetailMeeting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailMeeting?.title}</DialogTitle>
            <DialogDescription>
              {detailMeeting?.date} • {detailMeeting?.time} • {detailMeeting?.location}
            </DialogDescription>
          </DialogHeader>
          {detailMeeting && (
            <div className="space-y-3 text-sm">
              <div>
                <strong>Agenda:</strong>
                <ul className="list-disc pl-5 mt-1 text-muted-foreground">
                  {detailMeeting.agenda.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
              {detailMeeting.minutesSummary && (
                <div className="p-3 rounded-lg bg-muted/40 border border-border">
                  <strong>Minutes Summary:</strong>
                  <p className="mt-1 text-muted-foreground">{detailMeeting.minutesSummary}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default Meetings;

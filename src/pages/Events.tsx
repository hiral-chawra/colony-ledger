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
import { Crown, Calendar, MapPin, Users, Clock, CheckCircle, Plus, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { useColony, ColonyEvent } from "@/context/ColonyContext";
import { downloadIcsEvent } from "@/lib/downloads";

const Events = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [detailEvent, setDetailEvent] = useState<ColonyEvent | null>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  const { toast } = useToast();
  const { isPremium, can, events, toggleEventRsvp, addEvent } = useColony();

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    addEvent({
      title: title.trim(),
      date: date.trim(),
      time: time.trim(),
      location: location.trim(),
      description: description.trim(),
      photosCount: 0,
    });
    toast({ title: "Event Created", description: `"${title}" is now visible to all residents.` });
    setTitle("");
    setDate("");
    setTime("");
    setLocation("");
    setDescription("");
    setShowCreateDialog(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Community Events"
        subtitle="Upcoming celebrations, gatherings, and colony activities"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          can("manage_community") && (
            <Button
              onClick={() => (isPremium ? setShowCreateDialog(true) : setShowPremiumModal(true))}
            >
              <Plus className="w-4 h-4 mr-2" />
              Create Event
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
                <strong>Premium Feature:</strong> Activate Premium (₹500/month) to create events, export calendars, and manage galleries.
              </span>
              <Button size="sm" className="bg-premium hover:bg-premium/90 text-premium-foreground" onClick={() => setShowPremiumModal(true)}>
                Upgrade Now
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {events.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No upcoming events scheduled yet.
            </CardContent>
          </Card>
        ) : (
        <div className="space-y-6">
          {events.map((event) => (
            <Card key={event.id} className="hover:shadow-lg transition-all">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                      <Calendar className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-xl">{event.title}</CardTitle>
                      <CardDescription className="flex items-center gap-2 mt-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{event.date} • {event.time}</span>
                      </CardDescription>
                    </div>
                  </div>
                  {event.rsvpStatus && (
                    <Badge variant={event.rsvpStatus === "going" ? "default" : "secondary"}>
                      <CheckCircle className="w-3 h-3 mr-1" />
                      {event.rsvpStatus === "going" ? "Going" : "Interested"}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">{event.description}</p>

                <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    <span>{event.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    <span>{event.attendees} attending</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <Button
                    className="flex-1"
                    variant={event.rsvpStatus === "going" ? "secondary" : "default"}
                    onClick={() => {
                      toggleEventRsvp(event.id, "going");
                      toast({ title: "RSVP Updated", description: `Marked as Going for "${event.title}".` });
                    }}
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    {event.rsvpStatus === "going" ? "Going" : "RSVP Going"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      toggleEventRsvp(event.id, "interested");
                      toast({ title: "RSVP Updated", description: `Marked as Interested in "${event.title}".` });
                    }}
                  >
                    Interested
                  </Button>
                  <Button variant="outline" onClick={() => setDetailEvent(event)}>
                    View Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        )}
      </main>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Community Event</DialogTitle>
            <DialogDescription>Invite residents and collect RSVPs</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateEvent} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Event Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Republic Day Flag Hoisting" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input value={date} onChange={(e) => setDate(e.target.value)} required placeholder="26 Jan 2026" />
              </div>
              <div className="space-y-1.5">
                <Label>Time</Label>
                <Input value={time} onChange={(e) => setTime(e.target.value)} required placeholder="9:00 AM" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} required placeholder="Club House Lawn" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
              <Button type="submit">Publish Event</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={detailEvent !== null} onOpenChange={(o) => !o && setDetailEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailEvent?.title}</DialogTitle>
            <DialogDescription>
              {detailEvent?.date} • {detailEvent?.time} • {detailEvent?.location}
            </DialogDescription>
          </DialogHeader>
          {detailEvent && (
            <div className="space-y-4">
              <p className="text-sm text-foreground">{detailEvent.description}</p>
              <p className="text-sm text-muted-foreground">
                {detailEvent.attendees} residents attending • {detailEvent.photosCount ?? 0} gallery photos
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  downloadIcsEvent({
                    title: detailEvent.title,
                    description: detailEvent.description,
                    location: detailEvent.location,
                    dateText: detailEvent.date,
                  });
                  toast({ title: "Calendar File Downloaded", description: "Added event .ics file to your downloads." });
                }}
              >
                <Download className="w-4 h-4 mr-2" />
                Add to Calendar (.ics)
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default Events;

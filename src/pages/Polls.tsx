import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Vote, CheckCircle2, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { useColony } from "@/context/ColonyContext";

const Polls = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [selections, setSelections] = useState<Record<number, string>>({});
  const [question, setQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [opt3, setOpt3] = useState("");
  const [deadline, setDeadline] = useState("31 Jan 2026");

  const { toast } = useToast();
  const { can, polls, castPollVote, addPoll } = useColony();

  const handleVote = (pollId: number) => {
    const selected = selections[pollId];
    if (!selected) return;
    castPollVote(pollId, selected);
    toast({
      title: "Vote Recorded",
      description: "Your vote has been recorded successfully.",
    });
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedQuestion = question.trim();
    const cleanedOptions = Array.from(
      new Set([opt1, opt2, opt3].map((o) => o.trim()).filter(Boolean)),
    );
    if (!cleanedQuestion || cleanedOptions.length < 2) {
      toast({
        title: "Incomplete Poll",
        description: "Enter a question and at least 2 distinct voting options.",
        variant: "destructive",
      });
      return;
    }
    addPoll(cleanedQuestion, cleanedOptions, deadline.trim() || "No deadline");
    toast({ title: "Poll Created", description: "Residents can now vote on this poll." });
    setQuestion("");
    setOpt1("");
    setOpt2("");
    setOpt3("");
    setShowCreateDialog(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Voting & Polls"
        subtitle="Participate in colony decisions"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          can("manage_community") && (
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Poll
            </Button>
          )
        }
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {polls.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-2">
              <Vote className="w-10 h-10 text-muted-foreground mx-auto" />
              <p className="font-semibold text-foreground">No polls created yet</p>
              <p className="text-sm text-muted-foreground">Committee members can create polls to collect resident votes.</p>
            </CardContent>
          </Card>
        ) : (
        <div className="space-y-6">
          {polls.map((poll) => {
            const currentChoice = poll.userVotedOptionId ?? selections[poll.id] ?? "";
            const hasVoted = Boolean(poll.userVotedOptionId);

            return (
              <Card key={poll.id}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-xl mb-2">{poll.question}</CardTitle>
                      <CardDescription className="flex items-center gap-4">
                        <span>{poll.totalVotes} votes</span>
                        <span>•</span>
                        <span>Ends {poll.deadline}</span>
                      </CardDescription>
                    </div>
                    <Badge variant={poll.status === "active" ? "default" : "secondary"}>
                      {poll.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <RadioGroup
                    value={currentChoice}
                    onValueChange={(val) => !hasVoted && setSelections((prev) => ({ ...prev, [poll.id]: val }))}
                  >
                    {poll.options.map((option) => {
                      const pct = poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0;
                      return (
                        <div key={option.id} className="space-y-2">
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value={option.id} id={`${poll.id}-${option.id}`} disabled={hasVoted} />
                            <Label htmlFor={`${poll.id}-${option.id}`} className="flex-1 cursor-pointer">
                              {option.text}
                            </Label>
                            <span className="text-sm font-medium">{option.votes} votes</span>
                          </div>
                          <div className="ml-6">
                            <Progress value={pct} className="h-2" />
                            <p className="text-xs text-muted-foreground mt-1">{pct}%</p>
                          </div>
                        </div>
                      );
                    })}
                  </RadioGroup>

                  <Button
                    className="w-full"
                    onClick={() => handleVote(poll.id)}
                    disabled={hasVoted || !selections[poll.id]}
                  >
                    <Vote className="w-4 h-4 mr-2" />
                    {hasVoted ? "Vote Recorded" : "Cast Your Vote"}
                  </Button>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground pt-2 border-t border-border">
                    <CheckCircle2 className="w-4 h-4 text-success" />
                    <span>All votes are securely recorded for transparency</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        )}
      </main>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Community Poll</DialogTitle>
            <DialogDescription>Gather votes from colony residents</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePoll} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Question</Label>
              <Input value={question} onChange={(e) => setQuestion(e.target.value)} required placeholder="e.g., Approve EV charging bays?" />
            </div>
            <div className="space-y-2">
              <Label>Options</Label>
              <Input value={opt1} onChange={(e) => setOpt1(e.target.value)} required placeholder="Option 1" />
              <Input value={opt2} onChange={(e) => setOpt2(e.target.value)} required placeholder="Option 2" />
              <Input value={opt3} onChange={(e) => setOpt3(e.target.value)} placeholder="Option 3 (optional)" />
            </div>
            <div className="space-y-1.5">
              <Label>Deadline</Label>
              <Input value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
              <Button type="submit">Publish Poll</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default Polls;

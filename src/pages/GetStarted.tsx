import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SocietyDraft = { name: string; city: string; committeeContact: string };
const emptyDraft: SocietyDraft = { name: "", city: "", committeeContact: "" };

export default function GetStarted() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<SocietyDraft>(() => {
    try { return { ...emptyDraft, ...JSON.parse(localStorage.getItem("society-setup-draft") || "{}") }; }
    catch { return emptyDraft; }
  });
  const [saved, setSaved] = useState(false);

  return <main className="min-h-screen flex items-center justify-center p-4 bg-background">
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>{creating ? "Prepare a new society" : "Get started with Colony Ledger"}</CardTitle>
        <CardDescription>{creating ? "Save the founding society details on this device." : "Choose how you want to get started."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {creating ? <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          localStorage.setItem("society-setup-draft", JSON.stringify(draft));
          setSaved(true);
        }}>
          <div><Label htmlFor="society-name">Society name</Label><Input id="society-name" required value={draft.name} onChange={e => { setDraft({ ...draft, name: e.target.value }); setSaved(false); }} /></div>
          <div><Label htmlFor="society-city">City</Label><Input id="society-city" required value={draft.city} onChange={e => { setDraft({ ...draft, city: e.target.value }); setSaved(false); }} /></div>
          <div><Label htmlFor="committee-contact">Founding committee contact name</Label><Input id="committee-contact" required value={draft.committeeContact} onChange={e => { setDraft({ ...draft, committeeContact: e.target.value }); setSaved(false); }} /></div>
          <Button type="submit">Save setup draft</Button>
          {saved && <p className="text-sm text-muted-foreground">Draft saved on this device. Society registration is still pending setup.</p>}
          <Button type="button" variant="outline" onClick={() => setCreating(false)}>Back</Button>
        </form> : <>
          <Button className="w-full" onClick={() => setCreating(true)}>Create a Society</Button>
          <Button className="w-full" variant="outline" onClick={() => navigate("/login")}>Join a Society</Button>
          <Button className="w-full" variant="outline" onClick={() => navigate("/login")}>Sign In</Button>
        </>}
      </CardContent>
    </Card>
  </main>;
}

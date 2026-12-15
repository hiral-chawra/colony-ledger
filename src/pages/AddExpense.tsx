import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import { uploadColonyFile } from "@/lib/storage";

const AddExpense = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser, can, submitExpense } = useColony();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("maintenance");
  const [description, setDescription] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="expense submission" />;
  }

  if (!can("add_expense")) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader title="Add Expense" subtitle="Permission required" />
        <main className="max-w-xl mx-auto px-4 py-16">
          <Card>
            <CardHeader>
              <CardTitle>Committee Finance Access Required</CardTitle>
              <CardDescription>
                Only Society Committee or Society Treasurer roles can submit colony expenses.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/ledger")}>View Colony Ledger</Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);

    try {
      let receiptMeta:
        | {
            receiptName?: string;
            receiptStorageProvider?: "supabase" | "local";
            receiptStoragePath?: string;
            receiptUrl?: string;
          }
        | undefined;

      if (receiptFile) {
        const stored = await uploadColonyFile(receiptFile, "expense-receipts", category);
        receiptMeta = {
          receiptName: stored.fileName,
          receiptStorageProvider: stored.storageProvider,
          receiptStoragePath: stored.storagePath,
          receiptUrl: stored.fileUrl,
        };
      }

      submitExpense({
        title: title.trim(),
        amount: Number(amount),
        category,
        description: description.trim(),
        ...receiptMeta,
      });

      toast({
        title: "Expense Submitted for Approval",
        description: receiptMeta
          ? `Receipt "${receiptMeta.receiptName}" uploaded (${receiptMeta.receiptStorageProvider === "supabase" ? "Supabase Storage" : "Local storage"}).`
          : "Added to the approval queue in the Admin Panel.",
      });
      navigate("/secretary");
    } catch (err) {
      toast({
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Could not attach receipt.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader title="Add Expense" subtitle="Submit a colony expense for Treasurer approval" />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Expense Details</CardTitle>
            <CardDescription>
              Receipts upload to Supabase Storage when configured (with automatic local fallback) before Treasurer approval
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="title" className="text-base">Expense Title</Label>
                <Input
                  id="title"
                  placeholder="e.g., Electrical Repairs"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="h-12 text-base"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="amount" className="text-base">Amount (₹)</Label>
                  <Input
                    id="amount"
                    type="number"
                    min={1}
                    placeholder="5000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="h-12 text-base"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="category" className="text-base">Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="h-12 text-base">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                      <SelectItem value="repairs">Repairs</SelectItem>
                      <SelectItem value="security">Security</SelectItem>
                      <SelectItem value="utilities">Utilities</SelectItem>
                      <SelectItem value="cleaning">Cleaning</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-base">Description</Label>
                <Textarea
                  id="description"
                  placeholder="Provide details about this expense..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-32 text-base"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="receipt" className="text-base">Upload Receipt</Label>
                <label
                  htmlFor="receipt"
                  className="block border-2 border-dashed border-border rounded-lg p-8 text-center hover:bg-muted/50 transition-colors cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {receiptFile ? `Selected: ${receiptFile.name}` : "Click to attach receipt file"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, PNG, JPG up to 10MB</p>
                  <input
                    type="file"
                    id="receipt"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="flex gap-4 pt-4">
                <Button type="button" variant="outline" className="flex-1" onClick={() => navigate(-1)}>
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 h-12" disabled={uploading}>
                  {uploading ? "Uploading Receipt..." : "Submit for Approval"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default AddExpense;

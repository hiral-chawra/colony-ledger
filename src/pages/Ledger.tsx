import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, Shield, FileText, Download } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GuardRestricted } from "@/components/GuardRestricted";
import { useColony } from "@/context/ColonyContext";
import { downloadCsv } from "@/lib/downloads";
import { useToast } from "@/hooks/use-toast";

const Ledger = () => {
  const { currentUser, ledgerTransactions } = useColony();
  const { toast } = useToast();
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");

  if (currentUser.role === "guard") {
    return <GuardRestricted areaName="the financial ledger" />;
  }

  const totalIncome = ledgerTransactions.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = ledgerTransactions.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIncome - totalExpense;

  const filtered = ledgerTransactions.filter((t) => typeFilter === "all" || t.type === typeFilter);

  const handleExport = () => {
    downloadCsv(
      "colony-ledger.csv",
      ["Date", "Type", "Description", "Category", "Amount", "Verified"],
      filtered.map((t) => [t.date, t.type, t.description, t.category ?? "", t.amount, t.verified ? "Yes" : "No"]),
    );
    toast({ title: "Ledger Exported", description: "Downloaded colony-ledger.csv" });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Transparent Ledger"
        subtitle="Complete record of colony finances"
        rightSlot={
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardDescription>Total Income</CardDescription>
                <TrendingUp className="w-5 h-5 text-success" />
              </div>
              <CardTitle className="text-3xl text-success">₹{totalIncome.toLocaleString()}</CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardDescription>Total Expense</CardDescription>
                <TrendingDown className="w-5 h-5 text-destructive" />
              </div>
              <CardTitle className="text-3xl text-destructive">₹{totalExpense.toLocaleString()}</CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Current Balance</CardDescription>
              <CardTitle className="text-3xl text-primary">₹{balance.toLocaleString()}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Transaction History
              </CardTitle>
              <CardDescription>Complete history of colony income and expenses</CardDescription>
            </div>
            <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as "all" | "income" | "expense")}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="income">Income</SelectItem>
                <SelectItem value="expense">Expense</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No ledger transactions recorded yet.</p>
            ) : (
            <div className="space-y-4">
              {filtered.map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex items-center justify-between p-4 rounded-lg border border-border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <p className="font-medium text-foreground">{transaction.description}</p>
                      {transaction.verified && (
                        <Badge variant="secondary" className="bg-success/10 text-success border-success/20">
                          <Shield className="w-3 h-3 mr-1" />
                          Verified
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {transaction.date}
                      {transaction.category ? ` • ${transaction.category}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-lg font-semibold ${
                        transaction.type === "income" ? "text-success" : "text-destructive"
                      }`}
                    >
                      {transaction.type === "income" ? "+" : "-"}₹{transaction.amount.toLocaleString()}
                    </p>
                    <Badge variant={transaction.type === "income" ? "default" : "secondary"}>
                      {transaction.type}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Ledger;
